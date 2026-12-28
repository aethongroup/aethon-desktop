// CORTEX v5.162.37 — strategic planning on the approval queue.
//
// The v5.82 planning engine had no surface: public/plan-engine.js was in the tree, tested on its own
// (scripts/test-v582-plan.mjs) and imported by nothing. This is the adapter that gives it one, on the
// page people load, beside the decisions and the risk forecast.
//
// The mapping is the same one the risk surface states, and it has to be, or two panels would count two
// different things under the same word:
//
//   - an approval request is a task row, its expiry the due date;
//   - a decision this auditor recorded is a completion, because it is the only completion this page can
//     observe. A plan's progress therefore counts decisions recorded since the plan started, which is a
//     statement of intent per decision, not a vote and not a closed request.
//
// What a plan can and cannot measure is the engine's own limit text, relabelled and printed on the panel:
// it counts completions, it cannot judge whether they were the right work, and it cannot see work that was
// never in the list. Nothing here acts on a request.

import { buildPlan, planReport, PLAN_ENGINE_VERSION, PLAN_LIMITS } from './plan-engine.js';
import { approvalRows } from './decision-surface.js';
import { decisionRows, relabel } from './risk-surface.js';

import { countOf } from './plural.js';
export const PLAN_SURFACE_VERSION = '1.0.0';

const DAY = 86400000;
const PLAN_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/* The rows a plan is built and measured against: the queue this auditor can see, plus the decisions this
   auditor recorded. Same two feeds the other two panels read, so the three cannot disagree about what
   "a request" or "a recorded decision" means. */
export function planRows(approvals, decisions, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  return [...approvalRows(approvals, at), ...decisionRows(decisions, at)];
}

/* The form, turned into the engine's input, with the engine's own limits applied rather than a second
   copy of them. A missing number is a default; an unreadable one is refused, because a plan written from
   a typo is a schedule nobody agreed to. */
export function planInput(form) {
  const f = form && typeof form === 'object' ? form : {};
  const title = typeof f.title === 'string' ? f.title.trim() : '';
  if (title.length < 3) return { ok: false, error: 'plan_title_required' };
  if (title.length > 120) return { ok: false, error: 'plan_title_too_long' };
  const objective = typeof f.objective === 'string' ? f.objective.trim() : '';
  if (objective.length > 500) return { ok: false, error: 'plan_objective_too_long' };
  const num = (v, fallback, lo, hi) => {
    if (v === undefined || v === null || v === '') return fallback;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    const r = Math.round(n);
    if (r < lo || r > hi) return null;
    return r;
  };
  const horizonDays = num(f.horizonDays, 28, PLAN_LIMITS.minHorizonDays, PLAN_LIMITS.maxHorizonDays);
  if (horizonDays === null) return { ok: false, error: 'plan_horizon_out_of_range' };
  const phases = num(f.phases, 3, PLAN_LIMITS.minPhases, PLAN_LIMITS.maxPhases);
  if (phases === null) return { ok: false, error: 'plan_phases_out_of_range' };
  const targetTasks = num(f.targetTasks, undefined, PLAN_LIMITS.minTargetTasks, PLAN_LIMITS.maxTargetTasks);
  if (targetTasks === null) return { ok: false, error: 'plan_target_out_of_range' };
  const planId = typeof f.planId === 'string' && f.planId ? f.planId : undefined;
  if (planId !== undefined && !PLAN_ID_RE.test(planId)) return { ok: false, error: 'plan_id_invalid' };
  return { ok: true, input: { title, objective, horizonDays, phases, ...(targetTasks === undefined ? {} : { targetTasks }), ...(planId ? { planId } : {}) } };
}

export function buildPlanFrom(form, approvals, decisions, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const checked = planInput(form);
  if (!checked.ok) return { ok: false, error: checked.error };
  try {
    const plan = buildPlan(checked.input, planRows(approvals, decisions, at), at);
    return { ok: true, plan };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : 'plan_refused' };
  }
}

/* The record the server stores, in the shape the trail reads back. The server sets the actor and the
   time and ignores anything a client sends for them, exactly as it does for a decision. */
export function planRecord(plan, state) {
  const s = state === 'archived' ? 'archived' : 'active';
  return {
    planId: String(plan.planId),
    revision: Number(plan.revision) || 1,
    state: s,
    title: plan.title,
    objective: plan.objective,
    createdAt: Number(plan.createdAt),
    endsAt: Number(plan.endsAt),
    horizonDays: Number(plan.horizonDays),
    targetTasks: Number(plan.targetTasks),
    phases: (plan.phases || []).map((p) => ({
      id: p.id,
      index: p.index,
      name: p.name,
      startsAt: Number(p.startsAt),
      dueAt: Number(p.dueAt),
      targetCumulative: Number(p.targetCumulative),
      targetThisPhase: Number(p.targetThisPhase),
    })),
    baseline: plan.baseline,
    engineVersion: PLAN_ENGINE_VERSION,
    surfaceVersion: PLAN_SURFACE_VERSION,
  };
}

/* The same checks the server applies to a stored plan, so the portal can refuse an impossible record
   before it travels and a test can hold the two to one rule. */
export function validatePlanRecord(record) {
  const r = record && typeof record === 'object' ? record : {};
  if (!PLAN_ID_RE.test(String(r.planId || ''))) return { ok: false, error: 'plan_id_invalid' };
  if (!['active', 'archived'].includes(r.state)) return { ok: false, error: 'plan_state_invalid' };
  const title = typeof r.title === 'string' ? r.title.trim() : '';
  if (title.length < 3 || title.length > 120) return { ok: false, error: 'plan_title_required' };
  if (typeof r.objective === 'string' && r.objective.length > 500) return { ok: false, error: 'plan_objective_too_long' };
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (!int(Number(r.horizonDays), PLAN_LIMITS.minHorizonDays, PLAN_LIMITS.maxHorizonDays)) return { ok: false, error: 'plan_horizon_out_of_range' };
  if (!int(Number(r.targetTasks), PLAN_LIMITS.minTargetTasks, PLAN_LIMITS.maxTargetTasks)) return { ok: false, error: 'plan_target_out_of_range' };
  const phases = Array.isArray(r.phases) ? r.phases : [];
  if (phases.length < PLAN_LIMITS.minPhases || phases.length > PLAN_LIMITS.maxPhases) return { ok: false, error: 'plan_phases_out_of_range' };
  for (const p of phases) {
    if (!p || typeof p !== 'object') return { ok: false, error: 'plan_phase_invalid' };
    if (!int(Number(p.targetCumulative), 1, PLAN_LIMITS.maxTargetTasks)) return { ok: false, error: 'plan_phase_target_invalid' };
    if (!Number.isFinite(Number(p.dueAt)) || Number(p.dueAt) <= 0) return { ok: false, error: 'plan_phase_due_invalid' };
  }
  if (!Number.isFinite(Number(r.createdAt)) || Number(r.createdAt) <= 0) return { ok: false, error: 'plan_created_invalid' };
  if (!Number.isFinite(Number(r.endsAt)) || Number(r.endsAt) <= Number(r.createdAt)) return { ok: false, error: 'plan_ends_invalid' };
  return { ok: true };
}

/* The whole surface in one call: the plan's report against the rows this auditor can see, relabelled so
   a person reads about requests and recorded decisions, with the one sentence that says where the plan
   stands and the actions the engine derived from its own arithmetic. */
export function planView(plan, approvals, decisions, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  if (!plan) return { plan: null, headline: 'No plan has been written yet.', report: null, actions: [], limits: [] };
  const rows = planRows(approvals, decisions, at);
  const report = planReport(plan, rows, at);
  const actions = (report.actions || []).map((a) => ({ ...a, title: relabel(a.title), detail: relabel(a.detail), basedOn: (a.basedOn || []).map(relabel) }));
  const actual = report.actual;
  const target = report.targetTasks;
  /* A plan an hour old owes a fraction of a decision, and "0 recorded against 0.05 expected" reads as a bug even
     though it is honest arithmetic. Below one, the sentence says the thing a person needs - nothing is due yet -
     and the arithmetic stays in the detail line underneath. */
  const noneDueYet = !(Number(report.expected) >= 1);
  /* A count of decisions is whole; an expectation is not, but it is not precise to two decimals either.
     One decimal, and no trailing ".0": "7 recorded against 6.1 expected", not 6.05. */
  const expectedText = String(Math.round(Number(report.expected) * 10) / 10);
  const headline =
    report.status === 'complete'
      ? `The plan reached its target: ${actual} of ${target} recorded decisions.`
      : noneDueYet
        ? `Nothing is due yet on the schedule it set: ${countOf(actual, 'decision', 'decisions')} recorded so far.`
        : report.status === 'ahead'
          ? `Ahead of the schedule it set: ${actual} recorded against ${expectedText} expected.`
          : report.status === 'behind'
            ? `Behind the schedule it set: ${actual} recorded against ${expectedText} expected.`
            : `On the schedule it set: ${actual} recorded against ${expectedText} expected.`;
  return {
    plan: { ...plan, limits: (plan.limits || []).map(relabel) },
    engineVersion: PLAN_ENGINE_VERSION,
    surfaceVersion: PLAN_SURFACE_VERSION,
    headline,
    report: {
      ...report,
      statement: relabel(report.statement),
      phases: (report.phases || []).map((p) => ({ ...p })),
      actions: undefined,
    },
    actions,
    limits: (plan.limits || []).map(relabel),
    rowsSeen: rows.length,
  };
}

/* The newest record per plan is the current plan: the activity log only appends, so a revision is a new
   row and the history is free. Archived plans are kept and never shown as current. */
export function currentPlan(records) {
  const list = Array.isArray(records) ? records : [];
  const byId = new Map();
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const id = String(r.planId || '');
    if (!PLAN_ID_RE.test(id)) continue;
    const at = Number(r.recordedAt) || 0;
    const seen = byId.get(id);
    if (!seen || at > (Number(seen.recordedAt) || 0)) byId.set(id, r);
  }
  const newest = [...byId.values()].sort((a, b) => (Number(b.recordedAt) || 0) - (Number(a.recordedAt) || 0));
  return newest.find((r) => r.state !== 'archived') || null;
}

export { PLAN_ENGINE_VERSION, PLAN_LIMITS };
