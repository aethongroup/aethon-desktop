// The two pure decisions behind a disagreement note that is carried forward instead of re-measured.
//
// Kept in their own module so the planted cases can hold them without running a generation: importing
// derive-downloads.mjs runs it, and a test that needs the network to check a boolean is not a test anybody
// will run.
//
// Why this exists at all: on 2026-12-15 the router deploy was stopped by "ferry/linux-deb carried 150
// generations ... and the edge has not answered for /latest/ferry/linux-deb since", while a plain read of that
// route answered 302 to FERRY-0.1.13-amd64.deb. The carry loop runs before the edge is asked, so the set of
// answered routes it consulted was empty by construction: every carried note was blamed on the edge, including
// the ones nothing had asked about.

// A note is carried only when it was not re-measured this generation: the row already disagrees now, or the
// edge answered for the route and the note is replaced by the fresh comparison.
export function carryDisagreement(prevRow, nextRow, route, answeredRoutes) {
  if (!prevRow || !prevRow.disagreement || !nextRow) return false;
  if (nextRow.disagreement) return false;
  return !answeredRoutes.has(route);
}

/* A note carried past the threshold is one of two different facts, and only one of them is the edge's fault:
     - the edge was asked for the route this generation and did not answer with a build: a missing route;
     - the generation never asked, because the feed carried no /latest line for it: nothing read the edge, so
       nothing can say it was silent.
   Pure, so the planted case can hold it. */
export function classifyCarriedLong(entries, answeredRoutes) {
  const unanswered = [];
  const unasked = [];
  for (const e of entries || []) {
    (answeredRoutes.has(e.route) ? unanswered : unasked).push(e);
  }
  return { unanswered, unasked };
}

/* THE COMPARISON FIELDS ARE MEASUREMENTS, NOT FACTS ABOUT THE RELEASE.
   `notComparable`, `behind` and `aheadOfSite` say what the product's own site stated when a generation
   read it. A generation that could not read the site writes none of them, and on 2026-12-22 that dropped
   seven of them from the live feed - ident/{windows,linux,linux-deb,mac,mac-intel,android,web} - because
   the router's allowance was spent and every read answered 429. The feed-shrink guard refused the
   generation, which is right, and then offered two wrong ways out: re-walk the door that is refusing us,
   or publish a feed saying ident has no comparable shape. The shape exists; nobody looked.
   So the last published comparison is carried, and it says when it was measured. */
export const COMPARISON_FIELDS = ['notComparable', 'behind', 'aheadOfSite'];

export function carryComparison(prevField, siteDeclaredThisRun, fallbackMeasuredAt = null) {
  if (!prevField) return null;
  if (siteDeclaredThisRun) return null;   // the site was read: this generation decides, in both directions
  const carried = Number(prevField.carried_count) || 0;
  const lastMeasured = prevField.measuredAt || fallbackMeasuredAt || null;
  return {
    ...prevField,
    carried_forward: true,
    carried_count: carried + 1,
    measuredAt: lastMeasured,
    carried_reason: `Not measured now: this generation could not read the site's version, so the comparison `
      + `measured at ${lastMeasured || 'an unrecorded time'} is carried forward ${carried + 1} generation(s)`,
    note: `Not measured since ${lastMeasured || 'an unrecorded time'}: the product site could not be read, so `
      + `this is the last comparison taken, not today's`,
  };
}

/* A carried comparison with a date on it is honest. One carried past the limit is a measurement problem
   wearing a state, and the whole point of keeping it is that somebody notices: a row nobody has been able
   to measure for a day must stop the run rather than sit in the feed looking calm. */
export function staleComparisons(entries, nowMs, hours) {
  const limit = hours * 3600 * 1000;
  return (entries || []).filter((e) => {
    const t = Date.parse(e.lastMeasured || '');
    return !Number.isFinite(t) || (nowMs - t) > limit;
  });
}
