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
  { match: /^(eon|lucid|forge|prism|ident|sentrix|nur|orion|cortex|almahdy|redline)-v\d/, why: 'bare product-v desktop tags from before the platform was part of the tag' },
  // Pulled on 2026-12-11 at the owner's instruction, the hour the row was read rather than trusted.
  // alhayat-android-v2.5.0 carries an APK whose package is com.datum.alhayat, versionName 2.5,
  // versionCode 16 - a different identity from every other Al-Hayat package on the page, four minor
  // versions behind the desktop installer printed above it, and asking for RECORD_AUDIO and
  // FOREGROUND_SERVICE_MEDIA_PROJECTION. It was published outside every workflow, and the workflow that
  // could have reproduced it (alhayat-android-publish.yml) was deleted the same day, so no build from
  // source exists. A download button is a claim, and this one was false; the route is retired in
  // worker.js, this keeps the row out of the feed, and availability-reasons.json carries the sentence
  // a person reads instead. The release itself is untouched. The entry leaves when an Android build
  // from the current tree exists.
  { match: /^alhayat-android-v/, why: 'no build from source exists; the only APK under this family is com.datum.alhayat 2.5, published outside every workflow' }
];
