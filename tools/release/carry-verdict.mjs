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
