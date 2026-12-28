// CORTEX v5.82 — Strategic Planning Intelligence (advisory core).
//
// A plan is an operational objective with phases, a target and dates, measured
// against what actually happened. This module is pure: it builds a plan, scores
// its progress from completed tasks, finds the deviation from the schedule it
// set for itself, and proposes corrective actions. It changes nothing.
//
// Plans are stored as auditor-scoped records in the existing activity log, so
// there is no database migration. That store is append-only, which suits a plan:
// every revision is a new record and the latest one is the current plan, so the
// plan carries its own history for free.
//
// What a plan can measure, and what it cannot: it counts completions since the
// plan started, against targets the user set. It cannot tell whether a completed
// task was the right work, whether the plan's scope changed underneath it, or
// what the team's real capacity is. Those are stated as limits on every report.

import { countOf, verb } from './plural.js';
export const PLAN_ENGINE_VERSION = '1.0.0';

const DAY = 86400000;

export const PLAN_LIMITS = Object.freeze({
  minPhases: 1,
  maxPhases: 6,
  minHorizonDays: 7,
  maxHorizonDays: 365,
  minTargetTasks: 1,
  maxTargetTasks: 500,
  toleranceShare: 0.15, // deviation this large a share of the current target is still on track
  minTolerance: 1, // and never less than one task
});

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const round = (n, p = 2) => Math.round(n * 10 ** p) / 10 ** p;
// A timestamp or nothing. Number(null) is 0, which would read as "present", so
// null and empty are rejected before any coercion.
const day = (v) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);

// ---------------------------------------------------------------------------
// Building a plan from an objective and the current state of the work.
// ---------------------------------------------------------------------------

export function buildPlan(input, tasks, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const raw = input && typeof input === 'object' ? input : {};
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 120) : '';
  if (title.length < 3) throw new Error('plan_title_required');
  const objective = typeof raw.objective === 'string' ? raw.objective.trim().slice(0, 500) : '';
  // A supplied number is honoured and then clamped; only a missing or unreadable
  // value falls back to a default. "|| 28" would turn a deliberate 0 into 28.
  const asCount = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const horizonDays = clamp(Math.round(asCount(raw.horizonDays, 28)), PLAN_LIMITS.minHorizonDays, PLAN_LIMITS.maxHorizonDays);
  const phases = clamp(Math.round(asCount(raw.phases, 3)), PLAN_LIMITS.minPhases, PLAN_LIMITS.maxPhases);

  const rows = Array.isArray(tasks) ? tasks.filter((t) => t && typeof t === 'object' && typeof t.id === 'string') : [];
  const active = rows.filter((t) => t.status === 'todo' || t.status === 'in_progress' || t.status === 'blocked');
  const backlog = rows.filter((t) => t.status === 'todo' || t.status === 'blocked');
  const targetTasks = clamp(
    Math.round(asCount(raw.targetTasks, active.length || 1)),
    PLAN_LIMITS.minTargetTasks,
    PLAN_LIMITS.maxTargetTasks
  );

  const validCompleted = rows.filter(
    (t) => t.status === 'done' && day(t.completedAt) && day(t.createdAt) && Number(t.completedAt) >= Number(t.createdAt) && Number(t.completedAt) <= at
  );
  const recent = validCompleted.filter((t) => at - Number(t.completedAt) <= 28 * DAY);
  const pacePerWeek = recent.length > 0 ? round(recent.length / 4, 2) : null;

  const phaseList = [];
  let previousCumulative = 0;
  for (let i = 0; i < phases; i++) {
    const cumulative = i === phases - 1 ? targetTasks : Math.max(previousCumulative + 1, Math.round((targetTasks * (i + 1)) / phases));
    phaseList.push({
      id: 'phase-' + (i + 1),
      index: i + 1,
      name: 'Phase ' + (i + 1),
      startsAt: at + Math.round((horizonDays * i * DAY) / phases),
      dueAt: at + Math.round((horizonDays * (i + 1) * DAY) / phases),
      targetCumulative: Math.min(targetTasks, cumulative),
      targetThisPhase: Math.min(targetTasks, cumulative) - previousCumulative,
    });
    previousCumulative = Math.min(targetTasks, cumulative);
  }

  return {
    engineVersion: PLAN_ENGINE_VERSION,
    planId: typeof raw.planId === 'string' && raw.planId ? raw.planId.slice(0, 64) : 'plan-' + Math.abs(hash(String(title) + at)).toString(36),
    revision: Number(raw.revision) > 0 ? Math.round(Number(raw.revision)) : 1,
    state: 'active',
    title,
    objective,
    createdAt: at,
    horizonDays,
    endsAt: at + horizonDays * DAY,
    targetTasks,
    phases: phaseList,
    baseline: {
      active: active.length,
      backlog: backlog.length,
      blocked: active.filter((t) => t.status === 'blocked').length,
      overdue: active.filter((t) => day(t.dueAt) !== null && Number(t.dueAt) < at).length,
      undated: active.filter((t) => day(t.dueAt) === null).length,
      pacePerWeek,
      // The plan's target is checked against the work that existed when it was
      // written, so a plan cannot look good because the list shrank for another
      // reason.
      observedAt: at,
    },
    limits: [
      'Progress counts tasks completed after the plan started; it cannot judge whether they were the right tasks.',
      'The plan cannot see work that was never in this task list, or work removed from it.',
      pacePerWeek === null ? 'No completion pace was measurable when this plan was written, so no finish date is projected.' : 'The projected finish uses the pace observed when the plan was written.',
    ],
  };
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}

// ---------------------------------------------------------------------------
// Measuring a plan against what actually happened.
// ---------------------------------------------------------------------------

export function evaluatePlan(plan, tasks, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const rows = Array.isArray(tasks) ? tasks.filter((t) => t && typeof t === 'object' && typeof t.id === 'string') : [];
  const startedAt = Number(plan.createdAt);
  const completed = rows.filter(
    (t) =>
      t.status === 'done' &&
      day(t.completedAt) &&
      Number(t.completedAt) >= startedAt &&
      Number(t.completedAt) <= at
  );
  const actual = completed.length;
  const active = rows.filter((t) => t.status === 'todo' || t.status === 'in_progress' || t.status === 'blocked');
  const backlogNow = rows.filter((t) => t.status === 'todo' || t.status === 'blocked').length;

  const phases = plan.phases || [];
  const current = phases.find((p) => Number(p.dueAt) >= at) || phases[phases.length - 1];
  const previous = current ? phases[phases.indexOf(current) - 1] : null;
  const windowStart = previous ? Number(previous.dueAt) : startedAt;
  const windowTarget = previous ? Number(previous.targetCumulative) : 0;
  const span = current ? Math.max(1, Number(current.dueAt) - windowStart) : 1;
  const fraction = clamp((at - windowStart) / span, 0, 1);
  const expected = current ? round(windowTarget + (Number(current.targetCumulative) - windowTarget) * fraction, 2) : 0;
  const tolerance = current ? Math.max(PLAN_LIMITS.minTolerance, round(Number(current.targetCumulative) * PLAN_LIMITS.toleranceShare, 2)) : PLAN_LIMITS.minTolerance;
  const deviation = round(actual - expected, 2);

  let status;
  if (actual >= plan.targetTasks) status = 'complete';
  else if (deviation > tolerance) status = 'ahead';
  else if (deviation < -tolerance) status = 'behind';
  else status = 'on_track';

  const pace = plan.baseline && Number(plan.baseline.pacePerWeek) > 0 ? Number(plan.baseline.pacePerWeek) : null;
  const remaining = Math.max(0, plan.targetTasks - actual);
  const weeksRemaining = pace === null ? null : round(remaining / pace, 2);
  const projectedFinish = weeksRemaining === null ? null : at + weeksRemaining * 7 * DAY;
  const daysLeft = Math.round((Number(plan.endsAt) - at) / DAY);
  // A plan end is a date, not an instant: a projection that lands inside that day
  // is on time. Without the grace, a projection of exactly two weeks against a
  // fourteen-day plan flips to "late" because of a few milliseconds of clock.
  const onTime = projectedFinish === null ? null : projectedFinish <= Number(plan.endsAt) + DAY;

  const phaseStates = phases.map((p) => {
    const met = actual >= Number(p.targetCumulative);
    const past = Number(p.dueAt) < at;
    const isCurrent = current && p.id === current.id;
    return {
      id: p.id,
      name: p.name,
      dueAt: Number(p.dueAt),
      targetCumulative: Number(p.targetCumulative),
      achieved: Math.min(actual, Number(p.targetCumulative)),
      progress: Number(p.targetCumulative) ? round(Math.min(1, actual / Number(p.targetCumulative)), 3) : 0,
      state: met ? 'met' : past ? 'missed' : isCurrent ? 'current' : 'upcoming',
    };
  });

  return {
    planId: plan.planId,
    title: plan.title,
    evaluatedAt: at,
    startedAt,
    endsAt: Number(plan.endsAt),
    targetTasks: Number(plan.targetTasks),
    actual,
    expected,
    deviation,
    tolerance,
    status,
    currentPhase: current ? { id: current.id, name: current.name, dueAt: Number(current.dueAt), targetCumulative: Number(current.targetCumulative) } : null,
    remaining,
    pacePerWeek: pace,
    weeksRemaining,
    projectedFinish,
    daysLeft,
    onTime,
    backlogNow,
    activeNow: active.length,
    phases: phaseStates,
    statement:
      'Progress counts completed tasks since the plan started. The expected line is the plan interpolated to now, so a deviation is measured against the schedule the plan set for itself, not against a target chosen afterwards.',
  };
}

// ---------------------------------------------------------------------------
// Corrective actions. Each one names the arithmetic that produced it.
// ---------------------------------------------------------------------------

export function correctiveActions(evaluation, forecast) {
  const actions = [];
  const push = (code, severity, title, detail, basedOn) => actions.push({ code, severity, title, detail, basedOn });

  const shortfall = round(evaluation.expected - evaluation.actual, 2);
  if (evaluation.status === 'behind' && evaluation.currentPhase) {
    const daysLeft = Math.max(0, Math.round((evaluation.currentPhase.dueAt - evaluation.evaluatedAt) / DAY));
    push(
      'behind_schedule',
      'high',
      'The plan is behind the schedule it set',
      `${countOf(evaluation.actual, 'task', 'tasks')} completed against ${evaluation.expected} expected by now, a shortfall of ${countOf(shortfall, 'task', 'tasks')} with ${countOf(daysLeft, 'day', 'days')} left in ${evaluation.currentPhase.name}. Either move the phase date or cut its target by ${shortfall}.`,
      [`actual ${evaluation.actual}`, `expected ${evaluation.expected}`, `tolerance ${evaluation.tolerance}`]
    );
  }
  if (evaluation.onTime === false) {
    push(
      'will_miss_end',
      'high',
      'At the observed pace the plan will not finish on its end date',
      `${countOf(evaluation.remaining, 'task', 'tasks')} ${verb(evaluation.remaining, 'remains', 'remain')} at ${evaluation.pacePerWeek} per week, which projects ${new Date(evaluation.projectedFinish).toISOString().slice(0, 10)} against a plan end of ${new Date(evaluation.endsAt).toISOString().slice(0, 10)}.`,
      [`remaining ${evaluation.remaining}`, `pace ${evaluation.pacePerWeek}`, `days left ${evaluation.daysLeft}`]
    );
  }
  if (evaluation.pacePerWeek === null) {
    push(
      'no_pace',
      'medium',
      'No finish date can be projected',
      'The plan was written without a measurable completion pace, so progress can be counted but not projected. Record a pace or re-plan once completions exist.',
      ['baseline pace is null']
    );
  }
  const missed = evaluation.phases.filter((p) => p.state === 'missed');
  if (missed.length) {
    push(
      'missed_phases',
      'medium',
      `${countOf(missed.length, 'phase', 'phases')} passed their date without reaching the target`,
      missed.map((p) => `${p.name}: ${p.achieved} of ${p.targetCumulative}`).join('; ') + '. Fold the shortfall into the next phase rather than leaving it behind.',
      missed.map((p) => `${p.name} ${p.achieved}/${p.targetCumulative}`)
    );
  }
  if (evaluation.status === 'complete') {
    push('complete', 'info', 'The plan reached its target', `${evaluation.actual} of ${countOf(evaluation.targetTasks, 'task', 'tasks')} completed. Close the plan or raise its target deliberately.`, [`actual ${evaluation.actual}`]);
  }
  if (evaluation.status === 'ahead') {
    push('ahead', 'info', 'The plan is ahead of schedule', `${evaluation.actual} completed against ${evaluation.expected} expected. Check that the work still matches the objective before adding scope.`, [`deviation ${evaluation.deviation}`]);
  }
  if (forecast && Array.isArray(forecast.patterns)) {
    const slowdown = forecast.patterns.find((p) => p.code === 'throughput_slowdown');
    if (slowdown) push('throughput_slowdown', 'medium', 'Completion pace has dropped below its recent average', slowdown.evidence + '. A plan built on the older pace will finish late unless the cause is addressed.', [slowdown.evidence]);
    const pileup = forecast.patterns.find((p) => p.code === 'deadline_pileup');
    if (pileup) push('deadline_pileup', 'medium', 'Several deadlines land in the same few days', pileup.evidence + '. Stagger the plan phases around that window rather than into it.', [pileup.evidence]);
  }
  const order = { high: 0, medium: 1, info: 2 };
  return actions.sort((a, b) => order[a.severity] - order[b.severity] || a.code.localeCompare(b.code));
}

export function planReport(plan, tasks, now, forecast) {
  const evaluation = evaluatePlan(plan, tasks, now);
  return { ...evaluation, actions: correctiveActions(evaluation, forecast) };
}
