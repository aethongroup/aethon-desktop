// v5.82 strategic planning — calculation tests against known data.
//
// The fixture is built so the arithmetic can be checked by hand:
//   a plan written 14 days ago, 28 days long, 4 phases, target 8 tasks.
//   Phase targets are cumulative 2 / 4 / 6 / 8 at +7 / +14 / +21 / +28 days.
//   At "now" (day 14) phase 2 is current, so the expected line is 2 + (4-2)*1 = 4.
//   Two completions since the plan started give a deviation of -2 against a
//   tolerance of max(1, 4*0.15) = 1, which is behind.
import assert from 'node:assert/strict';
import { buildPlan, evaluatePlan, correctiveActions, planReport, PLAN_LIMITS } from '../public/plan-engine.js';

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 16, 9, 0, 0);
const ago = (d) => NOW - d * DAY;
const ahead = (d) => NOW + d * DAY;

let checks = 0;
const ok = (label, fn) => {
  fn();
  checks++;
  console.log('  ok  ' + label);
};

const done = (id, completedAt) => ({
  id,
  title: 'Closed ' + id,
  organizationName: 'Alpha',
  status: 'done',
  priority: 'medium',
  createdAt: completedAt - 10 * DAY,
  updatedAt: completedAt,
  dueAt: null,
  completedAt,
});

// Eight completions in the four weeks before the plan was written: 2 per week.
const history = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => done('h' + i, ago(14 + 3 + i * 3)));
// Two completions after the plan started.
const sinceStart = [done('p1', ago(9)), done('p2', ago(4))];
const active = [
  { id: 'a1', title: 'Open work', organizationName: 'Alpha', status: 'todo', priority: 'medium', createdAt: ago(6), updatedAt: ago(2), dueAt: ahead(10), completedAt: null },
  { id: 'a2', title: 'Blocked work', organizationName: 'Alpha', status: 'blocked', priority: 'high', createdAt: ago(8), updatedAt: ago(3), dueAt: null, completedAt: null },
];
const tasks = [...history, ...sinceStart, ...active];

const plan = buildPlan(
  { planId: 'plan-test', title: 'Clear the remediation backlog', objective: 'Close eight tasks in four weeks', horizonDays: 28, phases: 4, targetTasks: 8 },
  tasks,
  ago(14)
);

console.log('v5.82 strategic planning — building a plan');
ok('a plan records the state of the work when it was written', () => {
  assert.equal(plan.createdAt, ago(14));
  assert.equal(plan.horizonDays, 28);
  assert.equal(plan.endsAt, ahead(14));
  assert.equal(plan.targetTasks, 8);
  assert.equal(plan.baseline.active, 2);
  assert.equal(plan.baseline.blocked, 1);
  assert.equal(plan.baseline.pacePerWeek, 2, 'eight completions in the preceding four weeks');
  assert.equal(plan.baseline.undated, 1);
  assert.ok(plan.limits.some((l) => l.includes('cannot judge whether they were the right tasks')));
});
ok('phases split the horizon evenly with cumulative targets', () => {
  assert.deepEqual(plan.phases.map((p) => p.targetCumulative), [2, 4, 6, 8]);
  assert.deepEqual(plan.phases.map((p) => p.targetThisPhase), [2, 2, 2, 2]);
  assert.deepEqual(plan.phases.map((p) => p.dueAt), [ago(7), NOW, ahead(7), ahead(14)]);
});
ok('an objective without a title is refused rather than saved blank', () => {
  assert.throws(() => buildPlan({ title: '  ', horizonDays: 28 }, tasks, NOW), /plan_title_required/);
  assert.throws(() => buildPlan(null, tasks, NOW), /plan_title_required/);
});
ok('nonsense horizons and phase counts are clamped, not trusted', () => {
  const wild = buildPlan({ title: 'A plan', horizonDays: 5000, phases: 99, targetTasks: 9999 }, tasks, NOW);
  assert.equal(wild.horizonDays, PLAN_LIMITS.maxHorizonDays);
  assert.equal(wild.phases.length, PLAN_LIMITS.maxPhases);
  assert.equal(wild.targetTasks, PLAN_LIMITS.maxTargetTasks);
  const tiny = buildPlan({ title: 'A plan', horizonDays: 1, phases: 0, targetTasks: 0 }, tasks, NOW);
  assert.equal(tiny.horizonDays, PLAN_LIMITS.minHorizonDays);
  assert.equal(tiny.phases.length, PLAN_LIMITS.minPhases);
  assert.ok(tiny.targetTasks >= PLAN_LIMITS.minTargetTasks);
});

console.log('v5.82 strategic planning — progress and deviation');
const evaluation = evaluatePlan(plan, tasks, NOW);
ok('progress counts only completions after the plan started', () => {
  assert.equal(evaluation.actual, 2, 'the eight earlier completions are history, not progress');
  assert.equal(evaluation.targetTasks, 8);
  assert.equal(evaluation.remaining, 6);
});
ok('the expected line is the plan interpolated to now', () => {
  assert.equal(evaluation.expected, 4, 'phase 2 target at its due date');
  assert.equal(evaluation.currentPhase.name, 'Phase 2');
  assert.equal(evaluation.tolerance, 1, 'max(1, 4 * 0.15)');
});
ok('a shortfall beyond tolerance is behind, and the size is stated', () => {
  assert.equal(evaluation.deviation, -2);
  assert.equal(evaluation.status, 'behind');
  assert.equal(evaluation.onTime, false, 'six tasks at 2 per week is three weeks against two weeks left');
  assert.equal(evaluation.weeksRemaining, 3);
  assert.equal(evaluation.projectedFinish, ahead(21));
  assert.equal(evaluation.daysLeft, 14);
});
ok('phase states distinguish met, current, missed and upcoming', () => {
  assert.equal(evaluation.phases[0].state, 'met');
  assert.equal(evaluation.phases[0].achieved, 2);
  assert.equal(evaluation.phases[1].state, 'current');
  assert.equal(evaluation.phases[2].state, 'upcoming');
  assert.equal(evaluation.phases[1].progress, 0.5);
});
ok('a deviation inside tolerance is on track, not a false alarm', () => {
  const near = evaluatePlan(plan, [...history, done('p3', ago(2)), ...sinceStart, ...active], NOW);
  assert.equal(near.actual, 3);
  assert.equal(near.deviation, -1);
  assert.equal(near.status, 'on_track', 'exactly the tolerance is still on track');
});
ok('reaching the target closes the plan, and beating the schedule is ahead', () => {
  const aheadRows = [...history, ...[0, 1, 2, 3, 4, 5].map((i) => done('q' + i, ago(10 - i))), ...active];
  const aheadEval = evaluatePlan(plan, aheadRows, NOW);
  assert.equal(aheadEval.actual, 6);
  assert.equal(aheadEval.status, 'ahead');
  const completeRows = [...history, ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => done('r' + i, ago(12 - i))), ...active];
  const completeEval = evaluatePlan(plan, completeRows, NOW);
  assert.equal(completeEval.actual, 8);
  assert.equal(completeEval.status, 'complete');
  assert.equal(completeEval.remaining, 0);
});
ok('a phase that passed its date short of its target is missed, and says by how much', () => {
  const later = evaluatePlan(plan, tasks, ahead(9));
  assert.equal(later.phases[2].state, 'missed');
  assert.equal(later.phases[2].achieved, 2);
  assert.equal(later.phases[2].targetCumulative, 6);
});

console.log('v5.82 strategic planning — corrective actions');
ok('being behind produces an action that names the arithmetic', () => {
  const actions = correctiveActions(evaluation);
  const behind = actions.find((a) => a.code === 'behind_schedule');
  assert.ok(behind);
  assert.equal(behind.severity, 'high');
  assert.ok(behind.detail.includes('2 tasks completed against 4 expected'), behind.detail);
  assert.ok(behind.detail.includes('cut its target by 2'));
  assert.deepEqual(behind.basedOn, ['actual 2', 'expected 4', 'tolerance 1']);
});
ok('a projection that lands inside the end date counts as on time', () => {
  // Two tasks, one already closed a day in, measured three days into a two-week
  // plan: one task left at the observed pace of one per week lands well inside
  // the end date, and a few milliseconds of clock must not flip that.
  const tight = buildPlan({ planId: 'plan-tight', title: 'Tight but fair', horizonDays: 14, phases: 2, targetTasks: 2 }, tasks, NOW);
  assert.equal(tight.baseline.pacePerWeek, 1.5, 'six completions in the trailing 28 days');
  const rows = [...tasks, done('t1', NOW + DAY)];
  const e = evaluatePlan(tight, rows, NOW + 3 * DAY);
  assert.equal(e.actual, 1);
  assert.equal(e.weeksRemaining, 0.67, 'one task left at 1.5 per week');
  assert.equal(e.onTime, true, 'under a week of work against eleven days of plan');
});
ok('a projected miss is called out with both dates', () => {
  const actions = correctiveActions(evaluation);
  const miss = actions.find((a) => a.code === 'will_miss_end');
  assert.ok(miss);
  assert.ok(miss.detail.includes('2027-01-06'), 'projected finish');
  assert.ok(miss.detail.includes('2026-12-30'), 'plan end');
});
ok('a plan with no measurable pace says so instead of inventing a date', () => {
  const noPace = buildPlan({ planId: 'p2', title: 'No history plan', horizonDays: 28, phases: 2, targetTasks: 4 }, active, NOW);
  const e = evaluatePlan(noPace, active, NOW);
  assert.equal(e.pacePerWeek, null);
  assert.equal(e.projectedFinish, null);
  assert.equal(e.onTime, null);
  const actions = correctiveActions(e);
  assert.ok(actions.some((a) => a.code === 'no_pace'));
});
ok('a missed phase is folded into the next one, not silently dropped', () => {
  const later = evaluatePlan(plan, tasks, ahead(9));
  const actions = correctiveActions(later);
  const missed = actions.find((a) => a.code === 'missed_phases');
  assert.ok(missed);
  assert.ok(missed.detail.includes('Phase 3: 2 of 6'));
});
ok('a forecast slowdown and a deadline pile-up feed into the plan advice', () => {
  const actions = correctiveActions(evaluation, {
    patterns: [
      { code: 'throughput_slowdown', evidence: '0 completions in the last two weeks against 4 expected' },
      { code: 'deadline_pileup', evidence: '3 of 6 dated active tasks are due in one window' },
    ],
  });
  assert.ok(actions.some((a) => a.code === 'throughput_slowdown'));
  assert.ok(actions.some((a) => a.code === 'deadline_pileup'));
});
ok('an on-track plan raises no schedule alarm, only a projection one', () => {
  const near = evaluatePlan(plan, [...history, done('p3', ago(2)), ...sinceStart, ...active], NOW);
  assert.equal(near.status, 'on_track');
  const actions = correctiveActions(near);
  assert.equal(actions.some((a) => a.code === 'behind_schedule'), false, 'on track must not claim a shortfall');
  // Five tasks left at two per week is 2.5 weeks against 2 weeks of plan, which is
  // still a real projection problem even though the phase schedule is met.
  assert.ok(actions.some((a) => a.code === 'will_miss_end'));
});

console.log('v5.82 strategic planning — reports and edges');
ok('the report carries the evaluation and its actions together', () => {
  const report = planReport(plan, tasks, NOW);
  assert.equal(report.planId, 'plan-test');
  assert.equal(report.status, 'behind');
  assert.ok(Array.isArray(report.actions) && report.actions.length >= 2);
  assert.ok(report.statement.includes('schedule the plan set for itself'));
});
ok('an empty task list still evaluates without throwing', () => {
  const e = evaluatePlan(plan, [], NOW);
  assert.equal(e.actual, 0);
  assert.equal(e.status, 'behind');
  assert.equal(e.activeNow, 0);
});
ok('unreadable rows are ignored rather than counted', () => {
  const messy = [...tasks, null, 'x', 3, [], { title: 'no id' }];
  const e = evaluatePlan(plan, messy, NOW);
  assert.equal(e.actual, 2);
  assert.equal(e.activeNow, 2);
});
ok('the same input produces the same evaluation, and nothing is mutated', () => {
  const frozen = tasks.map((t) => Object.freeze({ ...t }));
  Object.freeze(frozen);
  assert.equal(JSON.stringify(evaluatePlan(plan, frozen, NOW)), JSON.stringify(evaluation));
  assert.equal(frozen.length, tasks.length);
  assert.equal(plan.phases.length, 4);
});
ok('an invalid clock falls back instead of producing NaN', () => {
  for (const bad of [NaN, undefined, 'now']) {
    const e = evaluatePlan(plan, tasks, bad);
    assert.ok(Number.isFinite(e.evaluatedAt));
    assert.ok(Number.isFinite(e.actual));
  }
});

console.log('\nv5.82 strategic planning tests passed (' + checks + ' groups)');
