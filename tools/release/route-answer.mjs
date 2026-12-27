// The static /version body for one route.
//
// This lives in its own module because the same answer is computed twice - here, into a static file at
// generation time, and at request time by tools/release/datum-dl-worker/worker.js - and on 2026-12-23 the
// two were moved by different decisions four hours apart: the worker was told a retired product must answer
// its own last build, and this side was still answering retired with no version at all. A reader on the
// pages host and a reader on the worker host then got different answers to the same question. One function
// in one place is what lets one test hold the two authors to each other.
//
// The generator parameter is the provenance stamp the caller already computes; it is passed rather than
// imported so this module does not have to know how the generator identifies itself.

/* THE ROW MUST BE ABLE TO SAY HOW OLD IT IS, ON BOTH HOSTS.
 *
 * The worker answers /version/<product>/<os> with generated, staleAfter and stale, because it computes them at
 * request time (documentStaleness). The static file on the pages host carried generated and stopped there, so
 * on 2026-12-24 an installed app reading the host it actually asks (datum-dl.pages.dev, named in
 * check-update-card.mjs and in alhayat-room's app.js) got a row that could not say whether it was fresh, while
 * the same row on the router could. Any stale-refusal built on that row could never fire for a real install.
 *
 * It carries staleAfter and NOT stale. stale is a comparison against the clock of whoever is reading, and a
 * file written once would freeze the answer at generation time - `stale: false` on a row that went stale an
 * hour later is a false statement, and the null the worker uses for "unknown" reads as falsy to the consumer
 * that matters. A deadline is a fact that does not age; a verdict is not. The reader compares.
 */
/* The host that answers /dl and /version for a route the pages host does not serve. A retired row's
   successor is an object with absolute urls, identical on both hosts, so a reader never has to know which
   one answered. */
/* THE SUCCESSOR URLS NAME A HOST THAT ANSWERS, AND IT IS THIS ONE. Measured 2026-12-27 19:54 EET:
   aethon-dl.aethongroup.workers.dev resolves (104.21.66.22, 172.67.155.81), answers /version 200 and /dl 302.
   An earlier note in this file claimed the host had no DNS and moved the base to datum-dl.pages.dev; that was
   a confusion with aethon-dl.PAGES.dev, a different host that does not resolve, and the claim was wrong. The
   base stays here. What is true and worth knowing: /versions.json on this host answers 500 "error code: 1101"
   and /build-status.json answers 503, so the ROUTES on it are unwell even though the host answers - the
   document route is retired on the Worker hosts (see handle()) and the build-status source is its own red.
   The generator writes the same object (tools/release/route-answer.mjs) and route-answer-equal.test.mjs
   asserts the two are identical, so the base lives in both files and moves in one commit or not at all. */
const PUBLIC_BASE = 'https://aethon-dl.aethongroup.workers.dev';
/* The sentence both hosts put on a retired row. Duplicated in worker.js because the worker cannot import
   from tools/; route-answer-equal.test.mjs asserts the two are the same string, which is the check that
   catches the drift. */
export function retiredMessage(retiredOf) {
  return 'This product is retired and offers no download; ' + (retiredOf || 'its successor') + ' is the app that replaced it.';
}
export function routeAnswer(product, os, asset, reason, body, generated, generator = 'unknown', freshness = null) {
  const deadline = freshness && freshness.staleAfter ? { staleAfter: freshness.staleAfter } : {};
  /* A RETIRED PRODUCT'S THREE DOCUMENTS MUST BE UNABLE TO DISAGREE. main's decision, 2026-12-23 04:28:
     /dl keeps its 302 to the successor's file - the door is the one document that still points at a file,
     because that is the retirement instruction of 2026-12-19 and it is what a person clicks - while
     /version answers retired and carries no file, size, digest or url, and /sha256 answers nothing, because
     a retired product owns no file. The hybrid this replaces carried version 2.7.14 with the successor's
     1.5.141 file and digest while the sidecar still answered the old 2.7.14 digest: three documents that
     could only be read by an exception. The asset is still on the row for the door; it stops here. */
  if (body && body.retired_of) {
    /* AND IT STILL ANSWERS ITS OWN LAST BUILD. main's decision, 2026-12-23 07:30, amends the 04:28 sentence
       above: /dl hands out the successor's file and /sha256 answers nothing, because a retired product owns
       no download - but /version answers an INSTALLED CLIENT about itself, and the shipped 2.7.14 parses
       that answer. A retired row therefore names its own version and tag, and its file and digest only when
       the row still carries them (version_file, version_sha256), which is the same rule the worker follows.
       Measured 2026-12-23: without this the pages host answered state retired with no version while the
       worker host answered 2.6.25 for the same route, and route-watch redded the pair for 56 minutes. */
    const row = asset || {};
    /* ONE SCHEMA FOR A RETIRED ROW, SERVED BY BOTH HOSTS. main's decision, 2026-12-26 21:20: the worker
       answered this row with retired/retired_of/a successor OBJECT/source/stale/cross_check and the pages
       host answered it with state/available/a successor PATH STRING, so the same route had two shapes and
       no reader could hold both. The union below is the contract; the worker serves this same object and
       adds only what a request knows and a file cannot (source, stale, cross_check). The successor is an
       object on both sides, expanded here into absolute urls on the host that answers /dl and /version, so
       the two are the same fact addressed the same way. */
    const successor = {
      product: body.retired_of,
      download: `${PUBLIC_BASE}/dl/${body.retired_of}/${os}`,
      version: `${PUBLIC_BASE}/version/${body.retired_of}/${os}`,
    };
    return {
      product, os, state: 'retired', retired: true, available: false,
      retired_of: body.retired_of, successor,
      retired_message: retiredMessage(body.retired_of),
      ...(row.version ? { version: row.version } : {}),
      ...(row.tag ? { tag: row.tag } : {}),
      /* AND NO FILE AND NO DIGEST, EVEN WHEN THE ROW STILL CARRIES THEM. main's decision, 2026-12-23 15:30:
         the response was handing out "AlHayat-2.7.14.apk" and its sha256 for a row that is retired of
         alhayat-room, so a reader could download a file the route says does not exist. The row keeps
         version_file and version_sha256 because /dl's door is the one document that still points at a file -
         that is the retirement instruction - but the answer about a retired product carries neither. */
      ...(row.published ? { published: row.published } : {}),
      ...(reason ? { unavailable: reason } : {}),
      generated, generator, ...deadline
    };
  }
  if (Boolean(asset) === Boolean(reason)) return null;
  if (asset) return { product, os, ...asset, state: 'build', generated, generator, ...deadline };
  return {
    product, os, state: 'withheld', available: false,
    ...(reason ? { unavailable: reason } : {}),
    // A product with no build at all keeps the marker it has always carried: a consumer that reads
    // no_builds keeps working, and the per-platform reason sits beside it rather than replacing it.
    ...(body.no_builds ? { no_builds: body.no_builds } : {}),
    generated, generator, ...deadline
  };
}

