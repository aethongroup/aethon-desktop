'use strict';
const crypto = require('crypto');
const { render } = require('./template');
const { reachable } = require('./graph');

const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

function redactDeep(v, secrets) {
  if (!secrets.length) return v;
  if (typeof v === 'string') { let s = v; for (const x of secrets) s = s.split(x).join('***'); return s; }
  if (Array.isArray(v)) return v.map((i) => redactDeep(i, secrets));
  if (v && typeof v === 'object') { const o = {}; for (const [k, i] of Object.entries(v)) o[k] = redactDeep(i, secrets); return o; }
  return v;
}

function clip(v, max = 20000) {
  const s = JSON.stringify(v);
  if (s === undefined || s.length <= max) return v;
  return { truncated: true, preview: s.slice(0, max) };
}

async function withTimeout(fn, ms) {
  const ac = new AbortController();
  let t;
  const timeout = new Promise((_, rej) => { t = setTimeout(() => { const e = new Error(`timed out after ${ms} ms`); e.retryable = true; ac.abort(e); rej(e); }, ms); });
  try { return await Promise.race([fn(ac.signal), timeout]); } finally { clearTimeout(t); }
}

// Connectors can list params keys (conn.raw) that stay unrendered, so they can be rendered later, per item.
function renderNode(conn, params, ctx) {
  const raw = (conn && conn.raw) || [];
  if (!raw.length) return render(params, ctx);
  const rest = { ...params };
  for (const k of raw) delete rest[k];
  const out = render(rest, ctx);
  for (const k of raw) if (params[k] !== undefined) out[k] = params[k];
  return out;
}

/**
 * Executes one run of a workflow graph.
 * Nodes run once all their incoming edges are decided (live or dead). A node with no live incoming edge is skipped.
 * Data: ctx.trigger (payload), ctx.nodes[id].output, ctx.last (output of the most recent live parent), ctx.secrets.
 */
// Dry run: nodes that would reach the outside world (messages, emails, app writes, paid APIs, non-GET requests)
// return what they WOULD send instead. Triggers, logic, data, review and plain GET reads still run for real.
const LOCAL = /^(trigger|logic|data|review|flow|wait)\./;
function dryWrap(registry) {
  return {
    ...registry,
    get(type) {
      const c = registry.get(type);
      if (!c || LOCAL.test(type) || type === 'rss.read') return c;
      return { ...c, async run(p) {
        if (type === 'http.request' && /^(GET|HEAD)$/i.test(p.method || 'GET')) return c.run.apply(c, arguments);
        return { output: { dryRun: true, skipped: type, wouldSend: p } };
      } };
    },
  };
}
async function execute({ run, graph, startNodeId, registry, dryRun = false, engine = null, depth = 0, secrets = {}, smtp, sleep = realSleep, allowPrivate = false, onUpdate = () => {}, prior = null, agentResume = null, now = () => Date.now() }) {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const reach = reachable(graph, startNodeId);
  const edges = graph.edges.filter((e) => reach.has(e.from) && reach.has(e.to));
  const incoming = new Map([...reach].map((id) => [id, []]));
  for (const e of edges) incoming.get(e.to).push(e);
  const decided = new Map([...reach].map((id) => [id, 0]));
  const live = new Map([...reach].map((id) => [id, 0]));
  const lastOut = new Map();
  const secretValues = Object.values(secrets).filter((s) => typeof s === 'string' && s.length >= 4);
  const ctx = { trigger: run.trigger.payload, nodes: {}, last: undefined, secrets, run: { id: run.id, workflowId: run.workflowId }, smtp };
  const queue = [startNodeId];
  run.status = 'running';
  const decide = (e, isLive, out) => {
    decided.set(e.to, decided.get(e.to) + 1);
    if (isLive) { live.set(e.to, live.get(e.to) + 1); lastOut.set(e.to, out); }
    if (decided.get(e.to) === incoming.get(e.to).length) queue.push(e.to);
  };
  const route = (id, port, out, anyLive) => {
    for (const e of edges.filter((x) => x.from === id)) decide(e, anyLive && (e.port || 'main') === (port || 'main'), out);
  };
  if (dryRun) { registry = dryWrap(registry); run.dryRun = true; }
  let failed = false;
  while (queue.length && !failed) {
    const id = queue.shift();
    const node = nodes.get(id);
    const step = { nodeId: id, type: node.type, status: 'running', startedAt: new Date(now()).toISOString(), attempts: [] };
    if (id !== startNodeId && live.get(id) === 0) {
      step.status = 'skipped'; step.finishedAt = step.startedAt; run.steps.push(step); route(id, null, undefined, false); continue;
    }
    if (prior && prior.has(id) && id !== startNodeId) {
      const pr = prior.get(id);
      ctx.nodes[id] = { output: pr.output };
      Object.assign(step, { status: 'ok', reused: true, output: pr.output, port: pr.port || 'main', finishedAt: step.startedAt });
      run.steps.push(step); route(id, pr.port, pr.output, true); continue;
    }
    run.steps.push(step);
    if (lastOut.has(id)) ctx.last = lastOut.get(id);
    const conn = registry.get(node.type), conn0 = conn;
    let params;
    try { params = renderNode(conn0, node.params || {}, ctx); } catch (e) { params = null; step.error = `template error: ${e.message}`; }
    step.input = clip(redactDeep(params, secretValues));
    onUpdate(run);
    const retry = node.retry || {};
    const max = retry.max || 0, backoff = retry.backoffMs ?? 500, factor = retry.factor ?? 2, cap = retry.maxBackoffMs ?? 30000;
    let result, lastErr;
    if (params) {
      for (let attempt = 1; attempt <= max + 1; attempt++) {
        const rec = { n: attempt, startedAt: new Date(now()).toISOString() };
        const t0 = now();
        step.attempts.push(rec);
        try {
          result = await withTimeout((signal) => conn.run(params, ctx, { signal, allowPrivate, sleep, registry, engine, depth, dryRun, resume: agentResume && agentResume.nodeId === id ? agentResume : null, redact: (v) => redactDeep(v, secretValues) }), node.timeoutMs || conn.defaultTimeoutMs || 30000);
          rec.durationMs = now() - t0; lastErr = null; break;
        } catch (e) {
          rec.durationMs = now() - t0;
          rec.error = redactDeep(String(e && e.message || e), secretValues);
          lastErr = e;
          if (e && e.output) step.output = clip(redactDeep(e.output, secretValues));
          if (attempt > max || (e && e.retryable === false)) break;
          rec.retryInMs = Math.min(cap, Math.round(backoff * Math.pow(factor, attempt - 1)));
          onUpdate(run);
          await sleep(rec.retryInMs);
        }
      }
    } else lastErr = new Error(step.error);
    step.finishedAt = new Date(now()).toISOString();
    if (!lastErr && result && result.pause) {
      step.status = 'waiting'; step.waiting = result.pause; delete step.finishedAt;
      run.status = 'waiting'; run.waiting = { nodeId: id, ...result.pause, requestedAt: step.startedAt };
      onUpdate(run);
      return run;
    }
    if (!lastErr) {
      const out = result.output === undefined ? null : result.output;
      ctx.nodes[id] = { output: out };
      step.status = 'ok'; step.output = clip(redactDeep(out, secretValues)); step.port = result.port || 'main';
      route(id, result.port, out, true);
    } else if (node.continueOnFail) {
      const out = { error: { message: redactDeep(String(lastErr.message), secretValues) }, ...(lastErr.output ? { response: lastErr.output } : {}) };
      ctx.nodes[id] = { output: out };
      step.status = 'failed-continued'; step.error = out.error.message; step.port = 'error';
      route(id, 'error', out, true);
    } else {
      step.status = 'failed'; step.error = redactDeep(String(lastErr.message), secretValues);
      failed = true;
    }
    onUpdate(run);
  }
  run.status = failed ? 'failed' : 'succeeded';
  if (failed) run.error = run.steps[run.steps.length - 1].error;
  run.finishedAt = new Date(now()).toISOString();
  run.durationMs = Date.parse(run.finishedAt) - Date.parse(run.startedAt);
  run.output = run.steps.filter((s) => s.status === 'ok').pop()?.output ?? null;
  onUpdate(run);
  return run;
}

module.exports = { execute, redactDeep };
