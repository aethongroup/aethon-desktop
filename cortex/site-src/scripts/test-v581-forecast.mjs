// v5.81 predictive risk — calculation tests against known data.
//
// The fixture below is built so the arithmetic can be done by hand:
//   eight weekly buckets of completions [2,3,1,2,2,3,2,1] give a mean of exactly
//   2.0 per week and a sample standard deviation of sqrt(4/7) = 0.755929.
//   Three dated tasks then sit behind 1, 2 and 3 items of work in the queue, and
//   the expected probabilities are stated next to each assertion.
import assert from 'node:assert/strict';
import {
  buildRiskForecast,
  normalCdf,
  paceStats,
  weeklyCompletions,
  forecastTask,
  detectPatterns,
  RISK_THRESHOLDS,
} from '../public/risk-forecast.js';
import { normaliseTasks } from '../public/decision-engine.js';

const DAY = 86400000;
const WEEK = 7 * DAY;
const NOW = Date.UTC(2026, 11, 16, 9, 0, 0);
const ago = (d) => NOW - d * DAY;
const ahead = (d) => NOW + d * DAY;

let checks = 0;
const ok = (label, fn) => {
  fn();
  checks++;
  console.log('  ok  ' + label);
};

// Eight buckets, newest first. A completion placed 7k+1 days ago lands in bucket k.
const completionBuckets = [2, 3, 1, 2, 2, 3, 2, 1];
const completions = [];
completionBuckets.forEach((count, k) => {
  for (let i = 0; i < count; i++) {
    completions.push({
      id: 'c' + k + '-' + i,
      title: 'Closed ' + k + '-' + i,
      organizationName: 'History',
      status: 'done',
      priority: 'medium',
      createdAt: ago(7 * k + 20),
      updatedAt: ago(7 * k + 1),
      dueAt: null,
      completedAt: ago(7 * k + 1),
    });
  }
});

const active = [
  // 1 item ahead of it, 3 days available.
  { id: 'a1', title: 'Restore the backup job', organizationName: 'Alpha', status: 'in_progress', priority: 'critical', createdAt: ago(10), updatedAt: ago(2), dueAt: ahead(3), completedAt: null },
  // 2 items ahead, 10 days available.
  { id: 'a2', title: 'Sign off the policy', organizationName: 'Alpha', status: 'todo', priority: 'medium', createdAt: ago(12), updatedAt: ago(4), dueAt: ahead(10), completedAt: null },
  // 3 items ahead, 20 days available.
  { id: 'a3', title: 'Collect evidence', organizationName: 'Beta', status: 'todo', priority: 'medium', createdAt: ago(40), updatedAt: ago(4), dueAt: ahead(20), completedAt: null },
];
const fixture = [...active, ...completions];

console.log('v5.81 predictive risk — the model itself');
ok('the normal CDF matches known values', () => {
  assert.ok(Math.abs(normalCdf(0) - 0.5) < 1e-6);
  assert.ok(Math.abs(normalCdf(1.96) - 0.975002) < 1e-4, 'Phi(1.96) must be 0.9750');
  assert.ok(Math.abs(normalCdf(-1) - 0.158655) < 1e-4, 'Phi(-1) must be 0.1587');
  assert.ok(Math.abs(normalCdf(2.5) - 0.99379) < 1e-4);
  assert.ok(Math.abs(normalCdf(-3) - 0.00135) < 1e-4);
  assert.ok(Math.abs(normalCdf(0) + normalCdf(0) - 1) < 1e-6, 'symmetric about zero');
  assert.ok(Math.abs(normalCdf(0.9) + normalCdf(-0.9) - 1) < 1e-6, 'Phi(z) + Phi(-z) = 1');
});
ok('weekly buckets count completions in the seven days ending now', () => {
  const { rows } = normaliseTasks(fixture, NOW);
  assert.deepEqual(weeklyCompletions(rows, NOW), [2, 3, 1, 2, 2, 3, 2, 1]);
});
ok('the pace carries a measured spread, not just an average', () => {
  const { rows } = normaliseTasks(fixture, NOW);
  const pace = paceStats(rows, NOW);
  assert.equal(pace.total, 16);
  assert.equal(pace.meanPerWeek, 2);
  assert.equal(pace.sdPerWeek, 0.756, 'sqrt(4/7) = 0.755929');
  assert.equal(pace.sufficient, true);
  assert.equal(pace.slowing, false);
});

console.log('v5.81 predictive risk — delay probability');
const { rows } = normaliseTasks(fixture, NOW);
const pace = paceStats(rows, NOW);
ok('a task needing more than the observed pace is likely late, by a stated margin', () => {
  const f = forecastTask(rows.find((r) => r.id === 'a1'), rows, NOW, pace);
  assert.equal(f.workAhead, 1);
  assert.equal(f.weeksAvailable, 0.43, 'three days is 0.43 weeks');
  assert.equal(f.requiredPerWeek, 2.33);
  assert.equal(f.z, -0.441, '(2 - 2.333) / 0.755929');
  assert.equal(f.pLate, 0.67, 'Phi(0.441) = 0.670');
  assert.equal(f.band, 'high', 'more likely late than not');
  assert.ok(f.drivers.some((d) => d.includes('standard deviations')));
});
ok('a task with room in the queue is less likely late', () => {
  const f = forecastTask(rows.find((r) => r.id === 'a2'), rows, NOW, pace);
  assert.equal(f.workAhead, 2);
  assert.equal(f.requiredPerWeek, 1.4);
  assert.equal(f.z, 0.794);
  assert.equal(f.pLate, 0.214, '1 - Phi(0.794) = 0.214');
  assert.equal(f.band, 'medium');
});
ok('a distant deadline behind three items is unlikely but not impossible', () => {
  const f = forecastTask(rows.find((r) => r.id === 'a3'), rows, NOW, pace);
  assert.equal(f.workAhead, 3);
  assert.equal(f.pLate, 0.104);
  assert.equal(f.band, 'low');
});
ok('an overdue task is late, not a forecast', () => {
  const late = { ...rows.find((r) => r.id === 'a1'), dueAt: ago(2) };
  const f = forecastTask(late, rows, NOW, pace);
  assert.equal(f.pLate, 1);
  assert.equal(f.band, 'late');
  assert.ok(f.drivers[0].includes('already past its due date'));
});
ok('an undated task gets no probability at all', () => {
  const f = forecastTask({ ...rows.find((r) => r.id === 'a2'), dueAt: null }, rows, NOW, pace);
  assert.equal(f.pLate, null);
  assert.equal(f.band, 'undated');
});
ok('a blocked task keeps its number and names the assumption it breaks', () => {
  const blocked = { ...rows.find((r) => r.id === 'a1'), status: 'blocked' };
  const f = forecastTask(blocked, rows, NOW, pace);
  assert.equal(f.pLate, 0.67);
  assert.ok(f.drivers.some((d) => d.includes('blocked')));
});

console.log('v5.81 predictive risk — portfolio forecast');
const report = buildRiskForecast(fixture, NOW);
ok('expected late tasks per horizon are the sum of the probabilities in that window', () => {
  const h = (d) => report.horizons.find((x) => x.horizonDays === d);
  assert.equal(h(7).dueInWindow, 1);
  assert.equal(h(7).expectedLate, 0.67, 'only a1 falls inside seven days');
  assert.equal(h(14).expectedLate, 0.88, '0.670 + 0.214');
  assert.equal(h(30).expectedLate, 0.99, '0.670 + 0.214 + 0.104');
});
ok('best and worst case come from the measured spread, not from invention', () => {
  const h = report.horizons.find((x) => x.horizonDays === 7);
  assert.equal(h.bestCase, 0.29, 'pace one standard deviation above the mean');
  assert.equal(h.worstCase, 0.93, 'pace one standard deviation below the mean');
  assert.ok(h.bestCase < h.expectedLate && h.expectedLate < h.worstCase);
});
ok('the report states its confidence, its limits and that it executes nothing', () => {
  assert.equal(report.confidence, 'high', 'eight weeks and sixteen completions');
  assert.ok(report.statement.includes('executes nothing'));
  assert.ok(report.dataQuality.limits.some((l) => l.includes('No stored history')));
  assert.ok(report.dataQuality.limits.some((l) => l.includes('Undated work')));
  assert.equal(report.thresholds.paceWeeks, RISK_THRESHOLDS.paceWeeks);
});
ok('the highest risk task is listed first', () => {
  assert.deepEqual(report.tasks.map((t) => t.id), ['a1', 'a2', 'a3']);
  assert.equal(report.tasks[0].title, 'Restore the backup job');
  assert.equal(report.counts.atRisk, 1);
});

ok('what has already happened is reported apart from what is forecast', () => {
  const withLate = [
    ...fixture,
    { id: 'late1', title: 'Already late', organizationName: 'Alpha', status: 'todo', priority: 'medium', createdAt: ago(10), updatedAt: ago(2), dueAt: ago(2), completedAt: null },
  ];
  const r = buildRiskForecast(withLate, NOW);
  const h = r.horizons.find((x) => x.horizonDays === 7);
  assert.equal(h.alreadyLate, 1, 'one task is past its date');
  assert.ok(h.expectedToSlip > 0, 'and the future work still carries a probability');
  assert.ok(Math.abs(h.expectedLate - (h.alreadyLate + h.expectedToSlip)) < 0.011, 'the total is the sum of fact and forecast');
  assert.ok(h.slipBest < h.slipWorst, 'the slip band is a band, not a single number');
  assert.ok(h.slipBest <= h.expectedToSlip && h.expectedToSlip <= h.slipWorst);
});

console.log('v5.81 predictive risk — patterns and warnings');
const mk = (over) => ({
  id: 'x' + Math.random().toString(36).slice(2, 8),
  title: 'Task',
  organizationName: 'Alpha',
  status: 'todo',
  priority: 'medium',
  createdAt: ago(2),
  updatedAt: ago(1),
  dueAt: ahead(30),
  completedAt: null,
  ...over,
});
ok('no pattern fires on a clean portfolio', () => {
  assert.deepEqual(report.patterns.map((p) => p.code), []);
  assert.deepEqual(report.warnings, []);
});
ok('an organization carrying far more at-risk work is named', () => {
  const rowsIn = [
    ...completions,
    mk({ id: 'o1', organizationName: 'Alpha', dueAt: ago(1) }),
    mk({ id: 'o2', organizationName: 'Alpha', status: 'blocked' }),
    mk({ id: 'o3', organizationName: 'Alpha', dueAt: ago(3) }),
    mk({ id: 'o4', organizationName: 'Beta', dueAt: ahead(30) }),
    mk({ id: 'o5', organizationName: 'Beta', dueAt: ahead(31) }),
    mk({ id: 'o6', organizationName: 'Beta', dueAt: ahead(32) }),
    mk({ id: 'o7', organizationName: 'Beta', dueAt: ahead(33) }),
    mk({ id: 'o8', organizationName: 'Beta', dueAt: ahead(34) }),
  ];
  const p = detectPatterns(normaliseTasks(rowsIn, NOW).rows, NOW, pace);
  const hit = p.find((x) => x.code === 'org_risk_concentration');
  assert.ok(hit, 'Alpha is at 100% at risk against a 38% portfolio rate');
  assert.ok(hit.label.includes('Alpha'));
  assert.ok(hit.evidence.includes('3 of 3'));
});
ok('deadlines stacked into three days are reported with their window', () => {
  const rowsIn = [mk({ id: 'p1', dueAt: ahead(4) }), mk({ id: 'p2', dueAt: ahead(5) }), mk({ id: 'p3', dueAt: ahead(6) }), mk({ id: 'p4', dueAt: ahead(40) })];
  const p = detectPatterns(normaliseTasks(rowsIn, NOW).rows, NOW, pace);
  const hit = p.find((x) => x.code === 'deadline_pileup');
  assert.ok(hit);
  assert.equal(hit.affected, 3);
});
ok('an aging backlog is reported with its oldest item', () => {
  const rowsIn = [mk({ id: 'g1', createdAt: ago(40) }), mk({ id: 'g2', createdAt: ago(35) }), mk({ id: 'g3', createdAt: ago(30) })];
  const p = detectPatterns(normaliseTasks(rowsIn, NOW).rows, NOW, pace);
  const hit = p.find((x) => x.code === 'aging_backlog');
  assert.ok(hit);
  assert.ok(hit.evidence.includes('40 days'));
});
ok('a throughput slowdown compares the last two weeks with the eight-week average', () => {
  const slow = [];
  [0, 0, 0, 0, 3, 3, 3, 3].forEach((count, k) => {
    for (let i = 0; i < count; i++) slow.push(mk({ id: 's' + k + '-' + i, status: 'done', completedAt: ago(7 * k + 1), createdAt: ago(7 * k + 20) }));
  });
  const slowPace = paceStats(normaliseTasks(slow, NOW).rows, NOW);
  assert.equal(slowPace.slowing, true);
  const p = detectPatterns(normaliseTasks(slow, NOW).rows, NOW, slowPace);
  const hit = p.find((x) => x.code === 'throughput_slowdown');
  assert.ok(hit);
  assert.ok(hit.evidence.includes('0 completions in the last two weeks'));
});
ok('undated work beyond the threshold is reported as unforecastable', () => {
  const rowsIn = [mk({ id: 'u1', dueAt: null }), mk({ id: 'u2', dueAt: null }), mk({ id: 'u3' }), mk({ id: 'u4' })];
  const p = detectPatterns(normaliseTasks(rowsIn, NOW).rows, NOW, pace);
  const hit = p.find((x) => x.code === 'undated_drift');
  assert.ok(hit);
  assert.equal(hit.affected, 2);
});
ok('high-priority work missing its dates more often than the portfolio is named', () => {
  const rowsIn = [
    mk({ id: 'q1', priority: 'critical', dueAt: ago(1) }),
    mk({ id: 'q2', priority: 'high', status: 'blocked' }),
    mk({ id: 'q3', priority: 'medium', dueAt: ahead(30) }),
    mk({ id: 'q4', priority: 'medium', dueAt: ahead(30) }),
  ];
  const p = detectPatterns(normaliseTasks(rowsIn, NOW).rows, NOW, pace);
  assert.ok(p.some((x) => x.code === 'priority_neglect'));
});
ok('a week with nothing completed while work is open raises a critical warning', () => {
  const stale = completions.filter((c) => NOW - c.completedAt > 2 * WEEK);
  const rowsIn = [mk({ id: 'w1' }), mk({ id: 'w2' }), mk({ id: 'w3' }), ...stale];
  const fresh = buildRiskForecast(rowsIn, NOW);
  const hit = fresh.warnings.find((w) => w.code === 'no_recent_completions');
  assert.ok(hit);
  assert.equal(hit.severity, 'critical');
  assert.ok(hit.trigger.includes('zero completions'));
});

console.log('v5.81 predictive risk — thin and invalid data');
ok('with no completions there is no probability, and the report says why', () => {
  const empty = buildRiskForecast(active, NOW);
  assert.equal(empty.confidence, 'insufficient');
  assert.equal(empty.pace.sufficient, false);
  assert.ok(empty.pace.reason.includes('no completed tasks'));
  for (const t of empty.tasks) {
    assert.equal(t.pLate, null);
    assert.equal(t.band, 'unknown');
  }
  for (const h of empty.horizons) assert.equal(h.expectedLate, null);
  assert.ok(empty.dataQuality.gaps.some((g) => g.includes('No delay probability')));
});
ok('a flat pace cannot be turned into a probability', () => {
  const flat = [];
  [2, 2, 2, 2, 2, 2, 2, 2].forEach((count, k) => {
    for (let i = 0; i < count; i++) flat.push(mk({ id: 'f' + k + '-' + i, status: 'done', completedAt: ago(7 * k + 1), createdAt: ago(7 * k + 20) }));
  });
  const rowsIn = [...flat, ...active];
  const r = buildRiskForecast(rowsIn, NOW);
  assert.equal(r.pace.sdPerWeek, 0);
  assert.equal(r.tasks[0].pLate, null, 'no spread means no probability');
  assert.ok(r.tasks[0].drivers[0].includes('no observed variation'));
});
ok('an empty task list is handled without throwing', () => {
  const r = buildRiskForecast([], NOW);
  assert.equal(r.counts.tasks, 0);
  assert.equal(r.tasks.length, 0);
  assert.ok(r.dataQuality.gaps.some((g) => g.includes('No task rows')));
  assert.equal(r.confidence, 'insufficient');
});
ok('unreadable rows are counted and dropped', () => {
  const messy = [...fixture, null, 'x', 7, [], { title: 'no id' }, { id: 'bad', status: 'nope', dueAt: 'soon', completedAt: 'later' }];
  const r = buildRiskForecast(messy, NOW);
  assert.equal(r.dataQuality.ignored, 5);
  assert.equal(r.dataQuality.unknownStatus, 1);
  assert.ok(r.dataQuality.gaps.some((g) => g.includes('unreadable')));
});
ok('every number in the report is finite', () => {
  const walk = (v, path = '') => {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), 'non-finite at ' + path);
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, path + '[' + i + ']'));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path + '.' + k);
  };
  walk(report);
  walk(buildRiskForecast(active, NOW));
});
ok('the same input and clock produce the same forecast', () => {
  assert.equal(JSON.stringify(buildRiskForecast(fixture, NOW)), JSON.stringify(report));
});
ok('the input rows are not mutated', () => {
  const frozen = fixture.map((t) => Object.freeze({ ...t }));
  Object.freeze(frozen);
  buildRiskForecast(frozen, NOW);
  assert.equal(frozen.length, fixture.length);
});
ok('an invalid clock falls back instead of producing NaN', () => {
  for (const bad of [NaN, undefined, 'now']) {
    const r = buildRiskForecast(fixture, bad);
    assert.ok(Number.isFinite(r.generatedAt));
  }
});

console.log('\nv5.81 predictive risk tests passed (' + checks + ' groups)');
