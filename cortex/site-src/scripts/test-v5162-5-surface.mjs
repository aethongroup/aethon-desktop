// v5.162.5 — the decision surface over the approval queue: the adapter, the ranking and the record.
//
// These are calculation tests against fixed approvals, not source-grep tests. The engine underneath has
// its own tests; what is checked here is the part this release added: that an approval becomes the row
// shape the engine reads, that a decision always names a request a person can actually decide, that the
// record cannot exist without the fields the trail needs, and that a deferral cannot exist without a
// time. The last group holds the module to being inert: it may not touch a document, a network or a
// clock of its own.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SURFACE_VERSION,
  approvalToRow,
  approvalRows,
  decisionSurface,
  validateDecisionInput,
  decisionRecord,
  CONFIDENCE_LEVELS,
} from '../public/decision-surface.js';

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };
const NOW = Date.UTC(2026, 11, 17, 12, 0, 0);
const HOUR = 3600000;
const DAY = 86400000;
const A = (over = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  organizationName: 'Northwind Group',
  reportLabel: 'Q4 access review',
  requiredApprovals: 3,
  approvedCount: 0,
  status: 'pending',
  createdAt: NOW - 2 * DAY,
  expiresAt: NOW + 6 * HOUR,
  ...over,
});

console.log('adapter');
ok('a pending approval with no vote is work to do', () => {
  assert.equal(approvalToRow(A(), NOW).status, 'todo');
});
ok('a pending approval with a vote in is in progress, not todo', () => {
  assert.equal(approvalToRow(A({ approvedCount: 2 }), NOW).status, 'in_progress');
});
ok('an approval that has passed its expiry is not work to do', () => {
  assert.equal(approvalToRow(A({ expiresAt: NOW - 1 }), NOW).status, 'cancelled');
});
ok('decided approvals are terminal in both directions', () => {
  assert.equal(approvalToRow(A({ status: 'approved' }), NOW).status, 'done');
  assert.equal(approvalToRow(A({ status: 'rejected' }), NOW).status, 'cancelled');
  assert.equal(approvalToRow(A({ status: 'expired' }), NOW).status, 'cancelled');
});
ok('the row carries the request it came from, so a card can name it', () => {
  const row = approvalToRow(A({ approvedCount: 2 }), NOW);
  assert.equal(row.approval.id, A().id);
  assert.equal(row.approval.approvedCount, 2);
  assert.equal(row.approval.requiredApprovals, 3);
  assert.equal(row.dueAt, NOW + 6 * HOUR);
});
ok('the title names the organization and the report, never just one of them', () => {
  assert.equal(approvalToRow(A(), NOW).title, 'Northwind Group · Q4 access review');
});
ok('unreadable rows are dropped rather than turned into approvals', () => {
  assert.equal(approvalRows([null, {}, { id: '' }, { id: 'x' }, A()], NOW).length, 1);
  assert.equal(approvalRows('not an array', NOW).length, 0);
});

console.log('surface');
ok('a request due inside the window produces a ranked decision naming it', () => {
  const s = decisionSurface([A()], NOW);
  assert.equal(s.approvalsSeen, 1);
  assert.ok(s.decisions.length >= 1, 'expected at least one decision');
  const d = s.decisions[0];
  assert.ok(d.subject, 'every decision names an approval');
  assert.equal(d.subject.id, A().id);
  assert.ok(Number.isFinite(d.priority.score), 'the score is a number');
  assert.ok(['observed', 'inferred'].includes(d.statementType));
  assert.equal(d.rank, 1);
});
ok('an empty queue yields no decisions and says so through the count', () => {
  const s = decisionSurface([], NOW);
  assert.equal(s.approvalsSeen, 0);
  assert.equal(s.decisions.length, 0);
  assert.ok(typeof s.statement === 'string' && s.statement.length > 0);
});
ok('a queue with only expired requests produces no decision to act on', () => {
  const s = decisionSurface([A({ expiresAt: NOW - HOUR })], NOW);
  assert.equal(s.decisions.length, 0);
});
ok('every decision names at least one approval that is actually in the queue', () => {
  const list = [A(), A({ id: '33333333-3333-4333-8333-333333333333', organizationName: 'Contoso', expiresAt: NOW + 2 * DAY })];
  const ids = new Set(list.map((a) => a.id));
  const s = decisionSurface(list, NOW);
  for (const d of s.decisions) assert.ok(d.subjectIds.some((id) => ids.has(id)), d.code + ' names an approval that is not in the queue');
});
ok('the same input produces the same ranking, and nothing is mutated', () => {
  const list = [A(), A({ id: '33333333-3333-4333-8333-333333333333', expiresAt: NOW + 2 * DAY })];
  const snapshot = JSON.stringify(list);
  const one = decisionSurface(list, NOW).decisions.map((d) => d.code).join(',');
  const two = decisionSurface(list, NOW).decisions.map((d) => d.code).join(',');
  assert.equal(one, two);
  assert.equal(JSON.stringify(list), snapshot, 'the approvals were mutated');
});
ok('the surface reports the versions it was built from', () => {
  const s = decisionSurface([A()], NOW);
  assert.equal(s.surfaceVersion, SURFACE_VERSION);
  assert.ok(typeof s.engineVersion === 'string' && s.engineVersion.length > 0);
});

console.log('validation, which the server repeats');
const good = { action: 'approve', subjectKind: 'approval', subjectId: A().id, reason: 'Expires in six hours.', score: 72, confidence: 'high' };
ok('a well formed record passes', () => assert.equal(validateDecisionInput(good, NOW).ok, true));
ok('an unknown action is refused, including execute', () => {
  for (const action of ['execute', 'approved', '', null]) assert.equal(validateDecisionInput({ ...good, action }, NOW).error, 'action');
});
ok('a subject that is not an approval is refused', () => {
  assert.equal(validateDecisionInput({ ...good, subjectKind: 'task' }, NOW).error, 'subjectKind');
});
ok('a subject id that is not an id is refused', () => {
  for (const subjectId of ['', 'x', null, 42]) assert.equal(validateDecisionInput({ ...good, subjectId }, NOW).error, 'subjectId');
});
ok('a missing or oversized reason is refused', () => {
  assert.equal(validateDecisionInput({ ...good, reason: '   ' }, NOW).error, 'reason');
  assert.equal(validateDecisionInput({ ...good, reason: 'x'.repeat(501) }, NOW).error, 'reason');
});
ok('a score must be a real number in range, not a string and not null', () => {
  for (const score of ['72', null, -1, 101, NaN, Infinity]) assert.equal(validateDecisionInput({ ...good, score }, NOW).error, 'score');
});
ok('a confidence must be one of the three levels', () => {
  for (const confidence of ['certain', '', null]) assert.equal(validateDecisionInput({ ...good, confidence }, NOW).error, 'confidence');
  for (const confidence of CONFIDENCE_LEVELS) assert.equal(validateDecisionInput({ ...good, confidence }, NOW).ok, true);
});
ok('a deferral without a time is refused', () => {
  assert.equal(validateDecisionInput({ ...good, action: 'defer' }, NOW).error, 'deferUntil');
  assert.equal(validateDecisionInput({ ...good, action: 'defer', deferUntil: null }, NOW).error, 'deferUntil');
});
ok('a deferral into the past or to now is refused', () => {
  assert.equal(validateDecisionInput({ ...good, action: 'defer', deferUntil: NOW }, NOW).error, 'deferUntil');
  assert.equal(validateDecisionInput({ ...good, action: 'defer', deferUntil: NOW - HOUR }, NOW).error, 'deferUntil');
  assert.equal(validateDecisionInput({ ...good, action: 'defer', deferUntil: NOW + HOUR }, NOW).ok, true);
});
ok('a time on a decision that is not a deferral is refused', () => {
  for (const action of ['approve', 'reject']) assert.equal(validateDecisionInput({ ...good, action, deferUntil: NOW + HOUR }, NOW).error, 'deferUntil');
});

console.log('the record the trail stores');
const surface = decisionSurface([A({ approvedCount: 2 })], NOW);
const decision = surface.decisions[0];
const recordOf = (over = {}) => decisionRecord({
  decision,
  action: 'approve',
  reason: 'Two of three approvals are in and it expires tonight.',
  confidence: decision.confidence.level,
  score: decision.priority.score,
  subjectId: decision.subject.id,
  subjectKind: 'approval',
  title: decision.title,
  ...over,
}, NOW, 'auditor-1');
ok('approve records approved, and nothing was executed', () => {
  const r = recordOf();
  assert.equal(r.state, 'approved');
  assert.equal(r.executed, false);
  assert.equal(r.outcome, 'pending_manual_action');
  assert.equal(r.deferUntil, null);
  assert.equal(r.actor, 'auditor-1');
  assert.equal(r.recordedAt, NOW);
});
ok('reject and defer are distinct states, not one "not approved" bucket', () => {
  assert.equal(recordOf({ action: 'reject' }).state, 'rejected');
  const d = recordOf({ action: 'defer', deferUntil: NOW + DAY });
  assert.equal(d.state, 'deferred');
  assert.equal(d.deferUntil, NOW + DAY);
});
ok('the record names the approval it is about', () => {
  const r = recordOf();
  assert.equal(r.subject.kind, 'approval');
  assert.equal(r.subject.id, decision.subject.id);
  assert.ok(r.subject.title.length > 0);
});
ok('an impossible record throws instead of being written vaguely', () => {
  assert.throws(() => recordOf({ action: 'defer' }), /deferUntil/);
  assert.throws(() => recordOf({ action: 'execute' }), /action/);
  assert.throws(() => recordOf({ score: 140 }), /score/);
});

console.log('the words on the card are about requests, not tasks');
ok('no card string calls an approval a task', () => {
  const s = decisionSurface([A({ approvedCount: 2 }), A({ id: '33333333-3333-4333-8333-333333333333', expiresAt: NOW + 2 * DAY })], NOW);
  const strings = [];
  for (const d of s.decisions) {
    strings.push(d.title || '', d.reason || '');
    if (d.confidence) strings.push(...(d.confidence.limits || []));
    if (d.risk) strings.push(...(d.risk.sideEffects || []));
    if (d.comparison) strings.push(d.comparison.expected || '', d.comparison.worst || '', d.comparison.basis || '');
  }
  strings.push(s.statement || '');
  for (const str of strings) assert.ok(!/\btasks?\b/i.test(str), 'a card still says task: ' + str);
});
ok('a queue of exactly one reads as one request, not one requests', () => {
  const s = decisionSurface([A()], NOW);
  const d = s.decisions[0];
  assert.ok(/1 active request (falls|has)\b/.test(d.reason), 'singular is wrong: ' + d.reason);
  assert.ok(!/1 active requests/.test(d.comparison.expected), 'plural after one: ' + d.comparison.expected);
});

console.log('inertness');
ok('the surface imports the engine and nothing else', () => {
  const src = readFileSync(new URL('../public/decision-surface.js', import.meta.url), 'utf8');
  const imports = [...src.matchAll(/^import[\s\S]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
  assert.deepEqual(imports, ['./decision-engine.js']);
});
ok('the surface cannot touch a page, a network or storage', () => {
  const src = readFileSync(new URL('../public/decision-surface.js', import.meta.url), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const forbidden of ['document.', 'window.', 'fetch(', 'localStorage', 'XMLHttpRequest', 'new Date(']) {
    assert.ok(!code.includes(forbidden), 'decision-surface.js must not use ' + forbidden);
  }
});

console.log(`v5.162.5 decision surface tests: ${checks} groups passed`);
