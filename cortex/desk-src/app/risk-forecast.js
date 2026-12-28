// CORTEX v5.81 — Predictive Risk Intelligence (advisory core).
//
// This module forecasts operational risk from the same task rows the rest of the
// portal reads. It is pure: no DOM, no network, no clock of its own, and no way
// to change anything. It imports the row normaliser and the activity predicates
// from the decision engine so that "active" and "overdue" mean exactly one thing
// across both panels.
//
// What is actually predicted, and on what evidence:
//   - A completion pace with a measured spread, from completed tasks in the
//     trailing eight weeks. The spread is what makes a probability possible; a
//     pace without a spread cannot say how likely a miss is, only whether the
//     average would miss.
//   - A per-task probability of finishing late, from a queue model: the work
//     that must clear before a deadline, against the capacity available before
//     it, with the observed weekly spread as the noise term.
//   - Cross-sectional patterns (concentration, priority neglect, deadline
//     pile-ups, aging backlog, slowdown) that need no history to see.
//   - Early warnings: named thresholds over the two above.
//
// What it cannot know: task complexity, holidays, part-time availability, team
// size, incoming work, and any historical snapshot of the indicators. There is
// no stored time series in this system, so a "trend" here means a trend in
// completion timestamps, not a trend in backlog counts over time. That limit is
// stated in the output and in the panel.

import { normaliseTasks, isActive, isOverdue, isDueWithin, lastMovement } from './decision-engine.js';
import { countOf, verb, plural } from './plural.js';

export const RISK_FORECAST_VERSION = '1.0.0';

const DAY = 86400000;
const WEEK = 7 * DAY;

// Every threshold the forecast uses is named here, so the panel, the docs and
// the tests cannot drift apart.
export const RISK_THRESHOLDS = Object.freeze({
  paceWeeks: 8, // weeks of completion history the pace is measured over
  minWeeksForForecast: 4, // below this, no probability is offered
  minCompletionsForForecast: 3, // below this, the pace is too thin to model
  slowDownRatio: 0.6, // recent two weeks below 60% of the eight-week mean is a slowdown
  overdueShare: 0.25, // share of active work already past due
  blockedShare: 0.2, // share of active work blocked
  undatedShare: 0.3, // share of active work with no deadline
  pileupCount: 3, // tasks inside one three-day window
  pileupWindowDays: 3,
  agingDays: 21, // open longer than this is an aging backlog item
  agingCount: 3,
  concentrationRatio: 2, // an organization this many times the portfolio risk rate
  minOrgActive: 3,
  lateThreshold: 0.5, // a task at or above this probability counts as at risk
  warnExpectedLate: 3, // expected late tasks in a week that raises a warning
  bandLow: 0.2, // below this, unlikely to be late
  bandElevated: 0.5, // at or above this, more likely late than not
  bandHigh: 0.8, // at or above this, expected to be late
});

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const round = (n, p = 2) => Math.round(n * 10 ** p) / 10 ** p;

// Standard normal CDF, Abramowitz and Stegun 7.1.26 (|error| < 1.5e-7).
export function normalCdf(z) {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

// Completions per week, newest bucket first. Bucket 0 is the seven days ending
// now, so no bucket is partial.
export function weeklyCompletions(rows, now, weeks = RISK_THRESHOLDS.paceWeeks) {
  const buckets = new Array(weeks).fill(0);
  for (const r of rows) {
    if (r.status !== 'done' || r.completedAt === null || r.completedAt > now) continue;
    if (r.createdAt !== null && r.completedAt < r.createdAt) continue;
    const index = Math.floor((now - r.completedAt) / WEEK);
    if (index >= 0 && index < weeks) buckets[index]++;
  }
  return buckets;
}

export function paceStats(rows, now, weeks = RISK_THRESHOLDS.paceWeeks) {
  const buckets = weeklyCompletions(rows, now, weeks);
  const total = buckets.reduce((a, b) => a + b, 0);
  const mean = total / weeks;
  let sd = 0;
  if (weeks > 1) {
    const variance = buckets.reduce((a, b) => a + (b - mean) ** 2, 0) / (weeks - 1);
    sd = Math.sqrt(variance);
  }
  const recent = buckets[0] + buckets[1];
  const recentMean = (mean * 2) / 1; // two weeks at the observed rate
  const sufficient =
    weeks >= RISK_THRESHOLDS.minWeeksForForecast && total >= RISK_THRESHOLDS.minCompletionsForForecast;
  return {
    weeks,
    buckets,
    total,
    meanPerWeek: round(mean, 3),
    sdPerWeek: round(sd, 3),
    recentTwoWeeks: recent,
    expectedTwoWeeks: round(recentMean, 3),
    slowing: sufficient && mean > 0 && recent < mean * 2 * RISK_THRESHOLDS.slowDownRatio,
    sufficient,
    reason: sufficient
      ? null
      : total === 0
        ? 'no completed tasks in the trailing eight weeks'
        : `only ${countOf(total, 'completed task', 'completed tasks')} in the trailing eight weeks, which is too few to measure a spread`,
  };
}

// The queue a task has to get through: active work with a deadline at or before
// its own. Undated work competes for the same capacity and is deliberately not
// in this queue; the panel says so.
export function buildQueue(rows) {
  const dated = rows
    .filter((r) => isActive(r) && r.dueAt !== null)
    .sort((a, b) => a.dueAt - b.dueAt || String(a.id).localeCompare(String(b.id)));
  const position = new Map();
  dated.forEach((r, i) => position.set(r.id, i + 1));
  return { dated, position };
}

export function forecastTask(task, rows, now, pace) {
  const drivers = [];
  if (task.dueAt === null) {
    return { id: task.id, pLate: null, band: 'undated', drivers: ['no deadline, so lateness is undefined'] };
  }
  if (isOverdue(task, now)) {
    return {
      id: task.id,
      pLate: 1,
      band: 'late',
      drivers: [`already past its due date by ${round((now - task.dueAt) / DAY, 1)} days`],
    };
  }
  if (!pace.sufficient || pace.sdPerWeek === 0) {
    return {
      id: task.id,
      pLate: null,
      band: 'unknown',
      drivers: [pace.reason || 'no observed variation in completion pace, so no probability can be measured'],
    };
  }
  const { position } = buildQueue(rows);
  const workAhead = position.get(task.id) || 0;
  const weeksAvailable = (task.dueAt - now) / WEEK;
  const requiredPerWeek = weeksAvailable > 0 ? workAhead / weeksAvailable : Infinity;
  const z = (pace.meanPerWeek - requiredPerWeek) / pace.sdPerWeek;
  const pLate = clamp(1 - normalCdf(z), 0, 1);

  drivers.push(`${countOf(workAhead, 'task', 'tasks')} must clear before this deadline`);
  drivers.push(`${round(weeksAvailable, 1)} ${plural(weeksAvailable, 'week', 'weeks')} available against a pace of ${round(pace.meanPerWeek, 1)} per week`);
  drivers.push(
    Math.abs(z) > 6
      ? `that needs ${round(requiredPerWeek, 1)} per week, far beyond the observed pace in either direction`
      : `that needs ${round(requiredPerWeek, 1)} per week, ${round(z, 2)} standard deviations from the observed pace`
  );
  if (task.status === 'blocked') drivers.push('it is blocked, and the queue model assumes work can move');

  return { id: task.id, pLate: round(pLate, 3), band: bandFor(pLate), drivers, workAhead, weeksAvailable: round(weeksAvailable, 2), requiredPerWeek: round(requiredPerWeek, 2), z: round(z, 3) };
}

export function bandFor(p) {
  if (p === null) return 'unknown';
  if (p >= 1) return 'late';
  if (p >= RISK_THRESHOLDS.bandHigh) return 'critical';
  if (p >= RISK_THRESHOLDS.bandElevated) return 'high';
  if (p >= RISK_THRESHOLDS.bandLow) return 'medium';
  return 'low';
}

export function detectPatterns(rows, now, pace) {
  const active = rows.filter(isActive);
  const patterns = [];
  // A portfolio-level pattern (a slowdown) names no single task, so an empty id
  // list is legitimate; only an omitted list means "nothing to report".
  const add = (code, label, strength, confidence, evidence, taskIds) => {
    if (!Array.isArray(taskIds)) return;
    patterns.push({ code, label, strength: clamp(Math.round(strength), 0, 100), confidence, evidence, taskIds: taskIds.slice(0, 25), affected: taskIds.length });
  };

  const portfolioRisk = active.length ? (active.filter((r) => isOverdue(r, now) || r.status === 'blocked').length / active.length) : 0;
  const byOrg = new Map();
  for (const r of active) {
    const entry = byOrg.get(r.organizationName) || { active: 0, risky: 0, ids: [] };
    entry.active++;
    if (isOverdue(r, now) || r.status === 'blocked') entry.risky++;
    entry.ids.push(r.id);
    byOrg.set(r.organizationName, entry);
  }
  const worstOrg = [...byOrg.entries()]
    .filter(([, v]) => v.active >= RISK_THRESHOLDS.minOrgActive)
    .map(([name, v]) => ({ name, ...v, rate: v.risky / v.active }))
    .sort((a, b) => b.rate - a.rate || b.risky - a.risky)[0];
  if (worstOrg && portfolioRisk > 0 && worstOrg.rate >= portfolioRisk * RISK_THRESHOLDS.concentrationRatio) {
    add(
      'org_risk_concentration',
      `${worstOrg.name} carries a much higher share of at-risk work than the portfolio`,
      worstOrg.rate * 100,
      worstOrg.active >= 5 ? 'high' : 'medium',
      `${worstOrg.risky} of ${worstOrg.active} active tasks in ${worstOrg.name} are overdue or blocked, against ${Math.round(portfolioRisk * 100)}% across the portfolio`,
      worstOrg.ids
    );
  }

  const prioritySet = active.filter((r) => r.priority === 'critical' || r.priority === 'high');
  if (prioritySet.length) {
    const risky = prioritySet.filter((r) => isOverdue(r, now) || r.status === 'blocked');
    const rate = risky.length / prioritySet.length;
    if (rate > portfolioRisk && risky.length >= 2) {
      add(
        'priority_neglect',
        'High-priority work is missing its dates more often than the portfolio',
        rate * 100,
        prioritySet.length >= 5 ? 'high' : 'medium',
        `${risky.length} of ${prioritySet.length} critical or high tasks are overdue or blocked, against ${Math.round(portfolioRisk * 100)}% across the portfolio`,
        risky.map((r) => r.id)
      );
    }
  }

  const dated = active.filter((r) => r.dueAt !== null).sort((a, b) => a.dueAt - b.dueAt);
  let pile = [];
  for (let i = 0; i < dated.length; i++) {
    const group = dated.filter((r) => r.dueAt >= dated[i].dueAt && r.dueAt <= dated[i].dueAt + RISK_THRESHOLDS.pileupWindowDays * DAY);
    if (group.length > pile.length) pile = group;
  }
  if (pile.length >= RISK_THRESHOLDS.pileupCount) {
    add(
      'deadline_pileup',
      `${pile.length} deadlines fall inside one ${RISK_THRESHOLDS.pileupWindowDays}-day window`,
      (pile.length / Math.max(1, dated.length)) * 100,
      'high',
      `${pile.length} of ${dated.length} dated active tasks are due between ${new Date(pile[0].dueAt).toISOString().slice(0, 10)} and ${new Date(pile[pile.length - 1].dueAt).toISOString().slice(0, 10)}`,
      pile.map((r) => r.id)
    );
  }

  const aging = active.filter((r) => {
    const born = r.createdAt;
    return born !== null && now - born > RISK_THRESHOLDS.agingDays * DAY;
  });
  if (aging.length >= RISK_THRESHOLDS.agingCount) {
    add(
      'aging_backlog',
      'Work is staying open far longer than a normal cycle',
      (aging.length / Math.max(1, active.length)) * 100,
      'high',
      `${countOf(aging.length, 'active task', 'active tasks')} ${verb(aging.length, 'was', 'were')} created more than ${RISK_THRESHOLDS.agingDays} days ago, the oldest ${round(Math.max(...aging.map((r) => (now - r.createdAt) / DAY)), 1)} days`,
      aging.map((r) => r.id)
    );
  }

  if (pace.sufficient && pace.slowing) {
    add(
      'throughput_slowdown',
      'Completions have fallen well below the recent average',
      (1 - pace.recentTwoWeeks / Math.max(0.001, pace.expectedTwoWeeks)) * 100,
      pace.total >= 8 ? 'high' : 'medium',
      `${pace.recentTwoWeeks} completions in the last two weeks against ${round(pace.expectedTwoWeeks, 1)} expected from the eight-week average of ${round(pace.meanPerWeek, 1)} per week`,
      []
    );
  }

  if (active.length && active.filter((r) => r.dueAt === null).length / active.length >= RISK_THRESHOLDS.undatedShare) {
    const undated = active.filter((r) => r.dueAt === null);
    add(
      'undated_drift',
      'Too much active work has no deadline to measure risk against',
      (undated.length / active.length) * 100,
      'medium',
      `${undated.length} of ${active.length} active tasks have no due date, so they cannot be forecast`,
      undated.map((r) => r.id)
    );
  }

  return patterns.sort((a, b) => b.strength - a.strength || a.code.localeCompare(b.code));
}

export function earlyWarnings(rows, now, pace, forecasts, patterns) {
  const active = rows.filter(isActive);
  const warnings = [];
  const push = (code, severity, message, trigger, taskIds = []) => warnings.push({ code, severity, message, trigger, taskIds });

  if (pace.sufficient && pace.buckets[0] === 0 && active.length >= 3) {
    push('no_recent_completions', 'critical', `Nothing has been completed in the last seven days while ${countOf(active.length, 'task', 'tasks')} ${verb(active.length, 'is', 'are')} open.`, 'zero completions in the trailing seven days with three or more active tasks');
  }
  const overdue = active.filter((r) => isOverdue(r, now));
  if (active.length && overdue.length / active.length >= RISK_THRESHOLDS.overdueShare) {
    push('overdue_share', 'warning', `${overdue.length} of ${active.length} active tasks are past their due date.`, `overdue share at or above ${Math.round(RISK_THRESHOLDS.overdueShare * 100)}%`, overdue.map((r) => r.id));
  }
  const blocked = active.filter((r) => r.status === 'blocked');
  if (active.length && blocked.length / active.length >= RISK_THRESHOLDS.blockedShare) {
    push('blocked_share', 'warning', `${blocked.length} of ${active.length} active tasks are blocked.`, `blocked share at or above ${Math.round(RISK_THRESHOLDS.blockedShare * 100)}%`, blocked.map((r) => r.id));
  }
  const soon = active.filter((r) => isDueWithin(r, now, 7));
  const expectedSoon = forecasts.filter((f) => f.horizonDays === 7)[0];
  if (expectedSoon && expectedSoon.expectedToSlip !== null && expectedSoon.expectedToSlip >= RISK_THRESHOLDS.warnExpectedLate) {
    push('forecast_pressure', 'warning', `About ${round(expectedSoon.expectedToSlip, 1)} tasks are expected to slip past their date in the next seven days.`, `forecast slips in seven days at or above ${RISK_THRESHOLDS.warnExpectedLate}`, soon.map((r) => r.id));
  }
  if (patterns.some((p) => p.code === 'throughput_slowdown')) {
    push('throughput_slowdown', 'warning', 'Completion pace has dropped well below its recent average.', `recent two weeks below ${Math.round(RISK_THRESHOLDS.slowDownRatio * 100)}% of the eight-week average`);
  }
  if (patterns.some((p) => p.code === 'deadline_pileup')) {
    push('deadline_pileup', 'info', 'Several deadlines land inside the same few days.', `${RISK_THRESHOLDS.pileupCount} or more dated tasks inside one ${RISK_THRESHOLDS.pileupWindowDays}-day window`);
  }
  const order = { critical: 0, warning: 1, info: 2 };
  return warnings.sort((a, b) => order[a.severity] - order[b.severity] || a.code.localeCompare(b.code));
}

// Expected late tasks over a horizon, with a best and worst case from the
// observed spread rather than from invention: the same queue model is re-run
// with the pace one standard deviation above and below its mean.
function horizonForecast(rows, now, pace, horizonDays) {
  const horizonEnd = now + horizonDays * DAY;
  const dated = rows.filter((r) => isActive(r) && r.dueAt !== null && r.dueAt <= horizonEnd);
  const lateNow = dated.filter((r) => isOverdue(r, now));
  const ahead = dated.filter((r) => !isOverdue(r, now));

  const expectedAt = (mean) => {
    if (!pace.sufficient || pace.sdPerWeek === 0) return null;
    const { position } = buildQueue(rows);
    let sum = 0;
    for (const task of ahead) {
      const workAhead = position.get(task.id) || 0;
      const weeksAvailable = (task.dueAt - now) / WEEK;
      const required = weeksAvailable > 0 ? workAhead / weeksAvailable : Infinity;
      sum += clamp(1 - normalCdf((mean - required) / pace.sdPerWeek), 0, 1);
    }
    return sum;
  };

  const expected = expectedAt(pace.meanPerWeek);
  const best = expectedAt(pace.meanPerWeek + pace.sdPerWeek);
  const worst = expectedAt(Math.max(0, pace.meanPerWeek - pace.sdPerWeek));

  return {
    horizonDays,
    dueInWindow: dated.length,
    // Already late is a fact, not a forecast, and it is reported separately so a
    // reader can tell which part of the total is prediction.
    alreadyLate: lateNow.length,
    expectedToSlip: expected === null ? null : round(expected, 2),
    slipBest: best === null ? null : round(best, 2),
    slipWorst: worst === null ? null : round(worst, 2),
    expectedLate: expected === null ? null : round(lateNow.length + expected, 2),
    bestCase: best === null ? null : round(lateNow.length + best, 2),
    worstCase: worst === null ? null : round(lateNow.length + worst, 2),
    atRiskCount: ahead.filter((t) => {
      if (!pace.sufficient || pace.sdPerWeek === 0) return false;
      const { position } = buildQueue(rows);
      const weeksAvailable = (t.dueAt - now) / WEEK;
      const required = weeksAvailable > 0 ? (position.get(t.id) || 0) / weeksAvailable : Infinity;
      return clamp(1 - normalCdf((pace.meanPerWeek - required) / pace.sdPerWeek), 0, 1) >= RISK_THRESHOLDS.lateThreshold;
    }).length,
  };
}

export function buildRiskForecast(tasks, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const { rows, quality } = normaliseTasks(tasks, at);
  const pace = paceStats(rows, at);
  const active = rows.filter(isActive);
  const dated = active.filter((r) => r.dueAt !== null);

  const perTask = dated
    .map((r) => {
      const f = forecastTask(r, rows, at, pace);
      const task = rows.find((x) => x.id === r.id);
      return { ...f, title: task ? task.title : 'Untitled task', organizationName: task ? task.organizationName : 'Organization', status: task ? task.status : 'todo', priority: task ? task.priority : 'medium', dueAt: task ? task.dueAt : null };
    })
    .sort((a, b) => (b.pLate ?? -1) - (a.pLate ?? -1) || String(a.id).localeCompare(String(b.id)));

  const patterns = detectPatterns(rows, at, pace);
  const horizons = [7, 14, 30].map((d) => horizonForecast(rows, at, pace, d));
  const warnings = earlyWarnings(rows, at, pace, horizons, patterns);

  const confidence =
    pace.sufficient && pace.total >= 8 && rows.length >= 8
      ? 'high'
      : pace.sufficient && rows.length >= 4
        ? 'medium'
        : pace.sufficient
          ? 'low'
          : 'insufficient';

  const gaps = [];
  if (!rows.length) gaps.push('No task rows were available, so nothing could be forecast.');
  if (quality.ignored) gaps.push(`${quality.ignored} unreadable task rows were ignored.`);
  if (!pace.sufficient) gaps.push(`No delay probability is offered: ${pace.reason}.`);
  if (active.length > dated.length)
    gaps.push(`${active.length - dated.length} active tasks have no deadline and are outside the forecast queue, although they compete for the same capacity.`);
  if (quality.missingTimestamps) gaps.push(`${countOf(quality.missingTimestamps, 'task', 'tasks')} ${verb(quality.missingTimestamps, 'carries', 'carry')} no timestamps and ${verb(quality.missingTimestamps, 'was', 'were')} left out of the pace.`);

  return {
    engineVersion: RISK_FORECAST_VERSION,
    generatedAt: at,
    statement:
      'Every number below is derived from the tasks visible to this signed-in auditor. Delay probabilities come from a stated queue model over the observed completion pace and its measured spread; they are estimates, not facts, and the engine executes nothing.',
    confidence,
    pace,
    counts: {
      tasks: rows.length,
      active: active.length,
      dated: dated.length,
      overdue: active.filter((r) => isOverdue(r, at)).length,
      blocked: active.filter((r) => r.status === 'blocked').length,
      atRisk: perTask.filter((t) => t.pLate !== null && t.pLate >= RISK_THRESHOLDS.lateThreshold).length,
      patterns: patterns.length,
      warnings: warnings.length,
    },
    horizons,
    tasks: perTask,
    patterns,
    warnings,
    dataQuality: {
      ...quality,
      gaps,
      limits: [
        'No stored history of the indicators exists, so trends are measured over completion timestamps, not over past backlog counts.',
        'The queue assumes work can move and that capacity is shared across the tasks in view.',
        'No task complexity, holidays, part-time availability, team size or incoming work is modelled.',
        'Undated work competes for capacity but cannot be forecast.',
      ],
    },
    thresholds: { ...RISK_THRESHOLDS },
  };
}
