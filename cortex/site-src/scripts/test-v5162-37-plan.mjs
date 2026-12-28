// v5.162.37 — the planning surface, on its own and as the page wires it.
//
// The planning engine was in the tree and imported by nothing. What has to be proved here is the same
// pair of things the risk release had to prove: the mapping from the two feeds to the engine's rows is
// the one the panel states, and the page cannot do anything with a plan except record it. Plus the one
// thing specific to a plan: a revision is a new row, and the newest row per plan is the current one -
// an archived plan is kept and never shown as current.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  planInput, buildPlanFrom, planRecord, validatePlanRecord, planView, currentPlan, planRows,
  PLAN_SURFACE_VERSION, PLAN_ENGINE_VERSION, PLAN_LIMITS,
} from '../public/plan-surface.js';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const DAY = 86400000;
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const approval = (n, opts = {}) => ({
  id: uid(n),
  organizationName: opts.org || 'Org ' + n,
  reportLabel: opts.label || 'Report ' + n,
  approvedCount: 0,
  requiredApprovals: 2,
  status: 'todo',
  createdAt: NOW - (opts.createdDaysAgo ?? 10) * DAY,
  expiresAt: NOW + (opts.expiresInDays ?? 5) * DAY,
  lastVoteAt: null,
});
const decision = (n, daysAgo) => ({ id: uid(100 + n), recordedAt: NOW - daysAgo * DAY, subject: { kind: 'approval', id: uid(n), title: 'Report ' + n } });

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };

console.log('the form, and the engine limits');
ok('a title is required and an unreadable number is refused, not defaulted', () => {
  assert.equal(planInput({}).error, 'plan_title_required');
  assert.equal(planInput({ title: 'ab' }).error, 'plan_title_required');
  assert.equal(planInput({ title: 'Clear the backlog', horizonDays: 'soon' }).error, 'plan_horizon_out_of_range');
  assert.equal(planInput({ title: 'Clear the backlog', horizonDays: 3 }).error, 'plan_horizon_out_of_range');
  assert.equal(planInput({ title: 'Clear the backlog', phases: 9 }).error, 'plan_phases_out_of_range');
  assert.equal(planInput({ title: 'Clear the backlog', targetTasks: 0 }).error, 'plan_target_out_of_range');
  assert.equal(planInput({ title: 'Clear the backlog', planId: 'bad id!' }).error, 'plan_id_invalid');
  const good = planInput({ title: 'Clear the backlog', horizonDays: 28, phases: 4, targetTasks: 12 });
  assert.equal(good.ok, true);
  assert.equal(good.input.horizonDays, 28);
  assert.equal(good.input.phases, 4);
});
ok('the limits are the engine\'s own, not a second copy', () => {
  assert.equal(planInput({ title: 'Clear the backlog', horizonDays: PLAN_LIMITS.maxHorizonDays + 1 }).ok, false);
  assert.equal(planInput({ title: 'Clear the backlog', horizonDays: PLAN_LIMITS.maxHorizonDays }).ok, true);
});

console.log('the mapping');
ok('a plan is built from the queue and the decisions this auditor recorded', () => {
  const built = buildPlanFrom({ title: 'Clear the backlog', horizonDays: 28, targetTasks: 6, phases: 3 }, [approval(1), approval(2)], [decision(1, 3), decision(2, 9)], NOW);
  assert.equal(built.ok, true);
  assert.equal(built.plan.baseline.active, 2);
  assert.equal(built.plan.targetTasks, 6);
  assert.equal(built.plan.phases.length, 3);
  assert.equal(built.plan.baseline.pacePerWeek, 0.5, 'two recorded decisions in four weeks is half a week');
});
ok('progress counts decisions recorded after the plan started, and nothing before it', () => {
  const built = buildPlanFrom({ title: 'Clear the backlog', horizonDays: 28, targetTasks: 6, phases: 3 }, [approval(1)], [decision(1, 3), decision(2, 9)], NOW);
  const view = planView(built.plan, [approval(1)], [decision(1, 3), decision(2, 9)], NOW);
  assert.equal(view.report.actual, 0, 'both decisions predate the plan');
  const later = planView(built.plan, [approval(1)], [decision(1, 3), decision(2, 9), { id: uid(103), recordedAt: NOW + DAY, subject: { title: 'later' } }], NOW + 2 * DAY);
  assert.equal(later.report.actual, 1);
});
ok('an expired request is not work the plan can count, and a recorded decision is', () => {
  const rows = planRows([approval(1, { expiresInDays: -0.1 }), approval(2)], [], NOW);
  assert.equal(rows.filter((r) => r.status === 'todo').length, 1, 'only the open request is work');
  assert.equal(rows.length, 2, 'the expired one is still a row, mapped terminal');
});
ok('the view names the plan\'s state in one sentence a person can act on', () => {
  const built = buildPlanFrom({ title: 'Clear the backlog', horizonDays: 28, targetTasks: 6, phases: 3 }, [approval(1)], [], NOW);
  const view = planView(built.plan, [approval(1)], [], NOW);
  assert.match(view.headline, /^(On the schedule it set|Behind the schedule it set|Ahead of the schedule it set|The plan reached its target|Nothing is due yet on the schedule it set)/);
  assert.ok(view.report.statement.includes('recorded'), 'the statement must speak the surface\'s words');
  assert.ok(!/\btasks?\b/.test(view.headline), 'a task word reached the headline');
});
ok('an empty state is a sentence, not an empty panel', () => {
  const view = planView(null, [], [], NOW);
  assert.equal(view.plan, null);
  assert.equal(view.headline, 'No plan has been written yet.');
});

console.log('the record and its revisions');
ok('a plan record validates, and an impossible one names its field', () => {
  const built = buildPlanFrom({ title: 'Clear the backlog', horizonDays: 28, targetTasks: 6, phases: 3 }, [approval(1)], [], NOW);
  const record = planRecord(built.plan, 'active');
  assert.equal(validatePlanRecord(record).ok, true);
  assert.equal(record.state, 'active');
  assert.equal(validatePlanRecord({ ...record, planId: 'bad id' }).error, 'plan_id_invalid');
  assert.equal(validatePlanRecord({ ...record, state: 'running' }).error, 'plan_state_invalid');
  assert.equal(validatePlanRecord({ ...record, title: '' }).error, 'plan_title_required');
  assert.equal(validatePlanRecord({ ...record, horizonDays: 2 }).error, 'plan_horizon_out_of_range');
  assert.equal(validatePlanRecord({ ...record, targetTasks: 0 }).error, 'plan_target_out_of_range');
  assert.equal(validatePlanRecord({ ...record, phases: [] }).error, 'plan_phases_out_of_range');
  assert.equal(validatePlanRecord({ ...record, endsAt: record.createdAt }).error, 'plan_ends_invalid');
  assert.equal(validatePlanRecord({ ...record, phases: [{ targetCumulative: 0, dueAt: NOW }] }).error, 'plan_phase_target_invalid');
});
ok('the newest row per plan is the current plan, and an archived one is never current', () => {
  const base = { planId: 'plan-1', recordedAt: NOW - DAY, state: 'active' };
  assert.equal(currentPlan([base, { ...base, recordedAt: NOW, state: 'active' }]).recordedAt, NOW);
  assert.equal(currentPlan([base, { ...base, recordedAt: NOW, state: 'archived' }]), null);
  assert.equal(currentPlan([{ ...base, planId: 'bad id', recordedAt: NOW }]), null);
  assert.equal(currentPlan('not an array'), null);
  assert.equal(currentPlan([]), null);
});
ok('a revision is a new record, and the surface\'s versions travel with it', () => {
  const built = buildPlanFrom({ title: 'Clear the backlog', horizonDays: 28, targetTasks: 6, phases: 3 }, [approval(1)], [], NOW);
  const first = planRecord({ ...built.plan, revision: 1 }, 'active');
  const second = planRecord({ ...built.plan, revision: 2 }, 'archived');
  assert.equal(first.revision, 1);
  assert.equal(second.revision, 2);
  assert.equal(first.engineVersion, PLAN_ENGINE_VERSION);
  assert.equal(first.surfaceVersion, PLAN_SURFACE_VERSION);
  assert.equal(PLAN_SURFACE_VERSION, '1.0.0');
});

console.log('it cannot act, and the page only records');
ok('the module is inert', () => {
  const src = readFileSync(new URL('../public/plan-surface.js', import.meta.url), 'utf8');
  for (const forbidden of ['document', 'window', 'fetch(', 'localStorage', 'new Date(', 'XMLHttpRequest']) {
    assert.ok(!src.includes(forbidden), 'plan-surface.js must not use ' + forbidden);
  }
  const imports = [...src.matchAll(/^import[\s\S]*?from\s+'([^']+)'/gm)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ['./decision-surface.js', './plan-engine.js', './plural.js', './risk-surface.js']);
});
ok('the page writes a plan and never touches a request', () => {
  const portal = readFileSync(new URL('../public/auditor-portal.html', import.meta.url), 'utf8');
  assert.ok(portal.includes('id="planPanel"'));
  assert.ok(/id="planPanel" class="(?:[^"]*\s)?hide(?:\s[^"]*)?"/.test(portal), 'the plan panel must start hidden');
  const ids = portal.match(/for\(const id of \[[^\]]*\]\)\$\(id\)\.classList\.remove\('hide'\)/);
  assert.ok(ids && ids[0].includes("'planPanel'"), 'the plan panel is never revealed');
  assert.ok(portal.includes("call('/v1/auditor/plans')"), 'the plan must be read from its own route');
  assert.ok(portal.includes("call('/v1/auditor/plans','POST',record)"));
  const planBody = portal.slice(portal.indexOf('const writePlan='), portal.indexOf("$('refreshNotifications').onclick"));
  assert.ok(!/approvals\/'.*\/decision/.test(planBody), 'the plan panel must not reach the approval decision route');
  assert.ok(planBody.includes('validatePlanRecord(record)'), 'the client must refuse an impossible record before it travels');
});
ok('the worker serves the two plan routes and no task route', () => {
  const worker = readFileSync(new URL('../api-d1/cortex-worker.js', import.meta.url), 'utf8');
  assert.ok(worker.includes("path==='/v1/auditor/plans'"));
  assert.ok(worker.includes("action='plan_recorded'"));
  assert.ok(worker.includes('INSERT INTO cortex_auditor_activity'), 'plans live in the activity log');
  assert.ok(!worker.includes('/v1/auditor/tasks'), 'a task route reappeared');
  assert.ok(!/CREATE TABLE|ALTER TABLE/.test(worker), 'no schema change may ride along');
});

console.log(`v5.162.37 planning surface tests: ${checks} groups passed`);
