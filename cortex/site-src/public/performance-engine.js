// CORTEX v5.162.38 — performance over the auditor's own record, and nothing beyond it.
//
// The question this module answers is narrow on purpose: how many decisions did this auditor record in
// the last four weeks, how many in the four before, and is the difference bigger than the noise that
// counting itself carries. It is pure: no DOM, no network, no clock of its own.
//
// Two rules it enforces rather than describes, because a trend line through two points is the easiest
// lie a dashboard can tell:
//
//   1. Below the floor, it refuses. Fewer than PERFORMANCE_THRESHOLDS.minPerPeriod decisions in either
//      period, or activity in fewer than minWeeksWithWork weeks of a period, and the answer is
//      "not enough to compare" with the counts that produced it - no direction, no bars, no percentage.
//   2. Above the floor, a difference smaller than the counting noise is called flat. Counting n events
//      carries a spread of about the square root of n, so two totals of 9 and 10 are not a rise; they are
//      the same number twice. The noise floor is printed with the verdict so a reader can see what the
//      word "up" is being measured against.
//
// What it cannot know: whether a recorded decision was the right one, whether the requests behind them
// were comparable, how much work arrived, or anything about decisions other auditors recorded. Those are
// stated on the surface, not smoothed over here.

import { countOf } from './plural.js';
export const PERFORMANCE_ENGINE_VERSION = '1.0.0';

const DAY = 86400000;
const WEEK = 7 * DAY;

export const PERFORMANCE_THRESHOLDS = Object.freeze({
  weeks: 8, // the window the surface shows, newest week first
  periodWeeks: 4, // each period compared
  minPerPeriod: 4, // fewer recorded decisions than this in a period: no comparison
  minWeeksWithWork: 2, // a period must have decisions in at least this many of its weeks
});

const round = (n, p = 2) => Math.round(n * 10 ** p) / 10 ** p;

/* One bucket per week, newest first. Bucket 0 is the seven days ending now, so no bucket is partial. */
export function weeklyCounts(rows, now, weeks = PERFORMANCE_THRESHOLDS.weeks) {
  const at = Number.isFinite(now) ? now : Date.now();
  const buckets = Array.from({ length: weeks }, (_, i) => ({
    index: i,
    startsAt: at - (i + 1) * WEEK,
    endsAt: at - i * WEEK,
    count: 0,
  }));
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== 'object') continue;
    const at2 = Number(r.completedAt);
    if (!Number.isFinite(at2) || at2 <= 0 || at2 > at) continue;
    const index = Math.floor((at - at2) / WEEK);
    if (index >= 0 && index < weeks) buckets[index].count++;
  }
  return buckets;
}

/* The two periods the surface compares, each with the count and with how many of its weeks saw any
   decision at all: a period with one decision in one week is not the same shape as four across four. */
export function periodTotals(rows, now) {
  const weeks = PERFORMANCE_THRESHOLDS.periodWeeks;
  const buckets = weeklyCounts(rows, now, weeks * 2);
  const summarise = (slice, offset) => {
    const count = slice.reduce((a, b) => a + b.count, 0);
    return {
      weeks: slice.length,
      count,
      weeksWithWork: slice.filter((b) => b.count > 0).length,
      startsAt: now - (offset + slice.length) * WEEK,
      endsAt: now - offset * WEEK,
      weekly: slice.map((b) => b.count),
    };
  };
  const current = summarise(buckets.slice(0, weeks), 0);
  const previous = summarise(buckets.slice(weeks, weeks * 2), weeks);
  return { current, previous, buckets };
}

/* The comparison, and the refusal. `verdict` is one of insufficient, flat, up, down - and insufficient is
   answered before any arithmetic that could look like a trend. */
export function comparePeriods(rows, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const { current, previous, buckets } = periodTotals(rows, at);
  const floor = PERFORMANCE_THRESHOLDS.minPerPeriod;
  const minWeeks = PERFORMANCE_THRESHOLDS.minWeeksWithWork;

  const base = {
    engineVersion: PERFORMANCE_ENGINE_VERSION,
    generatedAt: at,
    current,
    previous,
    buckets,
    floor,
    minWeeksWithWork: minWeeks,
  };

  if (current.count < floor || previous.count < floor) {
    const which = current.count < floor && previous.count < floor ? 'both periods' : current.count < floor ? 'the last four weeks' : 'the four weeks before';
    return {
      ...base,
      sufficient: false,
      verdict: 'insufficient',
      change: null,
      noise: null,
      reason: `${which} recorded fewer than ${countOf(floor, 'decision', 'decisions')} - ${current.count} in the last four weeks, ${previous.count} in the four before, against a floor of ${floor} each - so there is nothing to compare.`,
    };
  }
  if (current.weeksWithWork < minWeeks || previous.weeksWithWork < minWeeks) {
    const which = current.weeksWithWork < minWeeks && previous.weeksWithWork < minWeeks ? 'both periods' : current.weeksWithWork < minWeeks ? 'the last four weeks' : 'the four weeks before';
    return {
      ...base,
      sufficient: false,
      verdict: 'insufficient',
      change: null,
      noise: null,
      reason: `${which} recorded decisions in fewer than ${minWeeks} of their weeks (${current.weeksWithWork} and ${previous.weeksWithWork}), so the totals describe one burst rather than a period.`,
    };
  }

  const change = current.count - previous.count;
  /* Counting noise: the standard deviation of a count is about its square root, and comparing two counts
     carries the two spreads together. This is the floor the word "up" has to clear. */
  const noise = Math.max(1, Math.round(Math.sqrt(current.count + previous.count)));
  const verdict = Math.abs(change) < noise ? 'flat' : change > 0 ? 'up' : 'down';
  return {
    ...base,
    sufficient: true,
    verdict,
    change,
    noise,
    reason: null,
  };
}

/* The sentence a reader gets, derived from the same numbers the verdict came from. */
export function performanceStatement(comparison) {
  if (!comparison || comparison.verdict === 'insufficient') {
    return comparison && comparison.reason ? comparison.reason : 'Not enough recorded decisions to compare.';
  }
  const { current, previous, change, noise, verdict } = comparison;
  const base = `${countOf(current.count, 'decision', 'decisions')} in the last ${countOf(current.weeks, 'week', 'weeks')} against ${previous.count} in the previous ${previous.weeks}`;
  if (verdict === 'flat') return `${base}: a difference of ${Math.abs(change)}, inside the counting noise of plus or minus ${noise}, so this is flat.`;
  return `${base}: ${verdict} ${Math.abs(change)}, beyond the counting noise of plus or minus ${noise}.`;
}
