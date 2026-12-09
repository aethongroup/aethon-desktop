'use strict';
// Triggers and logic nodes.
const { get } = require('../template');

const trig = (type, validate) => ({ type, validate: validate || (() => []), async run(p, ctx) { return { output: ctx.trigger }; } });

function compare(left, op, right) {
  switch (op) {
    case 'eq': return left == right; // eslint-disable-line eqeqeq
    case 'neq': return left != right; // eslint-disable-line eqeqeq
    case 'contains': return Array.isArray(left) ? left.includes(right) : String(left ?? '').toLowerCase().includes(String(right ?? '').toLowerCase());
    case 'startsWith': return String(left ?? '').startsWith(String(right ?? ''));
    case 'gt': return Number(left) > Number(right);
    case 'gte': return Number(left) >= Number(right);
    case 'lt': return Number(left) < Number(right);
    case 'lte': return Number(left) <= Number(right);
    case 'exists': return left !== undefined && left !== null && left !== '';
    case 'truthy': return !!left;
    default: throw Object.assign(new Error(`unknown operator "${op}"`), { retryable: false });
  }
}
const OPS = ['eq', 'neq', 'contains', 'startsWith', 'gt', 'gte', 'lt', 'lte', 'exists', 'truthy'];

const sleepDefault = (ms) => new Promise((r) => setTimeout(r, ms));
const MAX_ITEMS = 1000;

// Runs one connector action per item. `do` = { type, params, retry?: {max, backoffMs, factor, maxBackoffMs} }.
// Inside `do.params`, {{item}}, {{index}} and {{count}} are available next to the usual trigger/nodes/secrets.
const foreach = {
  type: 'logic.foreach',
  raw: ['do'],
  validate(p, registry) {
    const e = [];
    if (p.items !== undefined && !Array.isArray(p.items) && typeof p.items !== 'string') e.push('params.items must be an array or a {{template}}');
    const d = p.do;
    if (!d || typeof d !== 'object' || typeof d.type !== 'string') return [...e, 'params.do must be { type, params }'];
    if (d.type.startsWith('trigger.') || d.type === 'logic.foreach') e.push('params.do.type cannot be a trigger or another foreach');
    else if (registry && !registry.get(d.type)) e.push(`params.do.type "${d.type}" is unknown`);
    if (p.onError !== undefined && !['stop', 'continue'].includes(p.onError)) e.push('params.onError must be stop or continue');
    if (p.maxItems !== undefined && !(p.maxItems >= 1 && p.maxItems <= MAX_ITEMS)) e.push(`params.maxItems must be 1-${MAX_ITEMS}`);
    return e;
  },
  async run(p, ctx, { registry, signal, allowPrivate, sleep = sleepDefault, redact = (v) => v }) {
    const { render } = require('../template');
    const items = p.items === undefined || p.items === null ? [] : p.items;
    if (!Array.isArray(items)) throw Object.assign(new Error('items did not resolve to an array'), { retryable: false });
    const limit = Math.min(p.maxItems || MAX_ITEMS, MAX_ITEMS);
    if (items.length > limit) throw Object.assign(new Error(`${items.length} items is over the limit of ${limit}`), { retryable: false });
    const conn = registry.get(p.do.type);
    const r = p.do.retry || {};
    const max = Math.min(r.max || 0, 10), backoff = r.backoffMs ?? 500, factor = r.factor ?? 2, cap = r.maxBackoffMs ?? 30000;
    const results = []; let errors = 0;
    for (let index = 0; index < items.length; index++) {
      if (signal && signal.aborted) throw signal.reason || new Error('aborted');
      const ictx = { ...ctx, item: items[index], index, count: items.length };
      const params = render(p.do.params || {}, ictx);
      let attempts = 0, out, err;
      for (let a = 1; a <= max + 1; a++) {
        attempts = a;
        try { out = (await conn.run(params, ictx, { signal, allowPrivate, sleep, registry })).output; err = null; break; }
        catch (e) {
          err = e;
          if (a > max || e.retryable === false) break;
          await sleep(Math.min(cap, Math.round(backoff * Math.pow(factor, a - 1))));
        }
      }
      if (err) {
        errors++;
        results.push({ index, ok: false, attempts, error: redact(String(err.message || err)) });
        if (p.onError !== 'continue') throw Object.assign(new Error(`item ${index} failed: ${redact(String(err.message || err))}`), { output: { count: items.length, done: index, errors, results }, retryable: false });
      } else results.push({ index, ok: true, attempts, output: out === undefined ? null : out });
    }
    return { output: { count: items.length, errors, results, outputs: results.map((x) => (x.ok ? x.output : null)) } };
  },
};

// Human review gate: pauses the run until someone approves or rejects it (see POST /api/runs/:id/decision).
// Routes on port "approved" or "rejected". Put a message node (Slack, email, WhatsApp...) before it to tell the reviewer.
const approval = {
  type: 'review.approval',
  validate: (p) => (typeof p.title === 'string' && p.title ? [] : ['params.title is required']),
  async run(p) { return { pause: { kind: 'approval', title: String(p.title), message: p.message === undefined ? '' : String(p.message), assignee: p.assignee === undefined ? '' : String(p.assignee) } }; },
};

// Calls another workflow and waits for its result. The child runs as its own run (source "subflow") and inherits dry run.
// params: workflow (id or exact name), payload (object, templates allowed). Output: { runId, status, output }.
const flowCall = {
  type: 'flow.call',
  validate: (p) => (typeof p.workflow === 'string' && p.workflow ? (p.payload !== undefined && (typeof p.payload !== 'object' || p.payload === null) ? ['params.payload must be an object'] : []) : ['params.workflow (id or name) is required']),
  async run(p, ctx, { engine, depth = 0, dryRun = false }) {
    if (!engine) throw Object.assign(new Error('sub-workflows are not available here'), { retryable: false });
    if (depth >= 5) throw Object.assign(new Error('sub-workflows are nested too deep (max 5), is there a loop?'), { retryable: false });
    const all = engine.listWorkflows();
    const target = all.find((w) => w.id === p.workflow) || all.find((w) => w.name === p.workflow);
    if (!target) throw Object.assign(new Error(`workflow "${p.workflow}" not found`), { retryable: false });
    const { run, done } = engine.startRun(target.id, { payload: p.payload || {}, source: 'subflow', dryRun, depth: depth + 1, noSlot: true });
    await done;
    if (run.status === 'waiting') throw Object.assign(new Error(`sub-workflow "${target.name}" is waiting for approval or an event; sub-workflows must finish on their own`), { retryable: false });
    if (run.status !== 'succeeded') throw Object.assign(new Error(`sub-workflow "${target.name}" ${run.status}: ${run.error || 'no details'}`), { retryable: false });
    return { output: { runId: run.id, status: run.status, output: run.output } };
  },
};

// Pauses until something calls POST /hooks/resume/<token> (the token is shown on the run). The body becomes this node's output.
const waitWebhook = {
  type: 'wait.webhook',
  validate: (p) => (p.timeoutMinutes !== undefined && !(Number(p.timeoutMinutes) > 0 && Number(p.timeoutMinutes) <= 43200) ? ['params.timeoutMinutes must be 1 to 43200'] : []),
  async run(p) {
    const token = require('crypto').randomBytes(24).toString('hex');
    return { pause: { kind: 'webhook', title: p.title ? String(p.title) : 'Waiting for an event', message: p.message === undefined ? '' : String(p.message), token, ...(p.timeoutMinutes ? { expiresAt: new Date(Date.now() + Number(p.timeoutMinutes) * 60000).toISOString() } : {}) } };
  },
};

module.exports = [
  foreach,
  approval,
  flowCall,
  waitWebhook,
  trig('trigger.manual'),
  trig('trigger.webhook', (p) => (p.path && /^\/[A-Za-z0-9/_-]*$/.test(p.path) ? [] : ['params.path is required and must look like /my-hook'])),
  trig('trigger.cron', (p) => { try { require('../cron').parse(p.cron); return []; } catch (e) { return [`params.cron: ${e.message}`]; } }),
  {
    type: 'logic.if',
    validate: (p) => (OPS.includes(p.op) ? [] : [`params.op must be one of ${OPS.join(', ')}`]),
    async run(p) { const r = compare(p.left, p.op, p.right); return { output: { result: r }, port: r ? 'true' : 'false' }; },
  },
  {
    type: 'logic.set',
    validate: (p) => (p.values && typeof p.values === 'object' ? [] : ['params.values must be an object']),
    async run(p) { return { output: { ...p.values } }; },
  },
  {
    type: 'logic.delay',
    validate: (p) => (Number(p.ms) >= 0 && Number(p.ms) <= 60000 ? [] : ['params.ms must be 0-60000']),
    async run(p, ctx, { sleep }) { await sleep(Number(p.ms)); return { output: { waitedMs: Number(p.ms) } }; },
  },
];
module.exports.compare = compare;
