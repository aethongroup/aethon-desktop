// Tag families that are history and will never get a route, kept out of worker.js on purpose.
//
// The AETHON-branded desktop packages (v1.5.0 .. v1.8.0) shipped before the products were named,
// nothing resolves those tags any more, and they carry real installers - so an orphan check has to
// know they are deliberate history rather than a package that lost its route. Listed by shape, not
// by date: a date-scoped exemption starts passing a new orphan the moment it is old enough.
//
// This file is imported by tools/release/derive-downloads.mjs and by nothing in the deployed router.
// It lived in worker.js until 2026-12-11, where the fetch handler never read it: wrangler's esbuild
// dropped the array from the bundle, and dl-worker-readback compared the bundle's string literals to
// worker.js and reported drift on every run. The list is a generator's data, so it lives with the
// generator, and worker.js stays a file whose every literal reaches the deployed script.
// Families that are built and released and have no route yet, by a decision rather than by history.
//
// The list above is the past: tags nothing will ever serve again. This one is the present: a product that
// ships today and is deliberately not listed, so the orphan check must not read its missing route as a bug
// and must not be quiet about it either - each entry is named in the generator's own output on every run.
//
// An entry leaves when the family gains a route. Adding a route is not a rebuild and not a re-release: the
// same artifact the entry names starts answering at /dl and /latest. Until then the package is reachable
// only from its own GitHub release.
export const UNROUTED_TAG_FAMILIES = [
  {
    /* Not a product family at all: a tag named after the workflow run that produced it. ci-build-49137802861
       and ci-build-49137312990 carry REDLINE 0.8.43's installers, which are published properly under
       aethongroup/redline-downloads v0.8.43 and routed from there - so these two are duplicates of a release
       that already answers, sitting in a repository no family reads. Nothing should serve a tag named after a
       run id. Measured 2026-12-15: two such releases, both uploaded 2026-12-13 between 17:00 and 17:05, and
       the real v0.8.43 published at 17:07:04 the same evening. When the publishing lane stops creating them,
       this entry leaves. */
    match: /^ci-build-\d+$/,
    why: 'CI build artifacts named after a workflow run: they carry REDLINE 0.8.43\'s installers, which are '
      + 'published and routed from aethongroup/redline-downloads v0.8.43, so these tags are duplicates rather '
      + 'than a product with no listing. Nothing should serve a tag named after a run id.'
  },
  {
    match: /^ferry-v/,
    why: 'FERRY is built and released; whether it is listed on the company site is his decision and has not '
      + 'been given. Written for ferry-v29ed374 carrying FERRY-v29ed374-linux-x86_64.AppImage and '
      + 'FERRY-29ed374.apk; when the family gains a route, this entry leaves.'
  }
];

export const RETIRED_TAG_FAMILIES = [
  { match: /^v\d+\.\d+\.\d+$/, why: 'the AETHON-branded desktop packages before the products were named' },
  { match: /^aethon(-hub)?-v/, why: 'the AETHON hub and desktop tags from before the DATUM rename' },
  { match: /^omniverse-desktop-v/, why: 'CORTEX desktop tags from before they were renamed cortex-desktop-v' },
  { match: /^(eon|lucid|forge|prism|ident|sentrix|nur|orion|cortex|almahdy|redline)-v\d/, why: 'bare product-v desktop tags from before the platform was part of the tag' }
];

/* Products whose releases live in another repository, declared with the reason they do.
 *
 * The router's family prefixes only reach releases in this repository. A product that publishes
 * elsewhere is served through the repository its family names, and its tags never appear in the release
 * list this check reads - so the release-classification check cannot see them at all, and a product
 * that moves to another repository answers 404 on artifacts that exist without anything here noticing.
 * That is exactly the shape of the 13 Dec stray in reverse: a release nothing could classify was
 * invisible to every route, and so is a whole product that releases from somewhere else.
 *
 * So the set is declared here rather than counted in a log line. Adding a product that releases from
 * another repository means writing it here with its reason; moving one back to this repository means
 * removing it. Either way someone writes the sentence, and the check fails until they do.
 *
 * tools/release/dl-worker-drift.mjs compares this list to the router's own table: a product in the
 * table with a repo: line that is not declared here fails, a declaration whose product no longer
 * carries a repo: line fails, and a declared repo that disagrees with the table fails.
 */
export const FOREIGN_REPO_PRODUCTS = [
  {
    product: 'redline',
    repo: 'aethongroup/redline-downloads',
    why: 'REDLINE builds Android in aethongroup/overdrive and publishes to aethongroup/redline-downloads, '
      + 'which is the repository its family prefix points at and where his download page and the app\'s own '
      + 'updater look. A redline-android-v* release cut in this repository matched no family prefix, so it '
      + 'was invisible to every route until the route watch redded on it (12 Dec 2026, removed 13 Dec).'
  },
  {
    product: 'majlis',
    repo: 'aethongroup/majlis-desktop',
    why: 'MAJLIS publishes from its own repository under a bare v-prefix (v1.1.0 onward), and the router '
      + 'names that repository on its majlis entry so its routes resolve there rather than against this one. '
      + 'Nothing in this repository classifies those releases, and until this line existed every run of the '
      + 'release-classification check failed with "majlis releases from aethongroup/majlis-desktop and is not '
      + 'declared in FOREIGN_REPO_PRODUCTS" - a red that named the real fact and could not be cleared by any '
      + 'product shipping, because the declaration was the thing missing. Written 2026-12-22, the day after '
      + 'the router claimed the family (2026-12-21).'
  }
];
