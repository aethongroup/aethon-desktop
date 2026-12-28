// CORTEX v5.80 — Autonomous Decision Intelligence Engine (advisory core).
//
// This module is deliberately pure: no DOM, no network, no clock of its own.
// Every function takes the task rows and the current time and returns a value.
// That keeps the calculations reproducible in a test, and it keeps the engine
// unable to act: there is no code path here that can change a task, a deadline
// or an assignment. The portal records a human decision; acting on it is a
// separate, deliberate step taken by a person.
//
// The data behind the indicators is aggregate task data visible to the signed-in
// auditor. v5.78 recorded that it does not know task complexity, holidays or
// team-size changes; v5.79 recorded that its simulation never touches real
// tasks. So every recommendation here carries its reason, its confidence and an
// explicit statement of whether it is directly observed or inferred. Nothing in
// this module presents an inference as a fact.

import { countOf, verb } from './plural.js';
export const DECISION_ENGINE_VERSION = '1.0.0';

const DAY = 86400000;
const HOUR = 3600000;

// Priority weights are exported so the portal, the documentation and the tests
// all read the same numbers instead of restating them.
export const PRIORITY_WEIGHTS = Object.freeze({
  impact: 0.3,
  urgency: 0.25,
  confidence: 0.2,
  safety: 0.15,
  effort: 0.1,
});

// Effort is a band derived from how many tasks a recommendation touches. It is a
// rule, not a time estimate: this system has no data on task complexity, so it
// must not pretend to know how long anything takes.
export const EFFORT_BANDS = Object.freeze({ low: 2, medium: 6 });

export const DECISION_ACTIONS = Object.freeze(['approve', 'reject', 'defer']);
export const ACTION_STATES = Object.freeze({
  approve: 'approved',
  reject: 'rejected',
  defer: 'deferred',
});

const STATUSES = ['todo', 'in_progress', 'blocked', 'done', 'cancelled'];
const PRIORITIES = ['low', 'medium', 'high', 'critical'];

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const round1 = (n) => Math.round(n * 10) / 10;
const median = (sorted) => {
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// ---------------------------------------------------------------------------
// Input normalisation. Bad rows are counted and dropped, never guessed at.
// ---------------------------------------------------------------------------

export function normaliseTasks(tasks, now) {
  const rows = [];
  const quality = {
    received: Array.isArray(tasks) ? tasks.length : 0,
    considered: 0,
    ignored: 0,
    unknownStatus: 0,
    missingTimestamps: 0,
    unreadableInput: Array.isArray(tasks) ? 0 : 1,
  };
  const list = Array.isArray(tasks) ? tasks : [];
  for (const t of list) {
    if (!t || typeof t !== 'object' || Array.isArray(t)) {
      quality.ignored++;
      continue;
    }
    const id = typeof t.id === 'string' ? t.id.trim() : '';
    if (!id) {
      quality.ignored++;
      continue;
    }
    const status = STATUSES.includes(t.status) ? t.status : 'unknown';
    if (status === 'unknown') quality.unknownStatus++;
    const createdAt = num(t.createdAt);
    const updatedAt = num(t.updatedAt);
    const dueAt = num(t.dueAt);
    const completedAt = num(t.completedAt);
    if (!createdAt && !updatedAt) quality.missingTimestamps++;
    rows.push({
      id,
      title: typeof t.title === 'string' && t.title.trim() ? t.title.trim().slice(0, 200) : 'Untitled task',
      organizationName:
        typeof t.organizationName === 'string' && t.organizationName.trim()
          ? t.organizationName.trim().slice(0, 120)
          : 'Organization',
      status,
      priority: PRIORITIES.includes(t.priority) ? t.priority : 'medium',
      dueAt,
      createdAt,
      updatedAt,
      completedAt,
    });
    quality.considered++;
  }
  quality.hasTaskRows = quality.considered > 0;
  quality.now = now;
  return { rows, quality };
}

export const isActive = (r) => r.status === 'todo' || r.status === 'in_progress' || r.status === 'blocked';
export const isOverdue = (r, now) => isActive(r) && r.dueAt !== null && r.dueAt < now;
export const isDueWithin = (r, now, days) =>
  isActive(r) && r.dueAt !== null && r.dueAt >= now && r.dueAt <= now + days * DAY;
export const lastMovement = (r) => r.updatedAt || r.createdAt || null;
const isStale = (r, now) => {
  const last = lastMovement(r);
  return isActive(r) && last !== null && now - last > 7 * DAY;
};

// ---------------------------------------------------------------------------
// Indicator analysis — only what the task feed actually contains.
// ---------------------------------------------------------------------------

export function analyseIndicators(tasks, now) {
  const { rows, quality } = normaliseTasks(tasks, now);
  const active = rows.filter(isActive);
  const blocked = active.filter((r) => r.status === 'blocked');
  const inProgress = active.filter((r) => r.status === 'in_progress');
  const overdue = active.filter((r) => isOverdue(r, now));
  const dueSoon3 = active.filter((r) => isDueWithin(r, now, 3));
  const dueSoon7 = active.filter((r) => isDueWithin(r, now, 7));
  const undated = active.filter((r) => r.dueAt === null);
  const stale = active.filter((r) => isStale(r, now));
  const critical = active.filter((r) => r.priority === 'critical');
  const high = active.filter((r) => r.priority === 'high');
  const backlog = active.filter((r) => r.status === 'todo' || r.status === 'blocked');

  const validCompleted = rows.filter(
    (r) =>
      r.status === 'done' &&
      r.completedAt !== null &&
      r.createdAt !== null &&
      r.completedAt >= r.createdAt &&
      r.completedAt <= now
  );
  const recentCompleted = validCompleted.filter((r) => now - r.completedAt <= 28 * DAY);
  const durations = validCompleted.map((r) => (r.completedAt - r.createdAt) / DAY).sort((a, b) => a - b);
  const weeklyPace = recentCompleted.length > 0 ? recentCompleted.length / 4 : null;

  const ageOf = (r) => {
    const last = lastMovement(r);
    return last === null ? null : (now - last) / DAY;
  };
  const oldestBlockedDays = blocked.length
    ? round1(Math.max(...blocked.map((r) => ageOf(r) ?? 0)))
    : null;
  const oldestOverdueDays = overdue.length
    ? round1(Math.max(...overdue.map((r) => (now - r.dueAt) / DAY)))
    : null;

  const byOrg = new Map();
  for (const r of rows) {
    const entry = byOrg.get(r.organizationName) || {
      name: r.organizationName,
      total: 0,
      active: 0,
      blocked: 0,
      overdue: 0,
      done: 0,
    };
    entry.total++;
    if (isActive(r)) entry.active++;
    if (r.status === 'blocked') entry.blocked++;
    if (isOverdue(r, now)) entry.overdue++;
    if (r.status === 'done') entry.done++;
    byOrg.set(r.organizationName, entry);
  }
  const orgs = [...byOrg.values()]
    .map((o) => ({ ...o, share: active.length ? o.active / active.length : 0 }))
    .sort((a, b) => b.active - a.active || b.total - a.total || a.name.localeCompare(b.name));

  return {
    now,
    rows,
    quality,
    totals: {
      tasks: rows.length,
      active: active.length,
      blocked: blocked.length,
      inProgress: inProgress.length,
      overdue: overdue.length,
      dueSoon3: dueSoon3.length,
      dueSoon7: dueSoon7.length,
      undated: undated.length,
      stale: stale.length,
      critical: critical.length,
      high: high.length,
      backlog: backlog.length,
      done: rows.filter((r) => r.status === 'done').length,
      cancelled: rows.filter((r) => r.status === 'cancelled').length,
      unknownStatus: rows.filter((r) => r.status === 'unknown').length,
    },
    sets: { active, blocked, inProgress, overdue, dueSoon3, dueSoon7, undated, stale, critical, high, backlog },
    completion: {
      valid: validCompleted.length,
      recent28: recentCompleted.length,
      weeklyPace,
      medianDays: durations.length ? round1(median(durations)) : null,
      source: weeklyPace === null ? 'no valid completions in the trailing 28 days' : 'valid completions in the trailing 28 days',
    },
    pressure: { oldestBlockedDays, oldestOverdueDays },
    orgs,
  };
}

// ---------------------------------------------------------------------------
// Problem detection. Each problem states what was observed, in counts.
// ---------------------------------------------------------------------------

export function detectProblems(indicators) {
  const t = indicators.totals;
  const problems = [];
  const add = (code, severity, title, detail, taskIds) => {
    if (!taskIds.length) return;
    problems.push({ code, severity, title, detail, taskIds: taskIds.slice(0, 25), affected: taskIds.length });
  };

  add(
    'blocked_work',
    'high',
    'Blocked work is holding delivery',
    `${t.blocked} of ${t.active} active tasks are blocked` +
      (indicators.pressure.oldestBlockedDays !== null
        ? `, the oldest without movement for ${indicators.pressure.oldestBlockedDays} days`
        : ''),
    indicators.sets.blocked.map((r) => r.id)
  );
  add(
    'overdue_work',
    'high',
    'Deadlines have already passed',
    `${t.overdue} active tasks are past their due date` +
      (indicators.pressure.oldestOverdueDays !== null
        ? `, the oldest by ${indicators.pressure.oldestOverdueDays} days`
        : ''),
    indicators.sets.overdue.map((r) => r.id)
  );
  add(
    'near_deadlines',
    'medium',
    'Work is due within three days',
    `${t.dueSoon3} active tasks fall due in the next three days (${t.dueSoon7} within seven)`,
    indicators.sets.dueSoon3.map((r) => r.id)
  );
  add(
    'critical_unattended',
    'high',
    'Critical work needs attention',
    `${t.critical} critical and ${t.high} high-priority tasks are still active`,
    [...indicators.sets.critical, ...indicators.sets.high].map((r) => r.id)
  );
  add(
    'stale_work',
    'medium',
    'Active work has not moved in a week',
    `${t.stale} active tasks have had no update for more than seven days`,
    indicators.sets.stale.map((r) => r.id)
  );
  add(
    'undated_work',
    'low',
    'Active work has no due date',
    `${t.undated} of ${t.active} active tasks carry no deadline, so they cannot be scheduled or forecast`,
    indicators.sets.undated.map((r) => r.id)
  );

  const top = indicators.orgs[0];
  if (top && top.active >= 3 && top.share >= 0.6) {
    problems.push({
      code: 'concentrated_workload',
      severity: 'medium',
      title: 'Active work is concentrated in one organization',
      detail: `${top.name} holds ${top.active} of ${t.active} active tasks (${Math.round(top.share * 100)}%)`,
      taskIds: indicators.sets.active.filter((r) => r.organizationName === top.name).map((r) => r.id).slice(0, 25),
      affected: top.active,
    });
  }
  if (indicators.completion.weeklyPace !== null && t.backlog > 0) {
    const weeks = t.backlog / indicators.completion.weeklyPace;
    if (weeks > 8) {
      problems.push({
        code: 'backlog_outpaces_pace',
        severity: 'medium',
        title: 'Backlog is larger than recent throughput can clear',
        detail:
          `At the observed pace of ${round1(indicators.completion.weeklyPace)} tasks per week, ` +
          `${t.backlog} backlog tasks would need about ${round1(weeks)} weeks`,
        taskIds: indicators.sets.backlog.map((r) => r.id).slice(0, 25),
        affected: t.backlog,
      });
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------
// Candidate decisions. A recommendation exists only when its trigger holds.
// ---------------------------------------------------------------------------

const FAMILIES = {
  triage_critical: {
    pressure: 'focus',
    title: 'Triage critical and high-priority work first',
    recommendation:
      'Review the critical and high-priority tasks named below before starting anything else, and confirm each one still has an owner and a next action.',
    statementType: 'observed',
    sideEffects: ['Work outside the critical set may wait longer than planned'],
    highStakes: false,
  },
  unblock_stalled: {
    pressure: 'increase_visibility',
    title: 'Confirm owners and dependencies on blocked work',
    recommendation:
      'For each blocked task, record who owns the blocker, what it depends on and when it is expected to clear, then re-check at the next review.',
    statementType: 'observed',
    sideEffects: ['Chasing blockers pulls attention away from active delivery'],
    highStakes: false,
  },
  protect_near_deadlines: {
    pressure: 'protect_dates',
    title: 'Front-load work due in the next three days',
    recommendation:
      'Confirm the tasks due within three days are the ones being worked now, and move anything that cannot make its date before the date passes.',
    statementType: 'observed',
    sideEffects: ['Front-loading delays work with later deadlines', 'Raises short-term pressure on whoever owns these tasks'],
    highStakes: false,
  },
  rebalance_deadlines: {
    pressure: 'reduce_load',
    title: 'Renegotiate or split overdue deadlines',
    recommendation:
      'For each overdue task, either agree a new date with the requester or split it into a deliverable part and a remainder, and record the new date.',
    statementType: 'observed',
    sideEffects: ['A moved deadline is visible to whoever is waiting on it', 'Splitting work creates more items to track'],
    highStakes: true,
  },
  close_out_stale: {
    pressure: 'increase_visibility',
    title: 'Request a status update on work that has not moved',
    recommendation:
      'Ask for a one-line status on each task with no update for more than seven days, and either restart it or mark it as not being done.',
    statementType: 'observed',
    sideEffects: ['A status request interrupts the person doing the work'],
    highStakes: false,
  },
  date_undated: {
    pressure: 'protect_dates',
    title: 'Set due dates on active work that has none',
    recommendation:
      'Give every active task without a deadline a realistic date, or record explicitly that it is unscheduled, so it can be planned and forecast.',
    statementType: 'observed',
    sideEffects: ['A date set in a hurry can be wrong, and a wrong date is worse than none'],
    highStakes: false,
  },
  capacity_guard: {
    pressure: 'reduce_load',
    title: 'Hold new intake until the backlog clears',
    recommendation:
      'Before accepting more work into these organizations, compare incoming volume with the observed completion pace and cap intake at what the pace can absorb.',
    statementType: 'inferred',
    sideEffects: ['Incoming work is delayed', 'The pace is a historical proxy and may not reflect current capacity'],
    highStakes: true,
  },
  workload_concentration: {
    pressure: 'reduce_load',
    title: 'Review how active work is spread across organizations',
    recommendation:
      'Check whether the organization carrying most of the active work has the capacity for it before accepting more work there.',
    statementType: 'observed',
    sideEffects: ['Redistribution assumes work can move between organizations, which this feed cannot confirm'],
    highStakes: true,
  },
};

function confidenceFor(code, family, indicators, problem) {
  const rows = indicators.quality.considered;
  const limits = [];
  let score;
  let level;
  if (family.statementType === 'inferred') {
    const recent = indicators.completion.recent28;
    score = recent >= 8 ? 70 : recent >= 4 ? 55 : recent >= 1 ? 35 : 15;
    limits.push('Derived from a historical completion pace, not from current capacity');
    limits.push('Does not account for task complexity, holidays, part-time availability or team-size changes');
  } else {
    score = rows >= 5 ? 85 : rows >= 3 ? 65 : rows >= 1 ? 35 : 10;
    limits.push('Counted directly from the tasks visible to this signed-in auditor');
    if (code === 'close_out_stale' && indicators.quality.missingTimestamps > 0) {
      score -= 15;
      limits.push(`${countOf(indicators.quality.missingTimestamps, 'task', 'tasks')} ${verb(indicators.quality.missingTimestamps, 'carries', 'carry')} no timestamps and were left out of the staleness count`);
    }
    if (code === 'workload_concentration') {
      score -= 10;
      limits.push('Organization membership comes from the task feed; the feed does not expose team size or member capacity');
    }
  }
  if (problem && problem.affected === 1) {
    score -= 5;
    limits.push('A single task is a thin basis for a pattern');
  }
  score = clamp(Math.round(score), 0, 100);
  level = score >= 75 ? 'high' : score >= 50 ? 'medium' : score >= 30 ? 'low' : 'insufficient';
  return { level, score, limits };
}

// Urgency comes from the deadlines of the tasks this recommendation actually
// names. A task that is overdue elsewhere in the portfolio must not make an
// unrelated recommendation look urgent.
function urgencyFor(indicators, taskIds) {
  const set = new Set(taskIds);
  const now = indicators.now;
  const affected = indicators.rows.filter((r) => set.has(r.id) && isActive(r));
  const overdue = affected.filter((r) => isOverdue(r, now));
  const soon3 = affected.filter((r) => isDueWithin(r, now, 3));
  const soon7 = affected.filter((r) => isDueWithin(r, now, 7));
  const dated = affected.filter((r) => r.dueAt !== null);
  if (overdue.length)
    return { score: 100, basis: `${overdue.length} of the ${affected.length} affected tasks are past their due date` };
  if (soon3.length)
    return { score: 85, basis: `${soon3.length} of the ${affected.length} affected tasks fall due within three days` };
  if (soon7.length)
    return { score: 60, basis: `${soon7.length} of the ${affected.length} affected tasks fall due within seven days` };
  if (dated.length) return { score: 40, basis: 'the affected tasks have deadlines, none inside a week' };
  return { score: 30, basis: 'the affected tasks carry no deadline, so nothing is time-pressured yet' };
}

function impactFor(code, indicators, problem) {
  const t = indicators.totals;
  const bump = (base, per, cap, n) => base + Math.min(cap, per * n);
  switch (code) {
    case 'triage_critical':
      return bump(65, 10, 30, t.critical);
    case 'unblock_stalled':
      return bump(60, 8, 30, t.blocked);
    case 'protect_near_deadlines':
      return bump(55, 6, 30, t.dueSoon3);
    case 'rebalance_deadlines':
      return bump(50, 5, 30, t.overdue);
    case 'capacity_guard':
      return bump(45, 2, 25, t.backlog);
    case 'workload_concentration': {
      const top = indicators.orgs[0];
      return bump(40, 20, 20, top ? Math.round(top.share * 10) / 10 : 0);
    }
    case 'close_out_stale':
      return bump(40, 4, 25, t.stale);
    case 'date_undated':
      return bump(35, 3, 25, t.undated);
    default:
      return bump(30, 2, 20, problem ? problem.affected : 0);
  }
}

export function assessRisk(decision, indicators, conflicts) {
  const sideEffects = [...(decision.sideEffects || [])];
  const relatedConflicts = (conflicts || []).filter(
    (c) => c.a === decision.code || c.b === decision.code
  );
  let score = 10;
  score += 12 * Math.min(3, sideEffects.length);
  if (relatedConflicts.length) score += 20;
  if (decision.taskIds.length >= 10) score += 15;
  if (decision.highStakes) score += 25;
  score = clamp(Math.round(score), 0, 100);
  const level = score >= 65 ? 'high' : score >= 40 ? 'medium' : 'low';
  return {
    score,
    level,
    sideEffects,
    conflicts: relatedConflicts.map((c) => ({
      withCode: c.a === decision.code ? c.b : c.a,
      reason: c.reason,
      sharedTaskIds: c.sharedTaskIds,
    })),
    reversible: !decision.highStakes,
    note:
      'The engine executes nothing. These are the consequences to expect if a person acts on this recommendation.',
  };
}

export function effortFor(decision) {
  const n = decision.taskIds.length;
  const band = n <= EFFORT_BANDS.low ? 'low' : n <= EFFORT_BANDS.medium ? 'medium' : 'high';
  const score = band === 'low' ? 20 : band === 'medium' ? 50 : 85;
  return {
    band,
    score,
    basis: `${n} task${n === 1 ? '' : 's'} to review (bands: up to ${EFFORT_BANDS.low} low, up to ${EFFORT_BANDS.medium} medium, above that high)`,
  };
}

export function scorePriority(decision) {
  const w = PRIORITY_WEIGHTS;
  const components = {
    impact: decision.impact.score,
    urgency: decision.urgency.score,
    confidence: decision.confidence.score,
    safety: 100 - decision.risk.score,
    effort: 100 - decision.effort.score,
  };
  const score = Math.round(
    components.impact * w.impact +
      components.urgency * w.urgency +
      components.confidence * w.confidence +
      components.safety * w.safety +
      components.effort * w.effort
  );
  return {
    score: clamp(score, 0, 100),
    components,
    weights: { ...w },
    formula: `impact*${w.impact} + urgency*${w.urgency} + confidence*${w.confidence} + safety*${w.safety} + effort*${w.effort}`,
    basis: decision.reason,
  };
}

function compareFor(decision, indicators) {
  const active = indicators.totals.active;
  const affected = decision.taskIds.length;
  const pace = indicators.completion.weeklyPace;
  const tradeoffs = [...(decision.risk ? decision.risk.sideEffects : decision.sideEffects || [])];
  if (decision.confidence.limits.length) tradeoffs.push(...decision.confidence.limits);

  if (pace !== null && pace > 0 && active > 0) {
    const baseWeeks = active / pace;
    return {
      basis: `Assumes the observed pace of ${round1(pace)} tasks per week holds and no new work arrives.`,
      expected: `${affected} of ${active} active tasks addressed; at the observed pace the remaining ${active} would need about ${round1(baseWeeks)} weeks.`,
      best: `If pace improves by a quarter, the same work would need about ${round1(active / (pace * 1.25))} weeks.`,
      worst: `If pace drops by a quarter, the same work would need about ${round1(active / (pace * 0.75))} weeks.`,
      tradeoffs,
    };
  }
  return {
    basis: 'No recent completion pace is available, so no clearance time is projected.',
    expected: `${affected} of ${active} active tasks addressed; the count moves by however many of them are actually resolved.`,
    best: `The named tasks are resolved or re-dated at the next review.`,
    worst: `Nothing changes and the indicator stays where it is until someone acts.`,
    tradeoffs,
  };
}

const pairKey = (a, b) => [a, b].sort().join('|');

// The task a person should look at first when they open a recommendation: an
// overdue task before a dated one, the nearest deadline first, then the one that
// has not moved for longest. Deterministic, so the panel and the tests agree.
export function pickFocusTask(taskIds, rows, now) {
  const wanted = new Set(taskIds || []);
  const candidates = (rows || []).filter((r) => wanted.has(r.id) && isActive(r));
  if (!candidates.length) return null;
  const key = (r) => [
    r.dueAt !== null && r.dueAt < now ? 0 : 1,
    r.dueAt === null ? Number.MAX_SAFE_INTEGER : r.dueAt,
    lastMovement(r) === null ? Number.MAX_SAFE_INTEGER : lastMovement(r),
  ];
  candidates.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2] || String(a.id).localeCompare(String(b.id));
  });
  return candidates[0].id;
}

export function detectConflicts(decisions) {
  // Keys are canonicalised so the lookup cannot depend on which decision
  // happens to be first in the list.
  const OPPOSING = new Map([
    [
      pairKey('reduce_load', 'protect_dates'),
      'One recommendation removes capacity while the other asks for more effort inside the same week.',
    ],
    [
      pairKey('focus', 'increase_visibility'),
      'Both compete for the same attention: triage work and chasing status cannot both come first.',
    ],
  ]);
  const conflicts = [];
  const overlaps = [];
  for (let i = 0; i < decisions.length; i++) {
    for (let j = i + 1; j < decisions.length; j++) {
      const a = decisions[i];
      const b = decisions[j];
      const shared = a.taskIds.filter((id) => b.taskIds.includes(id));
      if (!shared.length) continue;
      const key = pairKey(a.pressure, b.pressure);
      if (OPPOSING.has(key)) {
        conflicts.push({
          a: a.code,
          b: b.code,
          reason: OPPOSING.get(key),
          sharedTaskIds: shared.slice(0, 10),
          sharedCount: shared.length,
        });
      } else {
        overlaps.push({
          a: a.code,
          b: b.code,
          note: 'Both recommendations name the same tasks; they can be handled in one review.',
          sharedTaskIds: shared.slice(0, 10),
          sharedCount: shared.length,
        });
      }
    }
  }
  return { conflicts, overlaps };
}

export function deriveDecisions(indicators, problems) {
  const byCode = new Map(problems.map((p) => [p.code, p]));
  const t = indicators.totals;
  const candidates = [];
  const push = (code, taskIds, reason, extra = {}) => {
    const family = FAMILIES[code];
    if (!family || !taskIds.length) return;
    candidates.push({
      code,
      title: family.title,
      recommendation: family.recommendation,
      reason,
      pressure: family.pressure,
      statementType: family.statementType,
      sideEffects: family.sideEffects,
      highStakes: family.highStakes,
      taskIds: taskIds.slice(0, 25),
      affected: taskIds.length,
      ...extra,
    });
  };

  const criticalSet = [...indicators.sets.critical, ...indicators.sets.high];
  if (criticalSet.length) {
    push(
      'triage_critical',
      criticalSet.map((r) => r.id),
      `Observed: ${t.critical} critical and ${t.high} high-priority tasks are still open.`
    );
  }
  if (indicators.sets.blocked.length) {
    push(
      'unblock_stalled',
      indicators.sets.blocked.map((r) => r.id),
      `Observed: ${t.blocked} active tasks are blocked` +
        (indicators.pressure.oldestBlockedDays !== null
          ? `; the oldest has not moved for ${indicators.pressure.oldestBlockedDays} days.`
          : '.')
    );
  }
  if (indicators.sets.dueSoon3.length) {
    push(
      'protect_near_deadlines',
      indicators.sets.dueSoon3.map((r) => r.id),
      `Observed: ${t.dueSoon3} active tasks fall due within three days.`
    );
  }
  if (indicators.sets.overdue.length) {
    push(
      'rebalance_deadlines',
      indicators.sets.overdue.map((r) => r.id),
      `Observed: ${t.overdue} active tasks are past their due date` +
        (indicators.pressure.oldestOverdueDays !== null
          ? `, the oldest by ${indicators.pressure.oldestOverdueDays} days.`
          : '.')
    );
  }
  if (indicators.sets.stale.length) {
    push(
      'close_out_stale',
      indicators.sets.stale.map((r) => r.id),
      `Observed: ${t.stale} active tasks have had no update for more than seven days.`
    );
  }
  if (indicators.sets.undated.length) {
    push(
      'date_undated',
      indicators.sets.undated.map((r) => r.id),
      `Observed: ${t.undated} of ${t.active} active tasks have no due date.`
    );
  }
  const concentration = byCode.get('concentrated_workload');
  if (concentration) {
    const top = indicators.orgs[0];
    push(
      'workload_concentration',
      concentration.taskIds,
      `Observed: ${top.name} holds ${top.active} of ${t.active} active tasks (${Math.round(top.share * 100)}%).`
    );
  }
  if (byCode.get('backlog_outpaces_pace') && indicators.completion.weeklyPace !== null) {
    push(
      'capacity_guard',
      indicators.sets.backlog.map((r) => r.id),
      `Inferred from history: at ${round1(indicators.completion.weeklyPace)} tasks per week, ` +
        `${t.backlog} backlog tasks need about ${round1(t.backlog / indicators.completion.weeklyPace)} weeks.`
    );
  }

  return candidates.map((c) => {
    const problem = problems.find((p) => p.taskIds.some((id) => c.taskIds.includes(id))) || null;
    const family = FAMILIES[c.code];
    const decision = { ...c };
    decision.confidence = confidenceFor(c.code, family, indicators, problem);
    decision.urgency = urgencyFor(indicators, c.taskIds);
    decision.impact = { score: clamp(impactFor(c.code, indicators, problem), 0, 100) };
    decision.effort = effortFor(decision);
    return decision;
  });
}

export function buildDecisionSet(tasks, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const indicators = analyseIndicators(tasks, at);
  const problems = detectProblems(indicators);
  const candidates = deriveDecisions(indicators, problems);
  const { conflicts, overlaps } = detectConflicts(candidates);

  const decisions = candidates.map((d) => {
    const withRisk = { ...d, risk: assessRisk(d, indicators, conflicts) };
    const comparison = compareFor(withRisk, indicators);
    const priority = scorePriority(withRisk);
    return {
      ...withRisk,
      focusTaskId: pickFocusTask(d.taskIds, indicators.rows, at),
      comparison,
      priority,
      approval: { required: true, state: 'not_recorded', executes: 'nothing' },
    };
  });

  decisions.sort(
    (a, b) =>
      b.priority.score - a.priority.score ||
      b.confidence.score - a.confidence.score ||
      b.impact.score - a.impact.score ||
      a.code.localeCompare(b.code)
  );
  decisions.forEach((d, i) => {
    d.rank = i + 1;
  });

  const gaps = [];
  if (!indicators.quality.hasTaskRows) gaps.push('No task rows were available, so no recommendation was derived.');
  if (indicators.quality.ignored) gaps.push(`${indicators.quality.ignored} unreadable task rows were ignored.`);
  if (indicators.quality.unknownStatus) gaps.push(`${countOf(indicators.quality.unknownStatus, 'task', 'tasks')} had an unrecognised status and were excluded from active counts.`);
  if (indicators.completion.weeklyPace === null)
    gaps.push('No valid completion in the trailing 28 days, so no clearance time or intake recommendation was produced.');

  return {
    engineVersion: DECISION_ENGINE_VERSION,
    generatedAt: at,
    statement:
      'Every recommendation below is derived from aggregate task data visible to this signed-in auditor. Observed statements are counted from that data; inferred statements are marked as such and depend on an assumption. The engine executes nothing.',
    indicators: {
      totals: indicators.totals,
      completion: indicators.completion,
      pressure: indicators.pressure,
      orgs: indicators.orgs,
    },
    dataQuality: {
      ...indicators.quality,
      gaps,
      limits: [
        'Aggregate only: no individual capacity, utilization or team size.',
        'No task complexity, holidays, part-time availability or incoming work modelling.',
        'Nothing here changes a task, a deadline or an assignment.',
      ],
    },
    problems,
    decisions,
    conflicts,
    overlaps,
    counts: {
      decisions: decisions.length,
      observed: decisions.filter((d) => d.statementType === 'observed').length,
      inferred: decisions.filter((d) => d.statementType === 'inferred').length,
      highConfidence: decisions.filter((d) => d.confidence.level === 'high').length,
      conflicts: conflicts.length,
    },
    approval: {
      required: true,
      executesNothing: true,
      actions: [...DECISION_ACTIONS],
      note: 'Recording a decision records what a person chose. It does not change any task.',
    },
  };
}

// ---------------------------------------------------------------------------
// Audit record. Built here so the portal and the API agree on one shape.
// ---------------------------------------------------------------------------

export function createDecisionRecord(decision, action, now, actor) {
  if (!DECISION_ACTIONS.includes(action)) throw new Error('unknown_decision_action');
  if (!decision || typeof decision.code !== 'string') throw new Error('unknown_decision');
  return {
    decisionCode: decision.code,
    decisionTitle: String(decision.title || '').slice(0, 160),
    state: ACTION_STATES[action],
    action,
    reason: String(decision.reason || '').slice(0, 500),
    confidence: decision.confidence ? decision.confidence.level : 'insufficient',
    confidenceScore: decision.confidence ? decision.confidence.score : 0,
    score: decision.priority ? decision.priority.score : 0,
    statementType: decision.statementType || 'observed',
    taskIds: (decision.taskIds || []).slice(0, 25),
    generatedAt: decision.generatedAt || null,
    recordedAt: Number.isFinite(now) ? now : Date.now(),
    actor: String(actor || 'auditor').slice(0, 100),
    outcome: 'pending_manual_action',
    executed: false,
  };
}
