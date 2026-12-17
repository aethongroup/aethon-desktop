// v5.80 decision engine — calculation tests against known data.
//
// These are not source-grep tests. They feed the engine fixed task rows with
// hand-computed expected values and check the arithmetic, the ranking, the
// conflict detection, the empty and invalid inputs, and the audit record shape.
import assert from 'node:assert/strict';
import {
  buildDecisionSet,
  analyseIndicators,
  createDecisionRecord,
  pickFocusTask,
  PRIORITY_WEIGHTS,
  DECISION_ACTIONS,
  ACTION_STATES,
} from '../public/decision-engine.js';

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 16, 9, 0, 0);
const ago = (days) => NOW - days * DAY;
const ahead = (days) => NOW + days * DAY;

let checks = 0;
const ok = (label, fn) => {
  fn();
  checks++;
  console.log('  ok  ' + label);
};

// --- fixture A: a known, fully worked task set -------------------------------
const fixtureA = [
  { id: 't1', title: 'Restore backup job', organizationName: 'Alpha', status: 'blocked', priority: 'critical', createdAt: ago(30), updatedAt: ago(10), dueAt: ago(2) },
  { id: 't2', title: 'Sign off policy', organizationName: 'Alpha', status: 'in_progress', priority: 'high', createdAt: ago(10), updatedAt: ago(1), dueAt: ahead(2) },
  { id: 't3', title: 'Collect evidence', organizationName: 'Alpha', status: 'todo', priority: 'medium', createdAt: ago(3), updatedAt: ago(3), dueAt: ahead(6) },
  { id: 't4', title: 'Draft memo', organizationName: 'Beta', status: 'todo', priority: 'low', createdAt: ago(20), updatedAt: ago(20), dueAt: null },
  { id: 't5', title: 'Close access review', organizationName: 'Alpha', status: 'done', priority: 'medium', createdAt: ago(10), updatedAt: ago(4), dueAt: null, completedAt: ago(4) },
  { id: 't6', title: 'Rotate keys', organizationName: 'Beta', status: 'done', priority: 'medium', createdAt: ago(20), updatedAt: ago(12), dueAt: null, completedAt: ago(12) },
  { id: 't7', title: 'Impossible dates', organizationName: 'Alpha', status: 'done', priority: 'medium', createdAt: ago(30), updatedAt: ago(40), dueAt: null, completedAt: ago(40) },
  { id: 't8', title: 'Patch server', organizationName: 'Gamma', status: 'in_progress', priority: 'medium', createdAt: ago(5), updatedAt: ago(5), dueAt: ahead(1) },
  { id: 't9', title: 'Cancelled thing', organizationName: 'Gamma', status: 'cancelled', priority: 'medium', createdAt: ago(5), updatedAt: ago(5), dueAt: null },
  { id: 't10', title: 'Late report', organizationName: 'Alpha', status: 'todo', priority: 'high', createdAt: ago(8), updatedAt: ago(8), dueAt: ago(1) },
];

console.log('v5.80 decision engine — indicators');
const ind = analyseIndicators(fixtureA, NOW);
ok('counts active, blocked, overdue, near-due, undated, stale and priority work exactly', () => {
  assert.deepEqual(
    { ...ind.totals },
    {
      tasks: 10,
      active: 6,
      blocked: 1,
      inProgress: 2,
      overdue: 2,
      dueSoon3: 2,
      dueSoon7: 3,
      undated: 1,
      stale: 3,
      critical: 1,
      high: 2,
      backlog: 4,
      done: 3,
      cancelled: 1,
      unknownStatus: 0,
    }
  );
});
ok('completion pace and median come only from valid completed tasks', () => {
  assert.equal(ind.completion.valid, 2, 'the task completed before it was created must be rejected');
  assert.equal(ind.completion.recent28, 2);
  assert.equal(ind.completion.weeklyPace, 0.5);
  assert.equal(ind.completion.medianDays, 7, 'median of 6 and 8 days');
});
ok('oldest blocked and overdue ages are measured from the rows', () => {
  assert.equal(ind.pressure.oldestBlockedDays, 10);
  assert.equal(ind.pressure.oldestOverdueDays, 2);
});
ok('organization shares are computed over active work', () => {
  assert.equal(ind.orgs[0].name, 'Alpha');
  assert.equal(ind.orgs[0].active, 4);
  assert.equal(ind.orgs[0].blocked, 1);
  assert.equal(ind.orgs[0].overdue, 2);
  assert.equal(ind.orgs[0].done, 2);
  assert.equal(Math.round(ind.orgs[0].share * 100), 67);
});

console.log('v5.80 decision engine — decisions');
const setA = buildDecisionSet(fixtureA, NOW);
ok('derives the expected recommendation set', () => {
  assert.deepEqual(
    setA.decisions.map((d) => d.code).sort(),
    ['close_out_stale', 'date_undated', 'protect_near_deadlines', 'rebalance_deadlines', 'triage_critical', 'unblock_stalled', 'workload_concentration']
  );
  assert.equal(setA.counts.decisions, 7);
  assert.equal(setA.counts.inferred, 0, 'nothing in fixture A depends on a projection');
});
ok('every recommendation carries a reason, a confidence and a statement type', () => {
  for (const d of setA.decisions) {
    assert.ok(d.reason.length > 10, d.code + ' needs a reason');
    assert.ok(['observed', 'inferred'].includes(d.statementType));
    assert.ok(['high', 'medium', 'low', 'insufficient'].includes(d.confidence.level));
    assert.ok(Array.isArray(d.confidence.limits) && d.confidence.limits.length > 0, d.code + ' must state its limits');
    assert.ok(d.reason.startsWith('Observed:') || d.reason.startsWith('Inferred'), d.code + ' must label the statement');
  }
});
ok('priority score is exactly the weighted components it reports', () => {
  for (const d of setA.decisions) {
    const c = d.priority.components;
    for (const [k, v] of Object.entries(c)) assert.ok(Number.isFinite(v) && v >= 0 && v <= 100, k + ' out of range');
    const expected = Math.round(
      c.impact * PRIORITY_WEIGHTS.impact +
        c.urgency * PRIORITY_WEIGHTS.urgency +
        c.confidence * PRIORITY_WEIGHTS.confidence +
        c.safety * PRIORITY_WEIGHTS.safety +
        c.effort * PRIORITY_WEIGHTS.effort
    );
    assert.equal(d.priority.score, Math.min(100, Math.max(0, expected)), d.code + ' score must follow the published weights');
  }
});
ok('ranking is by score, then confidence, and is stable', () => {
  for (let i = 1; i < setA.decisions.length; i++) {
    const a = setA.decisions[i - 1];
    const b = setA.decisions[i];
    assert.ok(a.priority.score >= b.priority.score, 'scores must be non-increasing');
    if (a.priority.score === b.priority.score) assert.ok(a.confidence.score >= b.confidence.score);
  }
  assert.deepEqual(setA.decisions.map((d) => d.rank), [1, 2, 3, 4, 5, 6, 7]);
});
ok('a task that is overdue elsewhere does not make an unrelated recommendation urgent', () => {
  const undated = setA.decisions.find((d) => d.code === 'date_undated');
  assert.equal(undated.urgency.score, 30, 'the only undated task has no deadline, so nothing is time-pressured');
  const blocked = setA.decisions.find((d) => d.code === 'unblock_stalled');
  assert.equal(blocked.urgency.score, 100, 'the blocked task is also past its due date');
});
ok('blocked work ranks above undated work', () => {
  const rank = (code) => setA.decisions.find((d) => d.code === code).rank;
  assert.ok(rank('unblock_stalled') < rank('date_undated'));
});
ok('conflicting recommendations are detected with a reason and the shared tasks', () => {
  const pairs = setA.conflicts.map((c) => [c.a, c.b].sort().join('+')).sort();
  assert.deepEqual(
    pairs,
    ['triage_critical+unblock_stalled', 'close_out_stale+triage_critical', 'protect_near_deadlines+workload_concentration'].sort()
  );
  for (const c of setA.conflicts) {
    assert.ok(c.reason.length > 20, 'a conflict must say why');
    assert.ok(c.sharedTaskIds.length >= 1);
  }
});
ok('non-conflicting overlap is reported separately from conflict', () => {
  assert.ok(setA.overlaps.length >= 1);
  assert.ok(setA.overlaps.every((o) => !setA.conflicts.some((c) => c.a === o.a && c.b === o.b)));
});
ok('risk names side effects and links the conflicts that touch the decision', () => {
  for (const d of setA.decisions) {
    assert.ok(d.risk.sideEffects.length >= 1, d.code + ' must name a side effect');
    assert.ok(Number.isFinite(d.risk.score));
    assert.equal(d.risk.note.includes('executes nothing'), true);
  }
  const triage = setA.decisions.find((d) => d.code === 'triage_critical');
  assert.ok(triage.risk.conflicts.some((c) => c.withCode === 'unblock_stalled'));
  assert.equal(triage.risk.score > 40, true, 'a decision with a conflict must carry a higher risk score');
});
ok('comparison states expected, best, worst and the trade-offs', () => {
  for (const d of setA.decisions) {
    for (const k of ['expected', 'best', 'worst', 'basis']) assert.ok(typeof d.comparison[k] === 'string' && d.comparison[k].length > 10, d.code + ' ' + k);
    assert.ok(Array.isArray(d.comparison.tradeoffs) && d.comparison.tradeoffs.length >= 1);
  }
  const guard = setA.decisions.find((d) => d.code === 'rebalance_deadlines');
  assert.ok(guard.comparison.basis.includes('0.5 tasks per week'), 'comparison must quote the observed pace it uses');
});
ok('the engine states that it executes nothing', () => {
  assert.equal(setA.approval.executesNothing, true);
  assert.deepEqual(setA.approval.actions, [...DECISION_ACTIONS]);
  assert.equal(setA.statement.includes('executes nothing'), true);
});
ok('input rows are not mutated', () => {
  const frozen = fixtureA.map((t) => Object.freeze({ ...t }));
  Object.freeze(frozen);
  buildDecisionSet(frozen, NOW);
  assert.equal(frozen[0].status, 'blocked');
  assert.equal(frozen.length, 10);
});
ok('the same input and clock produce the same decision set', () => {
  assert.equal(JSON.stringify(buildDecisionSet(fixtureA, NOW)), JSON.stringify(setA));
});

ok('each recommendation names the one task to open first', () => {
  const focus = (code) => setA.decisions.find((d) => d.code === code).focusTaskId;
  assert.equal(focus('unblock_stalled'), 't1', 'the blocked task is also the most overdue');
  assert.equal(focus('protect_near_deadlines'), 't8', 'the nearest deadline comes first');
  assert.equal(focus('rebalance_deadlines'), 't1');
  assert.equal(focus('date_undated'), 't4');
  assert.equal(focus('workload_concentration'), 't1');
});
ok('the focus picker is deterministic and safe on odd input', () => {
  assert.equal(pickFocusTask([], ind.rows, NOW), null);
  assert.equal(pickFocusTask(['not-a-real-task'], ind.rows, NOW), null);
  assert.equal(pickFocusTask(null, ind.rows, NOW), null);
  assert.equal(pickFocusTask(['t4', 't1'], ind.rows, NOW), 't1', 'order of the input must not decide it');
  const twice = [pickFocusTask(['t1', 't10'], ind.rows, NOW), pickFocusTask(['t10', 't1'], ind.rows, NOW)];
  assert.deepEqual(twice, ['t1', 't1']);
});
ok('a completed task is never offered as the thing to open', () => {
  assert.equal(pickFocusTask(['t5', 't1'], ind.rows, NOW), 't1');
});

// --- fixture B: projection-dependent recommendation -------------------------
console.log('v5.80 decision engine — inferred recommendations');
const fixtureB = [
  { id: 'b1', title: 'One', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(20) },
  { id: 'b2', title: 'Two', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(25) },
  { id: 'b3', title: 'Three', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(30) },
  { id: 'b4', title: 'Four', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(35) },
  { id: 'b5', title: 'Five', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(40) },
  { id: 'b6', title: 'Six', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(45) },
  { id: 'b7', title: 'Seven', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(50) },
  { id: 'b8', title: 'Eight', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(55) },
  { id: 'b9', title: 'Nine', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(60) },
  { id: 'b10', title: 'Ten', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(65) },
  { id: 'b11', title: 'Eleven', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(70) },
  { id: 'b12', title: 'Twelve', organizationName: 'Solo', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(2), dueAt: ahead(75) },
  { id: 'b13', title: 'Done one', organizationName: 'Solo', status: 'done', priority: 'medium', createdAt: ago(40), updatedAt: ago(20), dueAt: null, completedAt: ago(20) },
  { id: 'b14', title: 'Done two', organizationName: 'Solo', status: 'done', priority: 'medium', createdAt: ago(40), updatedAt: ago(25), dueAt: null, completedAt: ago(25) },
];
const setB = buildDecisionSet(fixtureB, NOW);
ok('a projection is produced and labelled as inferred, never as observed', () => {
  const guard = setB.decisions.find((d) => d.code === 'capacity_guard');
  assert.ok(guard, 'twelve backlog tasks at 0.5 tasks/week must raise the intake recommendation');
  assert.equal(guard.statementType, 'inferred');
  assert.ok(guard.reason.startsWith('Inferred'));
  assert.ok(guard.confidence.limits.some((l) => l.includes('historical completion pace')));
  assert.equal(setB.counts.inferred, 1);
});
ok('the projection quotes its own arithmetic', () => {
  const guard = setB.decisions.find((d) => d.code === 'capacity_guard');
  assert.ok(guard.reason.includes('0.5 tasks per week'), guard.reason);
  assert.ok(guard.reason.includes('24 weeks'), guard.reason);
});
ok('an inferred recommendation never outranks the same-count observed work on confidence', () => {
  const guard = setB.decisions.find((d) => d.code === 'capacity_guard');
  assert.ok(guard.confidence.score <= 55, 'inferred confidence must stay below observed confidence for this data');
});

// --- empty and invalid input ------------------------------------------------
console.log('v5.80 decision engine — empty and invalid input');
const finiteNumbers = (obj, path = '') => {
  if (typeof obj === 'number') assert.ok(Number.isFinite(obj), 'non-finite number at ' + path);
  else if (Array.isArray(obj)) obj.forEach((v, i) => finiteNumbers(v, path + '[' + i + ']'));
  else if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) finiteNumbers(v, path + '.' + k);
};
ok('an empty task list yields no recommendations and says why', () => {
  const empty = buildDecisionSet([], NOW);
  assert.equal(empty.decisions.length, 0);
  assert.equal(empty.conflicts.length, 0);
  assert.ok(empty.dataQuality.gaps.some((g) => g.includes('No task rows')));
  assert.ok(empty.dataQuality.gaps.some((g) => g.includes('trailing 28 days')));
  finiteNumbers(empty);
});
ok('a missing or non-array task list is handled without throwing', () => {
  for (const bad of [null, undefined, 'nope', 42, {}]) {
    const set = buildDecisionSet(bad, NOW);
    assert.equal(set.decisions.length, 0);
    finiteNumbers(set);
  }
});
ok('unreadable rows are counted and ignored, not guessed at', () => {
  const messy = [
    ...fixtureA,
    null,
    'task',
    42,
    [],
    { title: 'no id' },
    { id: '', status: 'todo' },
    { id: 'x1', status: 'weird', priority: 'urgent', dueAt: 'tomorrow', createdAt: 'yesterday' },
    { id: 'x2', status: 'todo', dueAt: -5, createdAt: -100, updatedAt: NaN },
  ];
  const set = buildDecisionSet(messy, NOW);
  assert.equal(set.dataQuality.received, 18);
  assert.equal(set.dataQuality.ignored, 6, 'null, string, number, array, missing id, empty id');
  assert.equal(set.dataQuality.unknownStatus, 1);
  assert.equal(set.dataQuality.missingTimestamps, 2);
  assert.ok(set.dataQuality.gaps.some((g) => g.includes('unreadable')));
  finiteNumbers(set);
});
ok('a single task with no timestamps still produces a safe, honest result', () => {
  const set = buildDecisionSet([{ id: 'z1', status: 'todo', priority: 'critical' }], NOW);
  assert.equal(set.dataQuality.missingTimestamps, 1);
  assert.ok(set.decisions.length >= 1);
  const triage = set.decisions.find((d) => d.code === 'triage_critical');
  assert.ok(triage.confidence.score < 75, 'one row is a thin basis and confidence must show it');
  finiteNumbers(set);
});
ok('invalid clock values fall back to a real clock instead of producing NaN', () => {
  for (const bad of [NaN, undefined, null, 'now']) {
    const set = buildDecisionSet(fixtureA, bad);
    assert.ok(Number.isFinite(set.generatedAt));
    finiteNumbers(set);
  }
});

// --- audit record -----------------------------------------------------------
console.log('v5.80 decision engine — audit record');
const decision = setA.decisions[0];
ok('an approved decision records what was decided, why, when and by whom', () => {
  const rec = createDecisionRecord(decision, 'approve', NOW, 'auditor@example.com');
  assert.equal(rec.decisionCode, decision.code);
  assert.equal(rec.state, 'approved');
  assert.equal(rec.reason, decision.reason);
  assert.equal(rec.confidence, decision.confidence.level);
  assert.equal(rec.score, decision.priority.score);
  assert.equal(rec.recordedAt, NOW);
  assert.equal(rec.actor, 'auditor@example.com');
  assert.equal(rec.outcome, 'pending_manual_action');
  assert.equal(rec.executed, false);
  assert.ok(rec.taskIds.length >= 1);
});
ok('rejection and deferral are distinct states, not one "not approved" bucket', () => {
  assert.equal(createDecisionRecord(decision, 'reject', NOW).state, 'rejected');
  assert.equal(createDecisionRecord(decision, 'defer', NOW).state, 'deferred');
  assert.deepEqual(Object.values(ACTION_STATES).sort(), ['approved', 'deferred', 'rejected']);
});
ok('an unknown action or a missing decision throws instead of recording something vague', () => {
  assert.throws(() => createDecisionRecord(decision, 'execute', NOW), /unknown_decision_action/);
  assert.throws(() => createDecisionRecord(null, 'approve', NOW), /unknown_decision/);
});

console.log('\nv5.80 decision engine tests passed (' + checks + ' groups)');
