'use strict';
const { diffGraphs } = require('./diff');
const crypto = require('crypto');
const { validateGraph } = require('./graph');
const { execute } = require('./executor');
const { createRegistry } = require('./connectors');
const { Store } = require('./store');

const MAX_RUNS = 1000;

// Which nodes reach outside the app. Auto-resume must not repeat them: the process died mid-run, and resuming
// a run whose completed steps already sent an email, posted a message or wrote to someone else's system runs
// that effect a second time. The classification is deliberately conservative - logic, data and trigger nodes
// are the only ones treated as safe, and anything a later connector adds is side-effecting until someone says
// otherwise. A run a person has to resume costs a click; a run that repeats a send costs trust.
const SAFE_PREFIXES = ['logic.', 'data.', 'trigger.'];
function isSideEffecting(type) {
  const t = String(type || '');
  return !SAFE_PREFIXES.some((p) => t.startsWith(p));
}

/**
 * The graph a run was executing.
 *
 * A workflow record in the store is { id, name, active, version, versions: [{ v, graph, createdAt }] } - the graph
 * lives in the version list and is not a field on the record. Reading `workflow.graph` therefore found nothing on
 * every run after a restart, which would have made the guard below answer "the workflow is gone" for every
 * interrupted run and resume none of them: a rule that does nothing is worse than no rule, because it looks like
 * one. The run names the version it was running, so that version is the one to classify.
 */
function graphFor(workflow, version) {
  if (!workflow) return null;
  const vs = Array.isArray(workflow.versions) ? workflow.versions : [];
  if (!vs.length) return workflow.graph || null;
  const exact = version != null ? vs.find((x) => Number(x.v) === Number(version)) : null;
  if (exact) return exact.graph || null;
  if (version != null) return null;
  const last = vs[vs.length - 1];
  return (last && last.graph) || null;
}

/** Whether a run left behind by a crash may resume on its own, and why not when it may not. */
function autoResumeDecision(run, workflow) {
  if (!run || run.status !== 'interrupted') return { resume: false, why: 'not an interrupted run' };
  if (run.resumedBy) return { resume: false, why: 'already resumed' };
  if (!workflow) return { resume: false, why: 'the workflow is gone, so there is nothing to resume' };
  const graph = graphFor(workflow, run.version);
  if (!graph) return { resume: false, why: 'the version this run was running is gone, so there is nothing to resume' };
  const types = new Map((graph.nodes || []).map((n) => [n.id, n.type]));
  const risky = (run.steps || [])
    .filter((st) => st.status === 'ok' && isSideEffecting(types.get(st.nodeId)))
    .map((st) => types.get(st.nodeId));
  if (risky.length) {
    return { resume: false, why: 'a completed step reached outside the app', nodes: [...new Set(risky)].slice(0, 5) };
  }
  return { resume: true, why: 'no completed step reached outside the app' };
}


class Engine {
  constructor(opts = {}) {
    this.store = opts.store || new Store(opts.file);
    this.registry = opts.registry || createRegistry();
    this.secrets = opts.secrets || {};
    this.smtp = opts.smtp;
    this.retentionDays = opts.retentionDays > 0 ? Number(opts.retentionDays) : 0; this.lastPurge = 0;
    this.sleep = opts.sleep;
    this.allowPrivate = !!opts.allowPrivate;
    this.maxConcurrent = opts.maxConcurrent || 10;
    this.active = 0; this.waiting = [];
    this.pending = new Set();
    // runs left "running" by a crash are marked interrupted
    this.store.data.audit = this.store.data.audit || [];
    for (const r of this.store.data.runs) if (r.status === 'running' || r.status === 'queued') { r.status = 'interrupted'; r.finishedAt = new Date().toISOString(); }
    this.store.save();
    if (opts.autoResume) setImmediate(() => {
      for (const r of this.store.data.runs.filter((x) => x.status === 'interrupted' && !x.resumedBy)) {
        const d = autoResumeDecision(r, this.store.data.workflows[r.workflowId]);
        if (!d.resume) {
          // Left interrupted on purpose, with the reason on the run so the app can say it: finished steps are
          // not repeated when a person presses Resume, and until then nothing is sent twice.
          r.autoResumeSkipped = { why: d.why, ...(d.nodes ? { nodes: d.nodes } : {}), at: new Date().toISOString() };
          continue;
        }
        try { r.resumedBy = this.resumeRun(r.id).run.id; } catch { /* workflow deleted between the check and here */ }
      }
      this.store.save();
    });
  }
  validate(graph) { return validateGraph(graph, this.registry); }

  /** A workflow change is acknowledged only after it is committed. save() is a 50 ms debounce, so a process
   *  that died inside that window had already told the caller "saved" about a row that never reached disk.
   *  This writes now, and if the write fails it puts the in-memory state back and throws, so the caller gets
   *  an error instead of a success that is not true. */
  commit(undo) {
    try { this.store.flush(); }
    catch (e) {
      try { undo(); } catch { /* the restore must not hide the write failure */ }
      const err = httpError(500, 'could not save: ' + e.message); throw err;
    }
  }

  /** Append-only record of who changed or decided what. `actor` is a label the caller supplies, not a verified identity. */
  audit(action, target, detail = {}, actor = 'api') {
    const a = this.store.data.audit || (this.store.data.audit = []);
    a.unshift({ id: crypto.randomBytes(5).toString('hex'), at: new Date().toISOString(), actor: String(actor).slice(0, 80), action, target, detail });
    if (a.length > 2000) a.length = 2000;
    this.store.save();
  }
  listAudit({ action, target, limit = 100 } = {}) {
    return (this.store.data.audit || []).filter((e) => (!action || e.action === action || e.action.startsWith(action + '.')) && (!target || e.target === target)).slice(0, Math.min(limit, 500));
  }

  createWorkflow({ name, graph, active = false }, actor) {
    if (!name || typeof name !== 'string') throw httpError(400, 'name is required');
    if (this.quota) this.quota.workflow(Object.values(this.store.data.workflows).filter((w) => !w.archived).length);
    const errors = this.validate(graph);
    if (errors.length) throw httpError(400, 'invalid graph', errors);
    const id = crypto.randomBytes(6).toString('hex');
    const wf = { id, name, active: !!active, version: 1, versions: [{ v: 1, graph, createdAt: new Date().toISOString() }], createdAt: new Date().toISOString() };
    this.store.data.workflows[id] = wf;
    this.audit('workflow.created', id, { name, nodes: graph.nodes.length }, actor);
    const aud = this.store.data.audit;
    this.commit(() => { delete this.store.data.workflows[id]; aud.shift(); });
    return this.view(wf);
  }
  updateWorkflow(id, { name, graph, alert, tags }, actor) {
    const wf = this.mustGet(id);
    const snap = JSON.stringify(wf);
    const changed = [];
    if (graph !== undefined) {
      const errors = this.validate(graph);
      if (errors.length) throw httpError(400, 'invalid graph', errors);
      wf.version += 1; wf.versions.push({ v: wf.version, graph, createdAt: new Date().toISOString() }); changed.push(`graph v${wf.version}`);
    }
    if (name) { wf.name = name; changed.push('name'); }
    if (alert !== undefined) {
      if (alert === null) delete wf.alert;
      else { const errs = this.validateAlert(alert); if (errs.length) throw httpError(400, 'invalid alert', errs); wf.alert = alert; }
      changed.push('alert');
    }
    if (tags !== undefined) {
      if (!Array.isArray(tags) || tags.length > 20 || tags.some((t) => typeof t !== 'string' || !t.trim() || t.length > 30)) throw httpError(400, 'tags must be up to 20 short non-empty strings');
      wf.tags = [...new Set(tags.map((t) => t.trim().toLowerCase()))]; changed.push('tags');
    }
    this.audit('workflow.updated', id, { changed }, actor);
    const aud = this.store.data.audit;
    this.commit(() => { this.store.data.workflows[id] = JSON.parse(snap); aud.shift(); });
    return this.view(this.store.data.workflows[id] || wf);
  }
  setActive(id, active, actor) { const wf = this.mustGet(id); if (active && wf.archived) throw httpError(409, 'workflow is archived, restore it first'); const snap = JSON.stringify(wf); wf.active = !!active; this.audit(active ? 'workflow.activated' : 'workflow.deactivated', id, { name: wf.name }, actor); const aud = this.store.data.audit; this.commit(() => { this.store.data.workflows[id] = JSON.parse(snap); aud.shift(); }); return this.view(wf); }
  /** Archive switches the workflow off and hides it from the default list. Nothing is deleted. */
  setArchived(id, archived, actor) {
    const wf = this.mustGet(id); const snap = JSON.stringify(wf); wf.archived = !!archived; if (wf.archived) wf.active = false;
    this.audit(wf.archived ? 'workflow.archived' : 'workflow.unarchived', id, { name: wf.name }, actor); const aud = this.store.data.audit; this.commit(() => { this.store.data.workflows[id] = JSON.parse(snap); aud.shift(); }); return this.view(wf);
  }
  deleteWorkflow(id, actor) { const wf = this.mustGet(id); delete this.store.data.workflows[id]; this.audit('workflow.deleted', id, { name: wf.name }, actor); const aud = this.store.data.audit; this.commit(() => { this.store.data.workflows[id] = wf; aud.shift(); }); }
  validateAlert(a) {
    const e = [];
    if (!a || typeof a !== 'object' || !a.node || typeof a.node.type !== 'string') return ['alert.node must be { type, params }'];
    const c = this.registry.get(a.node.type);
    if (!c || a.node.type.startsWith('trigger.') || a.node.type === 'logic.foreach' || a.node.type === 'review.approval') e.push(`alert.node.type "${a.node.type}" cannot send an alert`);
    else if (c.validate) for (const x of c.validate(a.node.params || {}, this.registry)) e.push(`alert.node: ${x}`);
    if (a.cooldownMinutes !== undefined && !(a.cooldownMinutes >= 0 && a.cooldownMinutes <= 1440)) e.push('alert.cooldownMinutes must be 0-1440');
    return e;
  }
  /** Sends the workflow's failure alert (if set), at most once per cooldown (default 10 min). Never throws. */
  async fireAlert(run) {
    const wf = this.store.data.workflows[run.workflowId];
    if (!wf || !wf.alert || run.status !== 'failed') return;
    const cool = (wf.alert.cooldownMinutes ?? 10) * 60000, now = Date.now();
    if (wf.alertState && now - wf.alertState.at < cool) { wf.alertState.suppressed = (wf.alertState.suppressed || 0) + 1; run.alert = { sent: false, reason: 'cooldown' }; return; }
    const failedStep = run.steps.find((x) => x.status === 'failed');
    const ctx = { workflow: { id: wf.id, name: wf.name }, run: { id: run.id, status: run.status, error: run.error || '', failedNode: failedStep ? failedStep.nodeId : '', suppressed: wf.alertState ? wf.alertState.suppressed || 0 : 0 }, secrets: this.secrets };
    try {
      const { render } = require('./template');
      const params = render(wf.alert.node.params || {}, ctx);
      const conn = this.registry.get(wf.alert.node.type);
      let err;
      for (let i = 0; i < 3; i++) { try { await conn.run(params, ctx, { allowPrivate: this.allowPrivate, sleep: this.sleep || ((ms) => new Promise((r) => setTimeout(r, ms))), registry: this.registry }); err = null; break; } catch (e) { err = e; if (e.retryable === false) break; await (this.sleep || ((ms) => new Promise((r) => setTimeout(r, ms))))(500 * (i + 1)); } }
      if (err) throw err;
      wf.alertState = { at: now, suppressed: 0 }; run.alert = { sent: true };
      this.audit('alert.sent', wf.id, { runId: run.id, via: wf.alert.node.type }, 'engine');
    } catch (e) {
      let msg = String(e.message || e); for (const v of Object.values(this.secrets)) if (typeof v === 'string' && v.length >= 4) msg = msg.split(v).join('***');
      run.alert = { sent: false, error: msg };
      this.audit('alert.failed', wf.id, { runId: run.id, error: msg }, 'engine');
    }
  }
  mustGet(id) { const wf = this.store.data.workflows[id]; if (!wf) throw httpError(404, 'workflow not found'); return wf; }
  getWorkflow(id, full = true) { return this.view(this.mustGet(id), full); }
  /** List view adds the newest real (non-dry) run and the number of failed runs in the last 24 hours. */
  listWorkflows() {
    const last = {}; const failed = {}; const since = Date.now() - 86400000;
    for (const r of this.store.data.runs) {
      if (r.dryRun) continue;
      if (!last[r.workflowId]) last[r.workflowId] = { id: r.id, status: r.status, at: r.finishedAt || r.startedAt || null };
      if ((r.status === 'failed' || r.status === 'interrupted') && Date.parse(r.startedAt || r.finishedAt || 0) >= since) failed[r.workflowId] = (failed[r.workflowId] || 0) + 1;
    }
    return Object.values(this.store.data.workflows).map((w) => ({ ...this.view(w, false), lastRun: last[w.id] || null, failed24h: failed[w.id] || 0 }));
  }
  view(wf, full = true) {
    const cur = wf.versions[wf.versions.length - 1];
    const o = { id: wf.id, name: wf.name, active: wf.active, version: wf.version, createdAt: wf.createdAt, nodes: cur.graph.nodes.length, nodeTypes: [...new Set(cur.graph.nodes.map((n) => n.type))], tags: wf.tags || [], archived: !!wf.archived };
    if (full) { if (wf.alert) o.alert = wf.alert; o.graph = cur.graph; o.versions = wf.versions.map((v) => ({ v: v.v, createdAt: v.createdAt })); }
    return o;
  }
  /** A copy is always inactive, so it cannot fire webhooks or cron by surprise. Tags and alert settings come along. */
  duplicateWorkflow(id, actor) {
    const wf = this.mustGet(id); const cur = wf.versions[wf.versions.length - 1];
    const names = new Set(Object.values(this.store.data.workflows).map((w) => w.name));
    let name = `${wf.name} (copy)`; for (let i = 2; names.has(name); i++) name = `${wf.name} (copy ${i})`;
    const out = this.createWorkflow({ name, graph: JSON.parse(JSON.stringify(cur.graph)), active: false }, actor);
    const upd = {}; if (wf.alert) upd.alert = JSON.parse(JSON.stringify(wf.alert)); if (wf.tags && wf.tags.length) upd.tags = [...wf.tags];
    return Object.keys(upd).length ? this.updateWorkflow(out.id, upd, actor) : out;
  }
  getVersion(id, v) { const wf = this.mustGet(id); const x = wf.versions.find((y) => y.v === Number(v)); if (!x) throw httpError(404, 'version not found'); return x; }
  diffVersions(id, from, to) {
    const wf = this.mustGet(id);
    const a = this.getVersion(id, from), b = this.getVersion(id, to === undefined || to === '' ? wf.version : to);
    return { from: a.v, to: b.v, ...diffGraphs(a.graph, b.graph) };
  }
  /** Restoring never rewrites history: the old graph becomes a new version. */
  restoreVersion(id, v, actor) {
    const old = this.getVersion(id, v);
    const out = this.updateWorkflow(id, { graph: JSON.parse(JSON.stringify(old.graph)) }, actor);
    this.audit('workflow.restored', id, { from: old.v, to: out.version }, actor);
    return out;
  }
  currentGraph(wf, version) {
    const v = version ? wf.versions.find((x) => x.v === version) : wf.versions[wf.versions.length - 1];
    if (!v) throw httpError(404, 'version not found');
    return v;
  }

  /** Starts a run. Returns { run, done } where done resolves when the run finishes. */
  startRun(workflowId, { triggerNodeId, payload = {}, source = 'manual', version, prior = null, resumedFrom, dryRun = false, depth = 0, noSlot = false, agentResume = null } = {}) {
    if (this.quota && !dryRun && ['manual', 'webhook', 'cron'].includes(source)) this.quota.run(); // only fresh runs count, not resumes, approvals or sub-workflows
    const wf = this.mustGet(workflowId);
    const v = this.currentGraph(wf, version);
    const trig = triggerNodeId ? v.graph.nodes.find((n) => n.id === triggerNodeId) : v.graph.nodes.find((n) => n.type.startsWith('trigger.'));
    if (!trig || !trig.type.startsWith('trigger.')) throw httpError(400, 'trigger node not found');
    const run = { id: crypto.randomUUID(), workflowId, workflowName: wf.name, version: v.v, status: 'queued', source, ...(resumedFrom ? { resumedFrom } : {}), trigger: { nodeId: trig.id, type: trig.type, payload }, startedAt: new Date().toISOString(), steps: [] };
    this.store.data.runs.unshift(run);
    if (this.retentionDays && Date.now() - this.lastPurge > 3600000) { this.lastPurge = Date.now(); try { this.purgeRuns({ olderThanDays: this.retentionDays }, 'retention'); } catch { /* never block a run */ } }
    if (this.store.data.runs.length > MAX_RUNS) this.store.data.runs.length = MAX_RUNS;
    const done = (noSlot ? Promise.resolve() : this.slot()).then(async () => {
      try {
        run.startedAt = new Date().toISOString();
        await execute({ run, graph: v.graph, startNodeId: trig.id, registry: this.registry, dryRun, engine: this, depth, secrets: this.secrets, smtp: this.smtp, sleep: this.sleep, allowPrivate: this.allowPrivate, prior, agentResume, onUpdate: () => this.store.save() });
      } catch (e) { run.status = 'failed'; run.error = String(e.message); run.finishedAt = new Date().toISOString(); }
      try { if (!run.dryRun) await this.fireAlert(run); } catch { /* alerts never break a run */ }
      finally { if (!noSlot) this.release(); this.store.save(); }
      return run;
    });
    this.pending.add(done); done.finally(() => this.pending.delete(done));
    this.store.save();
    return { run, done };
  }
  /**
   * Continues a failed or interrupted run as a new run: steps that finished ok are reused (not run again), everything else runs.
   * Same workflow version and trigger payload. `fromStart: true` re-runs everything instead (a replay).
   * A step that was in flight when the process died may already have had its effect (an email sent); it runs again (at-least-once).
   */
  resumeRun(runId, { fromStart = false } = {}, actor) {
    const old = this.getRun(runId);
    if (!['failed', 'interrupted'].includes(old.status) && !fromStart) throw httpError(409, `run is ${old.status}; only failed or interrupted runs can be resumed`);
    if (!this.store.data.workflows[old.workflowId]) throw httpError(404, 'workflow no longer exists');
    const prior = new Map();
    if (!fromStart) for (const st of old.steps) if (st.status === 'ok') prior.set(st.nodeId, { output: st.output, port: st.port });
    const started = this.startRun(old.workflowId, { triggerNodeId: old.trigger.nodeId, payload: old.trigger.payload, source: fromStart ? 'replay' : 'resume', version: old.version, prior: fromStart ? null : prior, resumedFrom: old.id, dryRun: !!old.dryRun });
    this.audit(fromStart ? 'run.replayed' : 'run.resumed', old.workflowId, { from: old.id, to: started.run.id }, actor);
    return started;
  }

  /** Approve or reject a run that is waiting at a review.approval node. Continues it as a new run on the chosen port. */
  decide(runId, { decision, comment = '', by = '' } = {}, actor) {
    const old = this.getRun(runId);
    if (old.status !== 'waiting' || !old.waiting) throw httpError(409, `run is ${old.status}; only waiting runs can be decided`);
    if (old.waiting.kind === 'webhook') throw httpError(409, 'this run is waiting for an event (POST /hooks/resume/<token>), not for a decision');
    if (!['approved', 'rejected'].includes(decision)) throw httpError(400, 'decision must be approved or rejected');
    if (!this.store.data.workflows[old.workflowId]) throw httpError(404, 'workflow no longer exists');
    const prior = new Map();
    for (const st of old.steps) if (st.status === 'ok') prior.set(st.nodeId, { output: st.output, port: st.port });
    const out = { decision, comment: String(comment).slice(0, 2000), by: String(by || actor || '').slice(0, 80), decidedAt: new Date().toISOString(), title: old.waiting.title };
    const agent = this.store.data.agent && this.store.data.agent[old.id]; // an AI agent paused in the middle of its loop continues; any other node just gets the decision
    if (!agent) prior.set(old.waiting.nodeId, { output: out, port: decision });
    const started = this.startRun(old.workflowId, { triggerNodeId: old.trigger.nodeId, payload: old.trigger.payload, source: 'decision', version: old.version, prior, resumedFrom: old.id, ...(agent ? { agentResume: { nodeId: old.waiting.nodeId, state: agent.state, decision: out } } : {}) });
    if (agent) delete this.store.data.agent[old.id];
    old.status = 'resolved'; old.resolvedBy = started.run.id; old.decision = out; old.finishedAt = out.decidedAt;
    this.store.save();
    this.audit(`review.${decision}`, old.workflowId, { run: old.id, next: started.run.id, title: old.waiting.title, comment: out.comment }, out.by || actor);
    return started;
  }
  /** Continue a run that waits at a wait.webhook node. Called by the public endpoint /hooks/resume/<token>. */
  resumeEvent(token, { body = null, query = {}, method = 'POST' } = {}) {
    const old = typeof token === 'string' && token.length >= 32 ? this.store.data.runs.find((r) => r.status === 'waiting' && r.waiting && r.waiting.kind === 'webhook' && r.waiting.token === token) : null;
    if (!old) throw httpError(404, 'no run is waiting for this token (it may already have been used)');
    if (old.waiting.expiresAt && Date.parse(old.waiting.expiresAt) < Date.now()) {
      old.status = 'failed'; old.error = 'timed out waiting for an event'; old.finishedAt = new Date().toISOString(); delete old.waiting; this.store.save();
      this.audit('event.expired', old.workflowId, { run: old.id }, 'engine');
      throw httpError(410, 'this wait has expired');
    }
    if (!this.store.data.workflows[old.workflowId]) throw httpError(404, 'workflow no longer exists');
    const prior = new Map();
    for (const st of old.steps) if (st.status === 'ok') prior.set(st.nodeId, { output: st.output, port: st.port });
    const out = { body, query, method, receivedAt: new Date().toISOString() };
    prior.set(old.waiting.nodeId, { output: out, port: 'main' });
    const started = this.startRun(old.workflowId, { triggerNodeId: old.trigger.nodeId, payload: old.trigger.payload, source: 'event', version: old.version, prior, resumedFrom: old.id, dryRun: !!old.dryRun });
    old.status = 'resolved'; old.resolvedBy = started.run.id; old.finishedAt = out.receivedAt; delete old.waiting.token;
    this.store.save();
    this.audit('event.received', old.workflowId, { run: old.id, next: started.run.id }, 'webhook');
    return started;
  }
  /** Give up on a waiting run (approval or event) without continuing it. */
  cancelWaiting(runId, actor) {
    const old = this.getRun(runId);
    if (old.status !== 'waiting') throw httpError(409, `run is ${old.status}; only waiting runs can be cancelled`);
    if (this.store.data.agent) delete this.store.data.agent[old.id];
    old.status = 'canceled'; old.cancelled = true; old.finishedAt = new Date().toISOString(); if (old.waiting) delete old.waiting.token;
    this.store.save(); this.audit('run.cancelled', old.workflowId, { run: old.id }, actor);
    return old;
  }
  listApprovals() { return this.store.data.runs.filter((r) => r.status === 'waiting' && r.waiting).map((r) => ({ runId: r.id, workflowId: r.workflowId, workflowName: r.workflowName, ...r.waiting })); }

  /** Dashboard numbers over the last `days` days (runs kept in the store only: the newest 1000). */
  stats({ days = 7, workflowId } = {}) {
    const since = Date.now() - days * 86400000;
    const runs = this.store.data.runs.filter((r) => !r.dryRun && Date.parse(r.startedAt) >= since && (!workflowId || r.workflowId === workflowId));
    const done = runs.filter((r) => r.status === 'succeeded' || r.status === 'failed');
    const count = (st) => runs.filter((r) => r.status === st).length;
    const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
    const durs = done.map((r) => r.durationMs).filter((x) => typeof x === 'number').sort((a, b) => a - b);
    const byWf = {};
    for (const r of runs) { const w = byWf[r.workflowId] || (byWf[r.workflowId] = { id: r.workflowId, name: r.workflowName, runs: 0, failed: 0, ms: [], lastAt: r.startedAt, lastStatus: r.status }); w.runs++; if (r.status === 'failed') w.failed++; if (typeof r.durationMs === 'number') w.ms.push(r.durationMs); }
    const perDay = {};
    for (let i = days - 1; i >= 0; i--) perDay[new Date(Date.now() - i * 86400000).toISOString().slice(0, 10)] = { runs: 0, failed: 0 };
    for (const r of runs) { const d = perDay[r.startedAt.slice(0, 10)]; if (d) { d.runs++; if (r.status === 'failed') d.failed++; } }
    return {
      days, totals: { runs: runs.length, succeeded: count('succeeded'), failed: count('failed'), waiting: count('waiting'), interrupted: count('interrupted'), successRate: done.length ? Math.round((100 * count('succeeded')) / done.length) : null },
      avgDurationMs: avg(durs), p95DurationMs: durs.length ? durs[Math.min(durs.length - 1, Math.ceil(durs.length * 0.95) - 1)] : null,
      byWorkflow: Object.values(byWf).map((w) => ({ id: w.id, name: w.name, runs: w.runs, failed: w.failed, successRate: Math.round(100 * (1 - w.failed / w.runs)), avgDurationMs: avg(w.ms), lastAt: w.lastAt, lastStatus: w.lastStatus })).sort((a, b) => b.failed - a.failed || b.runs - a.runs),
      perDay: Object.entries(perDay).map(([day, v]) => ({ day, ...v })),
      recentFailures: runs.filter((r) => r.status === 'failed').slice(0, 10).map((r) => ({ id: r.id, workflowId: r.workflowId, workflowName: r.workflowName, at: r.startedAt, error: r.error })),
      pendingApprovals: this.listApprovals().length,
      alertsFailed: (this.store.data.audit || []).filter((a) => a.action === 'alert.failed' && Date.parse(a.at) >= since).length,
    };
  }
  slot() { if (this.active < this.maxConcurrent) { this.active++; return Promise.resolve(); } return new Promise((r) => this.waiting.push(r)); }
  release() { const n = this.waiting.shift(); if (n) n(); else this.active--; }
  async idle() { while (this.pending.size) await Promise.allSettled([...this.pending]); }

  getRun(id) { const r = this.store.data.runs.find((x) => x.id === id); if (!r) throw httpError(404, 'run not found'); return r; }
  /** Delete finished runs older than N days (running and waiting runs are never deleted). Returns how many went. */
  purgeRuns({ olderThanDays, status } = {}, actor = 'engine') {
    const days = Number(olderThanDays);
    if (!(days >= 0 && days <= 3650)) throw httpError(400, 'olderThanDays must be a number from 0 to 3650');
    const cutoff = Date.now() - days * 86400000, keep = new Set(['running', 'queued', 'waiting']);
    const before = this.store.data.runs.length;
    this.store.data.runs = this.store.data.runs.filter((r) => keep.has(r.status) || Date.parse(r.startedAt) >= cutoff || (status && r.status !== status));
    const removed = before - this.store.data.runs.length;
    if (removed) { this.store.save(); this.audit('runs.purged', '-', { olderThanDays: days, ...(status ? { status } : {}), removed }, actor); }
    return { removed };
  }
  /** Run history as CSV text (one row per run), same filters as listRuns. */
  runsCsv(filters = {}) {
    const q = (v) => { const t = v === undefined || v === null ? '' : String(v); return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? '"' + (/^[=+\-@]/.test(t) ? "'" : '') + t.replace(/"/g, '""') + '"' : t; };
    const rows = this.listRuns({ ...filters, limit: 200 });
    const head = ['run_id', 'workflow', 'status', 'source', 'started_at', 'finished_at', 'duration_ms', 'steps', 'error', 'alert'];
    return { count: rows.length, csv: [head.join(','), ...rows.map((r) => [r.id, r.workflowName, r.status, r.source, r.startedAt, r.finishedAt, r.durationMs, r.steps, r.error, r.alert ? (r.alert.sent ? 'sent' : r.alert.reason || 'failed') : ''].map(q).join(','))].join('\n') + '\n' };
  }
  listRuns({ workflowId, status, source, q, since, limit = 50 } = {}) {
    const needle = q ? String(q).toLowerCase() : '';
    return this.store.data.runs.filter((r) => (!workflowId || r.workflowId === workflowId) && (!status || r.status === status) && (!source || r.source === source) && (!since || r.startedAt >= since)
      && (!needle || String(r.workflowName || '').toLowerCase().includes(needle) || String(r.error || '').toLowerCase().includes(needle) || r.id.startsWith(needle))).slice(0, Math.min(limit, 200))
      .map((r) => ({ id: r.id, workflowId: r.workflowId, workflowName: r.workflowName, version: r.version, status: r.status, source: r.source, ...(r.dryRun ? { dryRun: true } : {}), startedAt: r.startedAt, finishedAt: r.finishedAt, durationMs: r.durationMs, steps: r.steps.length, error: r.error, ...(r.alert ? { alert: r.alert } : {}), ...(r.resumedFrom ? { resumedFrom: r.resumedFrom } : {}) }));
  }
}

function httpError(status, message, details) { const e = new Error(message); e.status = status; e.details = details; return e; }
module.exports = { Engine, httpError, autoResumeDecision, isSideEffecting, graphFor };
