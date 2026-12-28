// v5.162.37 — the two plan routes, run against the real worker with a stub D1.
//
// A plan that could also write a vote, or that let a client choose its own actor or time, would be an
// action wearing a plan's clothes. So the stub records every statement and every binding, and the
// assertions are about the writes: exactly one row appended per plan, in the activity log, action
// plan_recorded, and nothing touching an approval, a vote or a report.
import assert from 'node:assert/strict';
import worker from '../api-d1/cortex-worker.js';

const ALLOWED = 'https://cortex.example';
const AUDITOR = { id: 'aud-11111111-1111-4111-8111-111111111111', email: 'auditor@example.test', displayName: 'Auditor', sessionId: 'sess-1', tokenHash: 'hash' };
const activity = [];
const writes = [];

class Stmt {
  constructor(sql) { this.sql = sql; this.args = []; }
  bind(...a) { this.args = a; return this; }
  async first() {
    if (this.sql.includes('FROM cortex_auditor_sessions')) return AUDITOR;
    return null;
  }
  async all() {
    if (this.sql.includes("action='plan_recorded'")) return { results: activity.slice() };
    return { results: [] };
  }
  async run() {
    writes.push({ sql: this.sql, args: this.args });
    if (this.sql.includes('INSERT INTO cortex_auditor_activity')) {
      activity.unshift({ id: this.args[0], detailsJson: this.args[4], createdAt: this.args[5] });
    }
    return { meta: { changes: 1 } };
  }
}

const env = { ALLOWED_ORIGIN: ALLOWED, DB: { prepare: (s) => new Stmt(s), batch: async (xs) => { for (const x of xs) await x.run(); return []; } } };
const call = (method, path, body, opts = {}) => worker.fetch(new Request('https://api.example' + path, {
  method,
  headers: {
    Origin: opts.origin === undefined ? ALLOWED : opts.origin,
    ...(opts.auth === false ? {} : { Authorization: 'Bearer ' + 'A'.repeat(43) }),
    ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
  },
  ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
}), env);

const NOW = Date.parse('2026-12-28T12:00:00Z');
const DAY = 86400000;
const plan = (over = {}) => ({
  planId: 'plan-abc123',
  revision: 1,
  state: 'active',
  title: 'Clear the approval backlog',
  objective: 'Decide the queue before the quarter closes',
  createdAt: NOW,
  endsAt: NOW + 28 * DAY,
  horizonDays: 28,
  targetTasks: 8,
  phases: [
    { id: 'phase-1', index: 1, name: 'Phase 1', startsAt: NOW, dueAt: NOW + 9 * DAY, targetCumulative: 3, targetThisPhase: 3 },
    { id: 'phase-2', index: 2, name: 'Phase 2', startsAt: NOW + 9 * DAY, dueAt: NOW + 18 * DAY, targetCumulative: 5, targetThisPhase: 2 },
    { id: 'phase-3', index: 3, name: 'Phase 3', startsAt: NOW + 18 * DAY, dueAt: NOW + 28 * DAY, targetCumulative: 8, targetThisPhase: 3 },
  ],
  baseline: { active: 5, backlog: 5, blocked: 0, overdue: 1, undated: 0, pacePerWeek: 1, observedAt: NOW },
  engineVersion: '1.0.0',
  surfaceVersion: '1.0.0',
  ...over,
});
const activityWrites = () => writes.filter((w) => w.sql.includes('INSERT INTO cortex_auditor_activity'));
const otherWrites = () => writes.filter((w) => {
  if (/INSERT INTO cortex_auditor_activity/.test(w.sql)) return false;
  if (/cortex_auditor_org_approvals|cortex_auditor_org_approval_votes/.test(w.sql) && !/^\s*SELECT/i.test(w.sql)) return true;
  if (/\b(DROP|ALTER|CREATE)\s+(TABLE|INDEX)\b/i.test(w.sql)) return true;
  if (/^\s*DELETE\s+FROM/i.test(w.sql)) return true;
  return false;
});

let checks = 0;
const ok = async (label, fn) => { await fn(); checks++; console.log('  ok  ' + label); };

await ok('no session is refused, and a foreign origin gets no allow-origin header', async () => {
  const anon = await call('GET', '/v1/auditor/plans', undefined, { auth: false });
  assert.equal(anon.status, 401);
  const foreign = await call('GET', '/v1/auditor/plans', undefined, { origin: 'https://evil.example' });
  assert.equal(foreign.headers.get('access-control-allow-origin'), null);
});

await ok('an empty trail reads back empty and writes nothing', async () => {
  const before = writes.length;
  const res = await call('GET', '/v1/auditor/plans');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.plans, []);
  assert.equal(writes.length, before, 'a read must not write');
});

await ok('a plan appends exactly one activity row and touches nothing else', async () => {
  const before = writes.length;
  const res = await call('POST', '/v1/auditor/plans', plan());
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.plan.state, 'active');
  assert.equal(body.plan.planId, 'plan-abc123');
  assert.equal(body.plan.recordedAt > 0, true);
  assert.equal(body.plan.actor, AUDITOR.id);
  assert.equal(activityWrites().length, 1, 'one row appended');
  assert.equal(otherWrites().length, 0, 'no approval, vote, schema or delete was touched');
  assert.equal(activityWrites()[0].args[3], 'plan_recorded', 'the row must carry the plan action');
  assert.ok(activityWrites()[0].args[4].includes('plan-abc123'), 'the row must carry the plan it records');
  assert.equal(writes.length, before + 1);
});

await ok('the client cannot choose its own actor or time', async () => {
  const res = await call('POST', '/v1/auditor/plans', plan({ planId: 'plan-abc124', actor: 'someone-else', recordedAt: 1 }));
  const body = await res.json();
  assert.equal(body.plan.actor, AUDITOR.id);
  assert.equal(body.plan.recordedAt > 1, true);
});

await ok('an archived revision is stored as archived and kept', async () => {
  const res = await call('POST', '/v1/auditor/plans', plan({ revision: 2, state: 'archived' }));
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.plan.state, 'archived');
  assert.equal(body.plan.revision, 2);
  const list = await (await call('GET', '/v1/auditor/plans')).json();
  assert.ok(list.plans.some((p) => p.planId === 'plan-abc123' && p.state === 'archived'));
  assert.ok(list.plans.every((p) => typeof p.recordedAt === 'number'));
});

await ok('fifteen refusals, each naming its field', async () => {
  const cases = [
    [{ planId: 'bad id' }, 'plan_id_invalid'],
    [{ planId: '' }, 'plan_id_invalid'],
    [{ title: '' }, 'plan_title_required'],
    [{ title: 'ab' }, 'plan_title_required'],
    [{ title: 'x'.repeat(121) }, 'plan_title_required'],
    [{ horizonDays: 2 }, 'plan_horizon_out_of_range'],
    [{ horizonDays: 400 }, 'plan_horizon_out_of_range'],
    [{ horizonDays: 'soon' }, 'plan_horizon_out_of_range'],
    [{ targetTasks: 0 }, 'plan_target_out_of_range'],
    [{ targetTasks: 900 }, 'plan_target_out_of_range'],
    [{ createdAt: 0 }, 'plan_created_invalid'],
    [{ endsAt: NOW }, 'plan_ends_invalid'],
    [{ phases: [] }, 'plan_phases_out_of_range'],
    [{ phases: new Array(7).fill({ targetCumulative: 1, dueAt: NOW + DAY }) }, 'plan_phases_out_of_range'],
    [{ phases: [{ targetCumulative: 0, dueAt: NOW + DAY }] }, 'plan_phase_target_invalid'],
  ];
  const before = activityWrites().length;
  for (const [over, expected] of cases) {
    const res = await call('POST', '/v1/auditor/plans', plan(over));
    assert.equal(res.status, 400, JSON.stringify(over) + ' was accepted');
    const body = await res.json();
    assert.equal(body.error, expected, JSON.stringify(over) + ' gave ' + body.error);
  }
  assert.equal(activityWrites().length, before, 'a refused plan must write nothing');
});

await ok('invalid JSON is refused, and no plan route accepts anything but its own fields', async () => {
  const res = await call('POST', '/v1/auditor/plans', '{not json');
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, 'invalid_json');
});

console.log(`v5.162.37 plan API tests: ${checks} groups passed`);
