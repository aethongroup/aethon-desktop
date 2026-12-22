// The /dl paths that are rules in the generated table. Everything else under /dl falls through to the
// catch-all, which is one Function invocation per click.
//
// WHY THIS LIST IS SHORT. A Pages _redirects is applied up to its hundredth entry and the rest is
// dropped in silence, measured three times on this project on 2026-12-13: the last applied rule was #99
// on a 232-rule table, #99 on a 461-rule table, and #96 of a 113-rule table (entry 100, with #97
// dropped). So the table cannot hold a rule per product and platform - the /dl family alone was 103
// rules - and holding a path here is a decision, not a default.
//
// WHY THESE. A path is held when a person was actually given it. That is the whole rule: six product
// downloads that appear in the record, plus the two ORION ISO parts, which are one release split under
// the 2 GiB a release asset may be. A click on any of them is answered by the table in one hop to the
// release asset, with no Function in the path, so it works when the Worker's daily allowance is spent -
// which is not hypothetical: the account used 130,629 of its 100,000 free requests on 8 Dec, and the
// Worker answered 429 to uncached requests again on 13 Dec.
//
// THESE RULES ARE NOT THE PAIR RULES. Since 2026-12-22 the table carries a /dl/* catch-all and no per-pair
// rule at all (EMIT_PAIR_RULES in derive-downloads.mjs, because a table that grows past its boundary drops
// its tail). The paths in this list are written anyway, from the row the feed serves, ahead of the
// catch-all - six rules that keep the promise above. That is the one thing the catch-all must not be
// allowed to cover, and downloads-page.yml now walks this whole list and fails on a hop to the Worker.
//
// ADDING ONE. Add the path here, in this file, and say in the commit which person was given the link.
// The generator holds a rule for every path in this list and the route watch fails when the table
// carries a /dl rule that is not in it, so a seventh cannot appear by accident - only by someone
// editing this list and reading this comment.
export const HELD_DL_PATHS = [
  'alhayat/android',
  'cortex/android',
  'lucid/android',
  'orion/android',
  'orion/windows',
  'stash/android',
  /* THE TWO ORION ISO PARTS ARE OUT, 2026-12-19. The standing order is that the ORION ISO stays unpublished, so
     both ISO releases were turned into drafts and the feed no longer carries either part - and a /dl rule for a
     download the feed does not offer is a link that answers with an asset the company has withdrawn. A held path
     is a promise that a click on it works; while the ISO is a draft there is nothing for it to work to.
     They come back in the same commit that puts the ISO back: a published ISO release, which is the owner's call,
     and the two lines above this comment restored with it. */
];

// Printed one per line so a workflow step can compare the table against the list without parsing it.
if (import.meta.url === `file://${process.argv[1]}`) {
  for (const p of HELD_DL_PATHS) console.log(p);
}
