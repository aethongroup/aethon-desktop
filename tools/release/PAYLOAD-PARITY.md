# Payload parity: what each app carries against what its site serves

Every wrapped app ships a copy of its own web page. When the copy is older than the site, the app and
the web look different and the person holding the phone sees it first. This table is the standing
record of that gap, measured from both artifacts rather than from a build log.

Measured 2026-12-08 between 12:07 and 12:08 EET. Method: the site's own `<meta name="build">` fetched
over the network, and the payload stamp read out of the published APK (`assets/**/index.html`, or
`assets/build.txt` once the parity gate is wired into that product).

| product | site | build the site serves | APK examined | payload inside that APK | gap | state |
| --- | --- | --- | --- | --- | --- | --- |
| IDENT (app.sentrix) | sentrix.aethongroup.workers.dev | `ident-console/e79cb6a/c466cf19116a`, 269,739 B, one file | ident-android-v2.2.17 | no stamp at all: 19,075 B page plus app.js, i18n.js, engine.js, catalog.js, ota.js, sentrix-open.js | the APK carries a build the site stopped serving, and had no stamp to compare | gate wired (web-parity.sh in build.sh and in the publish verify); rebuild 2.2.18 / 2.2.19 bundles the live page |
| ORION | orion-2t5.pages.dev | `orion-web-v293`, 1,295,334 B | ORION-Android-0.5.3 | `orion-web-v290`, 1,292,361 B | 3 builds | open |
| CORTEX | omniverse-6av.pages.dev | `20261208095000`, 5,757 B | CORTEX-Android-5.16.9 | `20261208083647`, 24,342 B | 73 minutes | open |
| LUCID | lucid-aethon.pages.dev | `v774` as this table measured it at 12:07; the LUCID agent reports the site at v804 and the APK at v798 | not opened here | v798 per the LUCID agent | 6 builds by the LUCID agent's numbers; the site stamp this table read disagrees with theirs and has to be settled before the row can be closed | open, and the two readings disagree |
| PRISM | prism-axd.pages.dev | `v262`, 637,096 B | not opened | unknown | unknown | open |
| FORGE | aethonforge.pages.dev | `forge-v134`, 495,175 B | not opened | unknown | unknown | open |
| EON | aethon-eon.pages.dev | `0.83`, 25,417 B | not opened | unknown | unknown | open |
| Al-Mahdi | almahdy-store.pages.dev | no `<meta name="build">` at all | Almahdy 1.0.16 | pinned by the page's md5 instead of a stamp | a site with no stamp cannot be pinned, so the app can drift silently | open; its build already fails when the page md5 changes, which is the equivalent pin |

## How a row gets closed

1. `sh tools/release/gate/web-parity.sh <site> <payload-dir> --sync` in that product's build, which
   writes `assets/build.txt` with the site, the build, the sha256 and the fetch time.
2. The product's build refuses to compile when `SITE` is set and the payload is not the site's build.
3. The publish step reads `assets/build.txt` back out of the finished APK and compares it with the site
   again, so a payload that drifted mid-build cannot be published either.
4. The row above is updated with the two stamps that the released APK reports.

A product whose site serves no build stamp is a defect in the site, not in this table: an unpinnable
site is how a bundle drifts.
