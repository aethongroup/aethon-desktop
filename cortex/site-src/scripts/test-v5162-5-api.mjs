// v5.162.5 — the two decision routes, run against the real worker with a stub D1.
//
// The question this answers is not "does the handler exist" but "what does it write". A decision trail
// that also wrote a vote, or that let a client choose its own state, would be an action wearing an audit
// log's clothes. So the stub records every statement and every binding, and the assertions are about the
// writes: exactly one row appended per record, in the activity log, and nothing at all touching an
// approval, a vote or a report.
import assert from 'node:assert/strict';
import worker from '../api-d1/cortex-worker.js';

const ALLOWED = 'https://cortex.example';
const AUDITOR = { id: 'aud-11111111-1111-4111-8111-111111111111', email: 'auditor@example.test', displayName: 'Auditor', sessionId: 'sess-1', tokenHash: 'hash' };
const APPROVAL = { id: '22222222-2222-4222-8222-222222222222', organizationId: 'org-1', shareId: 'share-1', requiredApprovals: 3, status: 'pending', expiresAt: Date.now() + 86400000, membershipId: 'mem-1' };

const activity = [];
const writes = [];

class Stmt {
  constructor(sql) { this.sql = sql; this.args = []; }
  bind(...a) { this.args = a; return this; }
  async first() {
    if (this.sql.includes('FROM cortex_auditor_sessions')) return AUDITOR;
    if (this.sql.includes('FROM cortex_auditor_org_approvals a JOIN cortex_auditor_organization_members')) {
      return this.args[0] === APPROVAL.id ? APPROVAL : null;
    }
    return null;
  }
  async all() {
    if (this.sql.includes("action='decision_recorded'")) return { results: activity.slice() };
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

const good = {
  action: 'approve',
  subjectKind: 'approval',
  subjectId: APPROVAL.id,
  title: 'Northwind Group · Q4 access review',
  decisionCode: 'protect_near_deadlines',
  reason: 'Two of three approvals are in and it expires tonight.',
  confidence: 'high',
  score: 72,
  statementType: 'observed',
  engineVersion: '1.0.0',
  surfaceVersion: '1.0.0',
};
const votesWrites = () => writes.filter((w) => /cortex_auditor_org_approval_votes|cortex_auditor_org_approvals/.test(w.sql));
const activityWrites = () => writes.filter((w) => w.sql.includes('INSERT INTO cortex_auditor_activity'));
let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };

console.log('reads');
{
  const r = await call('GET', '/v1/auditor/decisions', undefined, { auth: false });
  assert.equal(r.status, 401);
  checks++; console.log('  ok  a request with no session is refused');
}
{
  const r = await call('GET', '/v1/auditor/decisions');
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.deepEqual(d.decisions, []);
  assert.equal(writes.length, 0, 'a read wrote something');
  checks++; console.log('  ok  an empty trail reads back as an empty list, and reads write nothing');
}
{
  const r = await call('GET', '/v1/auditor/decisions', undefined, { origin: 'https://evil.example' });
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  checks++; console.log('  ok  a foreign origin gets no allow-origin header');
}

console.log('writes');
{
  const r = await call('POST', '/v1/auditor/decisions', good);
  const d = await r.json();
  assert.equal(r.status, 201);
  assert.equal(d.decision.state, 'approved');
  assert.equal(d.decision.executed, false);
  assert.equal(d.decision.outcome, 'pending_manual_action');
  assert.equal(d.decision.actor, AUDITOR.id);
  assert.equal(activityWrites().length, 1);
  assert.equal(votesWrites().length, 0, 'a recorded decision must not touch an approval or a vote');
  const stored = JSON.parse(activityWrites()[0].args[4]);
  assert.equal(stored.action, 'approve');
  assert.equal(stored.subject.id, APPROVAL.id);
  assert.equal(stored.subject.kind, 'approval');
  assert.equal(stored.reason, good.reason);
  assert.equal(stored.score, 72);
  checks++; console.log('  ok  a decision appends one activity row and touches no approval and no vote');
}
{
  const r = await call('POST', '/v1/auditor/decisions', { ...good, action: 'defer', deferUntil: Date.now() + 86400000 });
  const d = await r.json();
  assert.equal(d.decision.state, 'deferred');
  assert.ok(d.decision.deferUntil > Date.now());
  checks++; console.log('  ok  a deferral records its state and the time the auditor named');
}
{
  const r = await call('POST', '/v1/auditor/decisions', { ...good, action: 'reject' });
  const d = await r.json();
  assert.equal(d.decision.state, 'rejected');
  assert.equal(d.decision.deferUntil, null);
  checks++; console.log('  ok  a rejection records rejected, with no deferral time');
}

console.log('refusals, each naming its field');
const refused = async (body, error, status = 400) => {
  const before = writes.length;
  const r = await call('POST', '/v1/auditor/decisions', body);
  const d = await r.json();
  assert.equal(r.status, status, 'expected ' + status + ' for ' + error + ', got ' + r.status);
  assert.equal(d.error, error);
  assert.equal(writes.length, before, 'a refused request wrote something');
  checks++; console.log('  ok  ' + error);
};
await refused({ ...good, action: 'execute' }, 'invalid_action');
await refused({ ...good, action: 'approved' }, 'invalid_action');
await refused({ ...good, subjectKind: 'task' }, 'invalid_subject_kind');
await refused({ ...good, subjectId: 'not-an-id' }, 'invalid_subject');
await refused({ ...good, reason: '   ' }, 'invalid_reason');
await refused({ ...good, reason: 'x'.repeat(600) }, 'invalid_reason');
await refused({ ...good, score: '72' }, 'invalid_score');
await refused({ ...good, score: null }, 'invalid_score');
await refused({ ...good, score: 101 }, 'invalid_score');
await refused({ ...good, confidence: 'certain' }, 'invalid_confidence');
await refused({ ...good, action: 'defer' }, 'invalid_defer_until');
await refused({ ...good, action: 'defer', deferUntil: Date.now() - 1000 }, 'invalid_defer_until');
await refused({ ...good, deferUntil: Date.now() + 86400000 }, 'invalid_defer_until');
await refused({ ...good, subjectId: '33333333-3333-4333-8333-333333333333' }, 'approval_not_found', 404);
await refused('not json at all', 'invalid_json');
{
  const before = activityWrites().length;
  const r = await call('POST', '/v1/auditor/decisions', { ...good, state: 'executed', executed: true, outcome: 'done', actor: 'someone-else', recordedAt: 1 });
  const d = await r.json();
  assert.equal(r.status, 201);
  assert.equal(d.decision.executed, false, 'the client chose executed');
  assert.equal(d.decision.state, 'approved', 'the client chose the state');
  assert.equal(d.decision.outcome, 'pending_manual_action');
  assert.equal(d.decision.actor, AUDITOR.id, 'the client chose the actor');
  assert.notEqual(d.decision.recordedAt, 1, 'the client chose the time');
  assert.equal(activityWrites().length, before + 1);
  checks++; console.log('  ok  a client cannot choose its own state, outcome, actor or time');
}

console.log('the trail');
{
  const r = await call('GET', '/v1/auditor/decisions');
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.ok(d.decisions.length >= 3, 'expected the records written above');
  for (let i = 1; i < d.decisions.length; i++) {
    assert.ok(Number(d.decisions[i - 1].recordedAt) >= Number(d.decisions[i].recordedAt), 'the trail is not newest first');
  }
  for (const rec of d.decisions) {
    assert.equal(rec.executed, false);
    assert.equal(rec.outcome, 'pending_manual_action');
    assert.ok(rec.subject && rec.subject.kind === 'approval');
  }
  checks++; console.log('  ok  the trail reads back newest first, and every record says nothing was executed');
}
{
  const r = await call('GET', '/v1/auditor/decisions');
  const d = await r.json();
  const keys = Object.keys(d.decisions[0]).sort().join(',');
  assert.ok(keys.includes('decisionCode') && keys.includes('subject') && keys.includes('recordedAt'), 'unexpected record shape: ' + keys);
  checks++; console.log('  ok  the record carries the decision it came from, its subject and when it was recorded');
}

console.log('one definition of the state names');
{
  const src = (await import('node:fs')).readFileSync(new URL('../api-d1/cortex-worker.js', import.meta.url), 'utf8');
  assert.ok(src.includes("action==='approve'?'approved':action==='reject'?'rejected':'deferred'"), 'the worker must map the three actions to the three states');
  assert.ok(!/v1\/auditor\/tasks/.test(src), 'the decision routes must not reintroduce a tasks feed');
  checks++; console.log('  ok  the worker maps exactly three actions to three states and serves no task route');
}

console.log(`v5.162.5 decision API tests: ${checks} groups passed`);
