# Payload parity: what each app carries against what its site serves

Every wrapped app ships a copy of its own web page. When the copy is older than the site, the app and
the web look different and the person holding the phone sees it first. This table is the standing
record of that gap, measured from both artifacts rather than from a build log.

Measured 2026-12-08 between 12:07 and 12:08 EET. Method: the site's own `<meta name="build">` fetched
over the network, and the payload stamp read out of the published APK (`assets/**/index.html`, or
`assets/build.txt` once the parity gate is wired into that product).

| product | site | build the site serves | APK examined | payload inside that APK | gap | state |
| --- | --- | --- | --- | --- | --- | --- |
| IDENT (app.sentrix) | sentrix.aethongroup.workers.dev - a different surface, not the payload | `ident-console/e79cb6a/c466cf19116a`, 269,739 B, one file | ident-android-v2.2.29 | the app's own page, 19,075 B, plus app.js, catalog.js, i18n.js, ota.js, sentrix-open.js and engine.js (the offline executor, sha256 15d78275ba28ab2ec7ea65560b178b2dcdf09a86ab33ad2faab2b5634cd99a6d) | none: an app carries its own page, so there is no site build it has to equal | **closed as the wrong question** - IDENT is an app, not a wrapper. See the note under the table. |
| ORION | orion-2t5.pages.dev | `orion-web-v293`, 1,295,334 B | ORION-Android-0.5.3 | `orion-web-v290`, 1,292,361 B | 3 builds | open |
| CORTEX | omniverse-6av.pages.dev | `20261208095000`, 5,757 B | CORTEX-Android-5.16.9 | `20261208083647`, 24,342 B | 73 minutes | open |
| LUCID | lucid-aethon.pages.dev | `v774` as this table measured it at 12:07; the LUCID agent reports the site at v804 and the APK at v798 | not opened here | v798 per the LUCID agent | 6 builds by the LUCID agent's numbers; the site stamp this table read disagrees with theirs and has to be settled before the row can be closed | open, and the two readings disagree |
| PRISM | prism-axd.pages.dev | `v262`, 637,096 B | not opened | unknown | unknown | open |
| FORGE | aethonforge.pages.dev | `forge-v134`, 495,175 B | not opened | unknown | unknown | open |
| EON | aethon-eon.pages.dev | `0.83`, 25,417 B | not opened | unknown | unknown | open |
| Al-Mahdi | almahdy-store.pages.dev | no `<meta name="build">` at all | Almahdy 1.0.16 | pinned by the page's md5 instead of a stamp | a site with no stamp cannot be pinned, so the app can drift silently | open; its build already fails when the page md5 changes, which is the equivalent pin |

## IDENT is an app, not a wrapper

Every other row above is a wrapper: the APK bundles a snapshot of its site and the snapshot has to equal
what the site serves. IDENT is not that. Its payload is its own program - `index.html`, `app.js`,
`catalog.js`, `i18n.js`, `ota.js`, `sentrix-open.js` and `engine.js`, the LocalEngine that walks a graph
with no network - and the console at `sentrix.aethongroup.workers.dev` is a different surface for a
different place.

On 2026-12-08 the sync path was pointed at that payload anyway, and it deleted those modules because the
console's page is one self-contained file. Two APKs shipped without the offline engine, and the app a
person opened was the console rather than the app. The fix is a mode, not a product name: for an app
payload the gate checks that the package carries the page it says it carries and that every local file
that page references is present.

    sh tools/release/gate/web-parity.sh --own-page <payload-dir>

Wrappers keep the site modes above, unchanged.

## How a row gets closed

1. `sh tools/release/gate/web-parity.sh <site> <payload-dir> --sync` in that product's build, which
   writes `assets/build.txt` with the site, the build, the sha256 and the fetch time.
2. The product's build refuses to compile when `SITE` is set and the payload is not the site's build.
3. The publish step reads `assets/build.txt` back out of the finished APK and compares it with the site
   again, so a payload that drifted mid-build cannot be published either.
4. The row above is updated with the two stamps that the released APK reports.

A product whose site serves no build stamp is a defect in the site, not in this table: an unpinnable
site is how a bundle drifts.

## Re-measured 2026-12-14, 22:45-22:47 EET

Same method, current artifacts: the site's own build stamp fetched from the host, and the stamp read out
of the newest APK on each product's release lane (datum-dl `/version/<product>/android`, downloaded and
unzipped here - `assets/**/index.html` or `assets/build.txt`). The 2026-12-08 block above is left as it
was measured; this is the reading tonight, not a correction of it.

| product | site serves | site bytes | APK | payload inside it | payload bytes | state |
| --- | --- | --- | --- | --- | --- | --- |
| CORTEX | `vd19f94d` | 12,726 | cortex-android-v5.87.4 | `vd19f94d` | 12,726 | **parity** - same id, same size |
| LUCID | `vd97b057` | 67,768 | lucid-android-v1.10.45 | `vd97b057` | 67,768 | **parity** - same id, same size |
| PRISM | `v4ccd626` | 645,117 | prism-android-v1.0.129 | `v4ccd626` | 645,117 | **parity** - same id, same size |
| FORGE | `forge-vd387304` | 572,913 | forge-android-v1.0.42 | `vd387304` | 572,907 | parity in id, 6 B apart in size |
| EON | `187f824b` | 25,492 | eon-android-v1.12.24 | `1.12.24+86111028` | 25,500 | **not comparable**: the two surfaces stamp the same page differently, and the 8 B difference is exactly the length of the two stamp strings. Content parity is likely and unproven |
| ORION | `80f2ba51706d` | 1,505,796 | orion-android-v0.5.1 | `orion-web-v280` | 1,276,512 | **open**: different build, 229,284 B apart |
| Al-Mahdi | `t271-tracked-id` (`v8e55584`) | 385,484 | almahdy-android-v1.0.24 | `t270-shell-list`, pageMd5 `1720b29a…`, built 15:41Z | no page in the APK | **open, one tag behind**: the APK is a native app carrying `assets/build-identity.json`, not a wrapper, so the comparison is its recorded page tag against the site's - t270 against t271 |

Two things this reading changed:

- **Al-Mahdi is not a wrapper either.** Its APK carries no HTML at all: 135 entries, `classes.dex`,
  `res/`, and three JSON files - `build-identity.json`, `build-stamp.json`, `version.json`. Its page
  identity is `pageTag t270-shell-list` with `pageMd5 1720b29aed179caf250138888677e0f8`, and `pageId` is
  empty there while the site now publishes `id v8e55584`. So its row is the IDENT shape: compare the
  recorded page tag, not a bundled page.
- **EON's stamp is not one identifier on both surfaces.** The site carries `187f824b`; the page inside
  the APK carries `1.12.24+86111028`. Nothing can compare those, which is why this row cannot be closed
  by reading stamps - it needs one scheme on both, the way CORTEX, LUCID, PRISM and FORGE already have.

Unchanged by this measurement: a row closes when the gate runs in that product's build (step 1-4 above),
not when the numbers happen to agree on one night.

## 2026-12-21: a wrapper is not a snapshot, so its version cannot be compared to a moving page

Recorded from main, after the Al-Mahdi store moved three times in twenty minutes while an APK was being
built and verified against it, and the APK lane stopped rather than spend another run on the race.

An APK that wraps a URL is not a snapshot of the page: the page keeps changing after the package is cut,
and nothing in the package can follow it. So a rule that requires the app's version to equal the version
the site serves right now will always race a moving site - it is a rule that fails for the healthiest
possible reason, and the run it fails is a build nobody can finish.

What the check is actually protecting is narrower and worth stating plainly: **the app does not open a
page nobody checked.** That is an API-compatibility question, not a version-digit question. The honest fix,
when there is time for it, is for the wrapper to record the page build it was checked against - the
contract it was verified against, not a number that has to keep matching - and to refuse on an incompatible
contract. Until then the rule that works is the one main applied today: name the version the site holds,
freeze it, cut once against it, and only then let the site move again.
