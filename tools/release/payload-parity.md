# Which products can prove their app carries the page the site serves

The rule is one line and it is months old: **every app carries what its web version carries**. Until 2026-12-20 it
was enforced in four different shapes and written down nowhere, so the only way to answer "can this product serve
yesterday's page without anyone noticing" was to read fifteen workflows. This is that answer in one place.

Four shapes, in descending order of how much they protect a person who installs the app:

| shape | what it means | what it catches | what it cannot |
|---|---|---|---|
| **A. standing check** | a check runs on its own (push and/or a daily cron) and compares a *published* app against the *live* site | a package left behind after the site moved | nothing about the build; it is a measurement, it re-cuts nothing |
| **B. cut-time from the live page** | the APK is built from the page fetched at build time and carries that page's build stamp | cutting an app from a stale or wrong page | the app going stale *after* it was published |
| **C. cut-time from a pinned payload** | the APK is built from a payload release whose hashes are checked, not from the live page | shipping a payload other than the one the manifest names | whether that payload was itself cut from the current site - one step removed |
| **D. no web payload** | the product packages no page at all, declared in its own identity document | nothing to catch: there is no page for the app to be behind | - |

## The table

| product | shape | where it is decided |
|---|---|---|
| eon | **A** + B | `.github/workflows/parity.yml` in `aethongroup/eon` ("The app carries what the site carries", on push and the `17 3 * * *` cron), plus `.github/workflows/eon-checks.yml` here running the same script against a checkout; cut also reads the live page (`eon-android-build.yml`, `expect_stamp`) |
| alhayat-room | **A** + B | `tools/release/room-parity-check.mjs` and `.github/workflows/alhayat-room-parity.yml` (added 2026-12-20); its cut builds the package from the tree and stamps the label |
| datum-tv | **A** | `tools/release/datum-tv-parity-check.mjs` and `.github/workflows/datum-tv-parity.yml` (added 2026-12-20) |
| orion | B | `orion-android.yml` fetches `$SITE`, refuses a page with no build stamp ("the fetched page carries no build stamp, so the APK could not say which site build it holds") and writes `BUILD-STAMP.json` into the package |
| almahdy | B | `almahdy-android.yml`, "Stamp the store URL this run opens from its own site input"; `pageStamp` carried into the package |
| cortex, cortex-full | B | `cortex-android-build.yml` reads the page's own build meta (`stamp_of`) and holds the payload to it; `cortex-full` is the same workflow with `edition: full`, so it inherits the same guarantee |
| nur | B | `nur-android.yml` runs `publish-web-parity.sh nur-android --apk ...` before publishing |
| ident, ident-android-store, sentrix | B | `ident-android.yml` runs `web-parity.sh --own-page` and refuses to publish on unverified page parity; sentrix rides the same gate as a wrapper product |
| alhayat | B | `alhayat-android-publish.yml`: the page inside the APK must stamp `alhayat-web-<major>.<minor>.<patch>`, and the update pointer carries that stamp |
| lucid | C | `lucid-build-android.yml` runs `tree-parity.mjs --web ... --app ...`, "the android payload's web is not the served web, byte for byte" |
| prism | C | `prism-build-android.yml`: every hash comes from `prism-payload-manifest.json` inside the payload release, so a wrong payload fails instead of shipping |
| forge | C | `forge-android.yml` builds the page from FORGE's newest payload release, never from what the site serves now, and refuses an older payload |
| ferry | D | its version document says so: "FERRY packages no web page: the app is the payload, so there is no web build id for this package to be behind." |
| redline | D | the same sentence in its version document |
| stash | D | `assets/version.json` inside the published APK says `"web_build": "none"` and "STASH packages no web page: its assets are locales only" |
| hub | D | `datum-hub.yml`: "it is the one program built from source rather than wrapping a published page" |
| majlis-rooms | D (with an origin check at cut time) | no bundled page and no wrapper: `majlis-rooms-emulator.yml` builds it from a source bundle with "javac + d8 + aapt2 + apksigner, no Gradle", and the app talks to a live instance instead - the same file says "the script reads the certificate and the origin out of the shipped dex and refuses bytes that do not carry the host under measurement. The join requests are real requests through the deployed Worker's own API", and `majlis-rooms-release.yml` takes `host` as "The instance the release build opens". So there is no payload for the app to be behind; the risk it does have is an origin that is not the product's, which the emulator gate reads at cut time and nothing re-reads on a published APK |

## What a shape A check costs, and what it does not do

A shape A check downloads the published APK, reads the payload identity out of it, reads the live site, and compares.
It re-cuts nothing: a red is a reason to cut a new APK from the current tree, never a reason to republish an old
release. The two written on 2026-12-20 are `room-parity-check.mjs` (build label plus the capability rules the package
carries, because the room packages one inlined page and serves separate scripts, so its bytes cannot be equal) and
`datum-tv-parity-check.mjs` (version, exact `builtAt` and the counts both sides state, because the counts are a
content fact a label cannot fake).

Both follow the same rules, and a new one should too:

1. **Say what is compared, in the output, not only in the code.** "IN PARITY" is printed with the two labels and the
   number of rules that held.
2. **A thing neither side states is "not compared", never agreement.** Silence is not a pass.
3. **A side that could not be read is exit 3, COULD-NOT-RUN**, and is not evidence about the product.
4. **Prove the check both ways on real artifacts before trusting it**: the published build against the live site reads
   in parity, and an older published build against the same site reads drift. Both checks here were proved that way -
   the room's with 1.5.39 (in parity) and 1.5.38 (drift), datum-tv's with 1.0.4 (in parity) and 1.0.2 (drift).

## The gap this table exists to name

Only shape A survives the site moving after the app was published. Every other shape guarantees the moment of the cut
and nothing after it, so a product in shape B or C can serve yesterday's page the day after a deploy, and nothing will
say so until somebody installs it. If a product in B or C matters enough, it needs an A.
