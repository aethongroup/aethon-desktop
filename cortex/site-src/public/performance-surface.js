// CORTEX v5.162.38 — the performance surface: two periods, one sentence, and nothing when the data
// cannot carry a comparison.
//
// The adapter is deliberately thin, because the honesty of this release lives in the engine and in what
// the panel is allowed to draw. What it adds is the mapping the other panels already use (a decision this
// auditor recorded is the completion event; a request is a task row) and the rule that decides whether
// there is anything to show at all.
//
// When the engine refuses, the surface returns the sentence and no series: no bars, no numbers block, no
// percentage. A period with too few decisions is not a quiet trend, it is an absence of evidence, and a
// chart of it would be the one thing this surface must never draw.

import { comparePeriods, performanceStatement, PERFORMANCE_ENGINE_VERSION, PERFORMANCE_THRESHOLDS } from './performance-engine.js';
import { approvalRows } from './decision-surface.js';
import { decisionRows, relabel } from './risk-surface.js';
import { countOf } from './plural.js';

export const PERFORMANCE_SURFACE_VERSION = '1.0.0';

const weekLabel = (index) => (index === 0 ? 'this week' : index === 1 ? 'last week' : index + ' weeks ago');

/* "Up: 12 against 8" says nothing: up what, against what, over what period. This says all three, and takes
   the period from the comparison itself rather than from a constant. */
function headlineFor(c) {
  const period = countOf(c.current.weeks, 'week', 'weeks');
  if (c.verdict === 'flat') return `Flat: ${countOf(c.current.count, 'decision', 'decisions')} in the last ${period}, the same as the ${countOf(c.previous.weeks, 'week', 'weeks')} before`;
  const word = c.verdict === 'up' ? 'Up' : 'Down';
  return `${word} ${c.current.count} from ${c.previous.count} decisions in the last ${period}`;
}

/* The whole surface in one call. `bars` is empty unless the comparison is sufficient, and the panel is
   written to draw nothing when it is. */
export function performanceView(approvals, decisions, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const rows = [...approvalRows(approvals, at), ...decisionRows(decisions, at)];
  const comparison = comparePeriods(rows, at);
  const sufficient = comparison.sufficient === true;
  const statement = relabel(performanceStatement(comparison));
  return {
    engineVersion: comparison.engineVersion || PERFORMANCE_ENGINE_VERSION,
    surfaceVersion: PERFORMANCE_SURFACE_VERSION,
    generatedAt: at,
    sufficient,
    verdict: comparison.verdict,
    statement,
    /* At phone width the number is the headline and the sentence is the body: "Flat: 4 against 4" is
       what a person needs first, and the noise it was measured against is the sentence underneath. */
    /* The headline names its noun and its period, and the period comes from the comparison rather than a
       constant, so a different window cannot inherit these words and lie about it. */
    headline: sufficient ? headlineFor(comparison) : 'Not enough recorded decisions to compare.',
    detail: sufficient ? statement : '',
    change: comparison.change,
    noise: comparison.noise,
    current: comparison.current ? { ...comparison.current } : null,
    previous: comparison.previous ? { ...comparison.previous } : null,
    bars: sufficient
      ? comparison.buckets.map((b) => ({ label: weekLabel(b.index), count: b.count, startsAt: b.startsAt, endsAt: b.endsAt }))
      : [],
    limits: [
      'The only completion this page can observe is a decision you recorded here, so a period with few decisions says nothing about the queue or about other auditors.',
      'Counting noise is the square root of the two counts added together; a difference smaller than that is called flat rather than a trend.',
      'Nothing here says whether a decision was the right one, whether the requests behind it were comparable, or how much work arrived.',
    ],
    thresholds: { ...PERFORMANCE_THRESHOLDS },
    rowsSeen: rows.length,
  };
}

export { PERFORMANCE_ENGINE_VERSION, PERFORMANCE_THRESHOLDS };
