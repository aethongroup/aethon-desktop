'use strict';
// Projection into the pipe contract the island lane defined:
//   {id, title, state: running|done|stopped|waiting, steps[], progress{value,max,label},
//    footer, notice, canStop}
// The confirm card has no place in that shape, so this adds `confirm` (and the
// inbound `action: decide`) rather than bolting answers onto the plan card.
const { t } = require('./strings');
const { orbFor } = require('./assets');

const CONTRACT_STATES = ['running', 'done', 'stopped', 'waiting'];

function contractState(agentState, lastResult) {
  if (agentState === 'running') return 'running';
  if (agentState === 'planning' || agentState === 'awaiting_approval' || agentState === 'awaiting_permission') return 'waiting';
  if (!lastResult) return 'idle';
  return lastResult.ok ? 'done' : 'stopped';
}

function project(agent, opts) {
  const o = opts || {};
  const lang = o.lang || 'ar';
  const plan = agent.currentPlan;
  const state = contractState(agent.state, agent.lastResult);
  const steps = plan ? plan.steps : [];
  const done = steps.filter((s) => s.status === 'done').length;
  const total = steps.length;
  const orb = orbFor(state);
  const payload = {
    v: 1,
    op: 'agent',
    event: 'agent',
    id: plan ? plan.planId : null,
    title: plan ? t('card.task.title', lang).replace('{instruction}', plan.instruction) : '',
    state,
    in_contract: CONTRACT_STATES.indexOf(state) >= 0,
    steps: steps.map((s, i) => ({
      n: i + 1,
      id: s.id,
      label: s.label_ar,
      detail: s.detail_ar || '',
      status: s.status,
      gated: Boolean(s.gated),
      summary: s.summary_ar || ''
    })),
    progress: { value: done, max: total, label: done + ' / ' + total },
    footer: t('card.foot', lang),
    notice: t(o.stopAnywhere ? 'card.notice.stop_anywhere_on' : 'card.notice.stop_anywhere_off', lang),
    canStop: state === 'running' || state === 'waiting',
    dir: 'rtl',
    orb: { state: orb.state, asset: orb.asset }
  };
  if (agent.pendingConfirm) payload.confirm = agent.pendingConfirm;
  return payload;
}

module.exports = { project, contractState, CONTRACT_STATES };
