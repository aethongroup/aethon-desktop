// CORTEX v5.84 — the operations centre: one screen that composes the four panels and invents nothing.
//
// A screen that shows four other screens is the easiest place in this product to make a number up. So this
// engine computes nothing of its own. It calls the four panels' own surfaces and carries their own strings
// and their own counts, unchanged, each labelled with the panel it came from. If a row here says a thing,
// that panel says the same thing in the same words.
//
// The one string this module owns is the queue's summary line, and the queue panel prints it from the same
// function, so the two cannot drift apart.
//
// There is no aggregate, no score, no ranking and no colour that could read as a verdict. The centre is a
// table of contents with the panels' own sentences in it, and every row is a way to open its panel.

import { decisionSurface } from './decision-surface.js';
import { riskSurface } from './risk-surface.js';
import { planView, currentPlan } from './plan-surface.js';
import { performanceView } from './performance-surface.js';
import { countOf } from './plural.js';

export const OPERATIONS_ENGINE_VERSION = '1.0.0';

/* The queue's own number, in the queue panel's own words. Both the queue panel and the centre print this
   exact string. */
export function queueSummary(approvals) {
  const rows = Array.isArray(approvals) ? approvals : [];
  const open = rows.length;
  const dated = rows.filter((a) => Number(a && a.expiresAt) > 0).length;
  return `${countOf(open, 'open request', 'open requests')}, ${dated} with an expiry.`;
}

/* The centre, in one call. Every row carries the string its own panel shows and the number that panel
   already printed, so a test can compare them literally. */
export function operationsCentre(approvals, decisions, plans, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const queue = Array.isArray(approvals) ? approvals : [];
  const decided = Array.isArray(decisions) ? decisions : [];
  const written = Array.isArray(plans) ? plans : [];

  const decision = decisionSurface(queue, at);
  const risk = riskSurface(queue, decided, at);
  const plan = currentPlan(written);
  const planning = planView(plan, queue, decided, at);
  const trends = performanceView(queue, decided, at);

  const top = decision.decisions && decision.decisions[0] ? decision.decisions[0] : null;
  const score = top && top.priority && Number.isFinite(top.priority.score) ? top.priority.score : null;

  const rows = [
    {
      id: 'queue',
      panel: 'Queue',
      target: 'approvalPanel',
      text: queueSummary(queue),
      value: queue.length,
      unit: 'open requests',
    },
    {
      id: 'decisions',
      panel: 'Decide',
      target: 'decisionPanel',
      /* The decision panel's own top recommendation, in its own words. When it has none it says so in the
         same sentence the panel uses. */
      text: top
        ? `${top.title} - ${score} / 100`
        : decision.approvalsSeen
          ? 'No recommendation right now: nothing in the queue is close to its expiry, ageing, or concentrated in one organization.'
          : 'No pending request is visible to this account, so there is nothing to decide.',
      value: score,
      unit: 'priority, out of 100',
    },
    {
      id: 'risk',
      panel: 'Risk',
      target: 'riskPanel',
      text: risk.headline,
      value: risk.counts && Number.isFinite(risk.counts.requests) ? risk.counts.requests : null,
      unit: 'requests forecast',
    },
    {
      id: 'plan',
      panel: 'Plan',
      target: 'planPanel',
      text: planning.headline,
      value: planning.report && Number.isFinite(planning.report.actual) ? planning.report.actual : null,
      unit: 'recorded decisions',
    },
    {
      id: 'trends',
      panel: 'Trends',
      target: 'perfPanel',
      /* The trends panel's verdict, or its refusal sentence - the same string it prints either way. */
      text: trends.headline,
      value: trends.sufficient && trends.current ? trends.current.count : null,
      unit: 'recorded decisions, this period',
    },
  ];

  return {
    engineVersion: OPERATIONS_ENGINE_VERSION,
    generatedAt: at,
    rows,
    /* Nothing here is a summary of the four: it is the four, quoted. */
    statement:
      'Every line below is one of the panels on this page, in that panel\u2019s own words. This screen adds no number of its own, ranks nothing and decides nothing.',
    limits: ['Each line is a copy, taken when this page loaded. Open the panel for what is behind it.'],
  };
}
