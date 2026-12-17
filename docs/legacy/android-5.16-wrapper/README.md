# The 5.16-era Android wrapper: reference only, ships nothing

This directory is the CORTEX Android wrapper as it stood around 5.16: its Java, its bundled web assets, and the
patch notes for what was done to it. Nothing here is built and nothing here is packaged. The APK's web layer is
pulled from the live site by the APK workflow (`.github/workflows/cortex-android-build.yml`, the step "The web
layer in this APK is today's live site"), into `cortex-android-src/app/src/main/assets`, and the real wrapper
source is `cortex-android-src/app/src/main/java/com/aethon/omniverse/`. Editing anything in this directory
changes no product.

## Why it moved here
It used to live at `cortex/site-src/zip-extras/android-app`, inside the site tree, where it looked like the
app's own source. On 2026-12-14 a sweep looking for `confirm()` found it, read `assets/app.js` as the bundle the
phone runs, and correctly refused to hand-patch it. The file it found is 685,710 bytes; the bundle the phone
actually runs is pulled from the site at build time and was 927,821 bytes that day, byte-identical inside the
published APK to what cortex-datum.pages.dev served.

## What the bundled copy is, dated
- Its `assets/index.html` is titled "AETHON OMNIVERSE", the product name from before the rename to CORTEX, and
  carries the old copy with it.
- It carries one language pack, `i18n/ar.json`. The live site carries 106.
- Its asset pins are bare counters, `app.js?v=30` and `app.css?v=29`. The current build writes
  `<counter>-<hash8>` pins from `cortex/site-src/build.mjs`.
- It carries no build id at all, so no version of the current site can be named by it.
- No commit in the reachable history of `cortex/site-src/public/app.js` has that file's hash or its size; the
  sizes there are 927,012 and 927,821. The file entered this repository on 2026-12-13, in a downloads change, as
  reference material rather than as something that had been shipped from here.

So it corresponds to no version of the current site: it is the pre-rename wrapper's own bundle, kept because the
patch notes beside it are the only account of how that wrapper worked.

## The check that keeps this from happening again
`cortex/site-src/tools/check-no-stale-app-tree.mjs` fails when any path in the site tree holds an
`assets/index.html` that the site does not serve. It runs in `cortex-stamp-invariant.yml`, which already runs on
every change to the site tree.
