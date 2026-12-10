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
export const RETIRED_TAG_FAMILIES = [
  { match: /^v\d+\.\d+\.\d+$/, why: 'the AETHON-branded desktop packages before the products were named' },
  { match: /^aethon(-hub)?-v/, why: 'the AETHON hub and desktop tags from before the DATUM rename' },
  { match: /^omniverse-desktop-v/, why: 'CORTEX desktop tags from before they were renamed cortex-desktop-v' },
  { match: /^(eon|lucid|forge|prism|ident|sentrix|nur|orion|cortex|almahdy|redline)-v\d/, why: 'bare product-v desktop tags from before the platform was part of the tag' }
];
