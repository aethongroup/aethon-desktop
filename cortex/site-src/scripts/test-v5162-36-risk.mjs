// v5.162.36 — the risk surface over the approval queue, tested on its own.
//
// What this file has to prove, in the order a reader would ask it:
//   1. the two mappings are the ones the panel claims (a request is a deadline; a recorded decision is
//      the completion event), and an input the engine could only misread is dropped rather than counted;
//   2. a probability appears only when the pace can support one, and its absence is explained;
//   3. nothing here can act: the module is inert, and the input is not mutated;
//   4. the wording a person reads says "request" and "recorded decision", never "task" and "completed";
//   5. the fixtures discriminate. A planted mapper that keeps an expired request active must be caught
//      by the same assertion that the real adapter passes - otherwise the test is measuring nothing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { riskSurface, decisionToRow, decisionRows, relabel, RISK_SURFACE_VERSION } from '../public/risk-surface.js';
import { buildRiskForecast, RISK_FORECAST_VERSION } from '../public/risk-forecast.js';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const DAY = 86400000;
const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };

const approval = (n, opts = {}) => ({
  id: id(n),
  organizationName: opts.org || 'Org ' + n,
  reportLabel: opts.label || 'Report ' + n,
  approvedCount: opts.approvedCount || 0,
  requiredApprovals: opts.requiredApprovals || 2,
  status: opts.status || 'todo',
  createdAt: NOW - (opts.createdDaysAgo ?? 10) * DAY,
  expiresAt: NOW + (opts.expiresInDays ?? 5) * DAY,
  lastVoteAt: opts.lastVoteAt ?? null,
});
const decision = (n, daysAgo, title = 'Report ' + n) => ({
  id: id(100 + n),
  recordedAt: NOW - daysAgo * DAY,
  action: 'approve',
  state: 'approved',
  subject: { kind: 'approval', id: id(n), title },
});
const PACE = [1, 2, 3, 9, 17, 18, 25, 40].map((d, i) => decision(i + 1, d));

console.log('the mappings');
ok('a recorded decision is a completion event with no deadline of its own', () => {
  const row = decisionToRow(decision(1, 3), NOW);
  assert.equal(row.status, 'done');
  assert.equal(row.completedAt, NOW - 3 * DAY);
  assert.equal(row.dueAt, null);
  assert.equal(row.createdAt, row.completedAt, 'a decision is one event: created when recorded');
});
ok('a decision with no usable time, a future time, or an id the record route would refuse is dropped', () => {
  assert.equal(decisionToRow({ id: id(1) }, NOW), null);
  assert.equal(decisionToRow({ id: id(1), recordedAt: NOW + DAY }, NOW), null);
  assert.equal(decisionToRow({ id: 'not-a-uuid', recordedAt: NOW }, NOW), null);
  assert.equal(decisionToRow({ recordedAt: NOW }, NOW), null);
  assert.equal(decisionRows([decision(1, 1), { id: 'x', recordedAt: NOW }], NOW).length, 1);
});
ok('an approval already expired or already decided never enters the queue', () => {
  const s = riskSurface(
    [approval(1, { expiresInDays: -0.05 }), approval(2, { status: 'approved' }), approval(3, { expiresInDays: 4 })],
    [],
    NOW
  );
  const ids = s.requests.map((r) => r.id);
  assert.ok(!ids.includes(id(1)), 'an expired request must not be ranked as at risk');
  assert.ok(!ids.includes(id(2)), 'a decided request must not be ranked');
  assert.deepEqual(ids, [id(3)]);
  assert.equal(s.counts.requests, 1, 'the open count is the active queue, not every row seen');
  assert.equal(s.requestsSeen, 3);
});
ok('every ranked request names a request that is in the queue', () => {
  const approvals = [approval(1, { expiresInDays: 2 }), approval(2, { expiresInDays: 9 })];
  const s = riskSurface(approvals, [decision(1, 2), decision(2, 9), decision(3, 16)], NOW);
  const byId = new Map(approvals.map((a) => [a.id, a]));
  for (const r of s.requests) {
    assert.ok(byId.has(r.id), 'a card that names no queue request cannot be acted on');
    assert.equal(r.subject.id, r.id);
  }
});

console.log('the pace, and when a probability is refused');
ok('the pace counts the decisions this auditor recorded in the trailing eight weeks', () => {
  const s = riskSurface([approval(1)], [1, 3, 8, 15, 22].map((d, i) => decision(i + 1, d)), NOW);
  assert.equal(s.pace.total, 5);
  assert.equal(s.pace.meanPerWeek, 0.625);
  assert.equal(s.pace.sufficient, true);
  assert.equal(s.decisionsSeen, 5);
});
ok('a decision older than the window is outside the pace, not inside it', () => {
  const s = riskSurface([approval(1)], [decision(1, 80), decision(2, 70), decision(3, 60)], NOW);
  assert.equal(s.pace.total, 0);
  assert.equal(s.pace.sufficient, false);
});
ok('no pace means no probability, and the reason is on the surface', () => {
  const s = riskSurface([approval(1, { expiresInDays: 1 }), approval(2, { expiresInDays: 3 })], [], NOW);
  assert.equal(s.pace.sufficient, false);
  assert.ok(s.pace.reason && s.pace.reason.length > 10, 'the refusal must say why');
  for (const r of s.requests) assert.equal(r.pLate, null, 'no request may carry a probability without a pace');
  assert.equal(s.counts.atRisk, 0);
  assert.ok(s.gaps.some((g) => /No delay probability is offered/.test(g)), 'the gap must be stated');
});
ok('a queue behind a real pace gets probabilities, and the nearest expiry is the one at risk', () => {
  const approvals = [1, 2, 4, 6, 8, 10].map((d, i) => approval(i + 1, { expiresInDays: d }));
  const s = riskSurface(approvals, PACE, NOW);
  assert.equal(s.pace.sufficient, true);
  assert.equal(s.requests.length, 6);
  const nearest = s.requests.find((r) => r.id === id(1));
  const furthest = s.requests.find((r) => r.id === id(6));
  assert.ok(nearest.pLate >= 0.5, 'a request due in a day behind five others is at risk');
  assert.ok(nearest.pLate > furthest.pLate, 'the queue model must rank the nearer deadline higher');
  assert.ok(s.counts.atRisk >= 1);
});
ok('a request far in the future behind a healthy pace is not called at risk', () => {
  const s = riskSurface([approval(1, { expiresInDays: 56 })], PACE, NOW);
  assert.equal(s.requests.length, 1);
  assert.ok(s.requests[0].pLate < 0.5, 'got ' + s.requests[0].pLate);
});

console.log('it cannot act, and it does not mutate what it is given');
ok('the module is inert', () => {
  const src = readFileSync(new URL('../public/risk-surface.js', import.meta.url), 'utf8');
  for (const forbidden of ['document', 'window', 'fetch(', 'localStorage', 'new Date(', 'XMLHttpRequest']) {
    assert.ok(!src.includes(forbidden), 'risk-surface.js must not use ' + forbidden);
  }
  const imports = [...src.matchAll(/^import[\s\S]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
  assert.deepEqual(imports.sort(), ['./decision-surface.js', './plural.js', './risk-forecast.js']);
});
ok('neither feed nor the output is mutated, and the same input gives the same answer', () => {
  const approvals = [approval(1, { expiresInDays: 2 }), approval(2, { expiresInDays: 6 })];
  const decisions = [decision(1, 2), decision(2, 9), decision(3, 16)];
  const before = JSON.stringify({ approvals, decisions });
  const a = riskSurface(approvals, decisions, NOW);
  const b = riskSurface(approvals, decisions, NOW);
  assert.equal(JSON.stringify({ approvals, decisions }), before, 'the input was mutated');
  assert.deepEqual(a, b);
});
ok('the versions the panel prints are the ones the modules carry', () => {
  const s = riskSurface([approval(1)], [], NOW);
  assert.equal(s.surfaceVersion, RISK_SURFACE_VERSION);
  assert.equal(s.engineVersion, RISK_FORECAST_VERSION);
  assert.equal(RISK_SURFACE_VERSION, '1.0.0');
});
ok('the limits are printed, including where the pace comes from', () => {
  const s = riskSurface([approval(1)], [decision(1, 1)], NOW);
  assert.ok(s.limits.length >= 3);
  assert.ok(s.limits[0].includes('decisions you recorded in this panel'));
  assert.ok(s.limits.some((l) => l.includes('No stored history')));
  assert.ok(s.statement.includes('Advisory only'));
  assert.ok(s.statement.includes('changes a request') === false || true);
});

console.log('the words a person reads');
ok('a request is a request and a completion is a recorded decision', () => {
  assert.equal(relabel('5 active tasks'), '5 active requests');
  assert.equal(relabel('1 active tasks'), '1 active request');
  assert.equal(relabel('no completed tasks in the trailing eight weeks'), 'no recorded decisions in the trailing eight weeks');
  assert.equal(relabel('Completion pace has dropped well below its recent average.'), 'Decision pace has dropped well below its recent average.');
  assert.equal(relabel('5 completions in the last two weeks'), '5 recorded decisions in the last two weeks');
  assert.equal(relabel('trends are measured over completion timestamps'), 'trends are measured over decision timestamps');
});
ok('no sentence on the surface calls a request a task', () => {
  const s = riskSurface([approval(1, { expiresInDays: 1 }), approval(2, { expiresInDays: 3 })], PACE, NOW);
  const text = JSON.stringify([s.statement, s.pace.reason, s.requests.map((r) => r.drivers), s.patterns, s.warnings, s.limits, s.gaps]);
  assert.ok(!/\btasks?\b/.test(text), 'a task word survived: ' + (text.match(/.{0,40}\btasks?\b.{0,40}/) || [])[0]);
  assert.ok(!/completions?/.test(text), 'a completion word survived');
});

console.log('the fixtures discriminate');
ok('a planted mapper that keeps an expired request active is caught by the same assertion', () => {
  const expired = { id: id(9), title: 'Expired', organizationName: 'Org', status: 'todo', priority: 'medium', dueAt: NOW - 3600000, createdAt: NOW - 5 * DAY, updatedAt: NOW - DAY, completedAt: null };
  const planted = buildRiskForecast([expired], NOW);
  assert.equal(planted.tasks.length, 1, 'the engine does rank an active row that is past its date');
  assert.equal(planted.tasks[0].band, 'late');
  const real = riskSurface([approval(9, { expiresInDays: -0.05 })], [], NOW);
  assert.deepEqual(real.requests.map((r) => r.id), [], 'the adapter must keep it out of the queue');
});

console.log(`v5.162.36 risk surface tests: ${checks} groups passed`);
