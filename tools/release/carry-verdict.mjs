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

/* A ROUTE NOBODY ASKED IS NOT A ROUTE THAT DISAGREED.
   Measured 2026-12-28: prism/android carried a 1.0.156 reading for an hour while the router answered
   1.0.157, because the generation carried no /latest line for that route and so nothing read the edge.
   The note was true when it was taken and false ever after, and it sat in the one column a reader is
   supposed to trust. A route that was not asked belongs under "not measured this generation", which is a
   statement about this generation, not a claim about the release. Pure, so the planted case can hold it. */
export function carriedIsUnmeasured(route, askedRoutes) {
  return !askedRoutes.has(route);
}

/* A NOT-MEASURED NOTE IS CLEARED BY ASKING, exactly as a carried disagreement is - and it was not.
   Measured 2026-12-28: products.ident.platforms.web carried not_measured from 00:11:42.608Z through every
   generation since, with "the feed carried no /latest line for this route, so no generation asked the edge
   about it", while the edge answered /latest/ident/web with a 302 to the right zip and the generation DID
   ask that route - the carry pass runs before the edge is asked, so its set of asked routes is empty by
   construction. The drop pass below clears a carried disagreement; nothing cleared this. The note is only
   honest while the route was genuinely not asked. */
export function notMeasuredClears(row, askedRoutes, disagreedRoutes) {
  if (!row || !row.not_measured) return false;
  const route = row.not_measured.route;
  if (!route) return false;
  return askedRoutes.has(route) && !disagreedRoutes.has(route);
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
/* `sameBuildAsSite` BELONGS IN THIS LIST, AND ITS ABSENCE FROM IT FROZE THE FEED ON 2026-12-29.
   0635fb1 made the field conditional - it is written only for a row that would otherwise be called behind, so
   a row that comes LEVEL with its site correctly carries nothing - and this guard read that absence as a lost
   fact. Both callers refused: the release tools guard's dry generation and the page job, the second of them
   leaving the served document at its 05:37:18.939Z generation while every drift row, freshness check and
   router read waited on a generation that could not run.
   The distinction is the same one this list already draws for `behind`: the block is a measurement of the
   product's own site, and a generation that read the site decides it in both directions. Read, and the block
   is gone because the row caught up - a row claiming MORE. Not read, and the block is carried with the date
   it was measured, and a carried one past the limit still stops the run. */
export const COMPARISON_FIELDS = ['notComparable', 'behind', 'aheadOfSite', 'sameBuildAsSite'];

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

/* A CARRIED NOTE IS A MEASUREMENT, AND A MEASUREMENT KEEPS ITS OWN SHAPE.
 *
 * main, 2026-12-27: a carried row must not carry the tag fields in their live shape. `worker_tag` and
 * `feed_tag` at the top of a note are how this generator writes a comparison it took THIS generation, so a
 * carried note wearing the same two fields reads as today's pair to every reader - the page, the pins
 * workflow, and any script that asks a row what the two layers said. The pair moves under `measured`, with
 * the moment it was taken and the generation it was taken in, so a reader that wants today's comparison
 * finds nothing and knows to ask.
 *
 * And past CARRIED_REFUSAL_GENERATIONS the pair is not published at all. A note carried four generations is
 * no longer a fact about the product, it is a fact about this check - the run keeps re-printing an old
 * measurement while looking exactly like a run that measured. Measured 2026-12-27: the threshold had been
 * firing for two generations and nothing read it, because the only place it said so was a line in a run log.
 * A signal that fires and reaches nobody is a log line, so the refusal is a shape in the document, not a
 * sentence beside one.
 *
 * Pure, so the planted cases can hold both branches without a generation. */
export const CARRIED_REFUSAL_GENERATIONS = 3;

export function carriedNote(prevNote, ctx) {
  const { product, os, carriedCount, generated, previousGenerated = null, asked = false,
          limit = CARRIED_REFUSAL_GENERATIONS } = ctx || {};
  const route = `/latest/${product}/${os}`;
  /* The pair as it was measured. A note carried before this shape existed kept the two tags at the top;
     they are read from there once, and the note is rewritten under `measured` from then on. */
  const measured = (prevNote && prevNote.measured) || {
    worker_tag: (prevNote && prevNote.worker_tag) ?? null,
    feed_tag: (prevNote && prevNote.feed_tag) ?? null,
    measured_at: (prevNote && prevNote.first_seen) || null,
    generation: previousGenerated || null,
  };
  const lastMeasured = measured.measured_at || 'an unrecorded time';
  const reason = asked
    ? `Not measured now. The comparison was measured at ${lastMeasured} and has been carried forward ${carriedCount} generation(s) since; ${route} was read this generation and did not answer with a build. Nothing here says the two layers agree now.`
    : `Not measured now, and the route was NOT ASKED this generation: the feed carried no ${route} line for it, so nothing read the edge and nothing can say the edge was silent. The comparison was measured at ${lastMeasured} and carried forward ${carriedCount} generation(s).`;
  /* Everything the previous note carried except the live pair: seen_count, first_seen and the rest stay,
     because they are the note's own history and dropping them would make a carried note look like a fresh
     one to the next generation. */
  const { worker_tag, feed_tag, measured: _measured, unmeasured: _unmeasured, ...rest } = prevNote || {};
  if (carriedCount > limit) {
    return {
      publish: false,
      note: {
        ...rest,
        carried_forward: true,
        unmeasured: true,
        carried_count: carriedCount,
        carried_at: generated,
        carried_reason: reason,
        measured: null,
        note: `NOT MEASURED: this row carries no comparison in this generation, so nothing here says the router and the release list agree. It was last measured at ${lastMeasured}, when the router answered ${measured.worker_tag} and the release list resolved ${measured.feed_tag} - a pair ${carriedCount} generations old, which is why it is not published as one. ${reason}`,
      },
    };
  }
  return {
    publish: true,
    note: {
      ...rest,
      carried_forward: true,
      carried_count: carriedCount,
      carried_at: generated,
      carried_reason: reason,
      measured,
      note: `Not measured since ${lastMeasured}: the router answered ${measured.worker_tag} for ${route} and the release list resolved ${measured.feed_tag} when this was last measured. ${reason}`,
    },
  };
}
