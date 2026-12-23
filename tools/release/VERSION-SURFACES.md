# Where a product's version lives

Every surface that carries a product's version, and every precondition a gate imposes that is not a number.
Written on 2026-12-23 after four desktop cuts, because each product's set was discovered by a gate refusing a
release: FORGE's fifth surface was found by a deploy that refused with "version.json 1.0.57 vs build.json 1.0.58",
and IDENT's sixth kind of surface was found by a cut that refused with "CHANGELOG.md has no entry for 2.2.86".

A row here is what a release has to make agree. Cells marked **not measured** were not read on 2026-12-23 and are
not guesses - read them before cutting, and replace the cell with what the file says.

| product | surface | repo | what it carries | verified |
| --- | --- | --- | --- | --- |
| FORGE | `VERSION` | aethongroup/forge | the plain string the web deploy reads | yes |
| FORGE | `VERSION.json` | aethongroup/forge | `version` and `versionCode` (1.0.58 / 10058); the APK cut refuses when aethon-desktop's manifest disagrees | yes |
| FORGE | `public/version.json` | aethongroup/forge | the document the deploy publishes; compared to the derived `build.json` and refused when they differ | yes |
| FORGE | `forge-desk-src/package.json` | aethon-desktop | the desktop version; `forge-desktop2.yml` derives the cut from it and refuses unless the site serves the same number | yes |
| FORGE | `forge-android-src/AndroidManifest.xml` | aethon-desktop | `versionName` and `versionCode`, must equal `VERSION.json` | yes |
| FORGE | precondition | aethon-desktop | the desktop publishes from a built run after an installer run-check on those exact bytes (`expected_sha256`); it does not publish by rebuilding | yes |
| IDENT | `sentrix-desk-src/package.json` | aethon-desktop | the desktop version; `ident-desktop-release.yml` refuses unless this already says the version being cut | yes |
| IDENT | `sentrix-desk-src/CHANGELOG.md` | aethon-desktop | one entry per version, English // Arabic; the cut refuses without it ("has no entry for X") | yes |
| IDENT | release tag `ident-v<version>` | aethon-desktop | what the release publishes under | yes |
| IDENT | the site's `version.json` | not measured | IDENT's web version is a separate surface; read it before cutting | no |
| CORTEX | `cortex/desk-src/package.json` | aethon-desktop | the desktop version (5.162.21 on 2026-12-23) | yes |
| CORTEX | feed row `cortex/desktop` | datum-dl | what the updater reads; must equal package.json at cut time | yes |
| CORTEX | one workflow per cut (`omniverse-desktop*.yml`) | aethon-desktop | the cut names its own number; there is no version input | yes |
| CORTEX | `cortex-desktop-v5.87.3-r45` family | aethon-desktop | ABANDONED scheme (drafts, 2026-12-14). Do not reconcile it; retire it with a date where decisions are recorded | yes |
| PRISM | `prism/desk-src/package.json` | aethon-desktop | the desktop version (1.0.155) | yes |
| PRISM | feed row `prism/windows` (and linux, mac, android, web) | datum-dl | all at 1.0.155 on 2026-12-23 | yes |
| PRISM | release tag `prism-desktop-v<version>` | aethon-desktop | `prism-desktop-v1.0.155`, published 2026-12-22T07:13:58Z | yes |
| PRISM | `prism-build-desktop.yml` | aethon-desktop | takes a payload tag rather than a version | yes |
| Al-Hayat Room | `alhayat-room-desktop` version in the caller workflow | aethon-desktop | passed as the cut's `version` input | yes |
| Al-Hayat Room | `alhayat-room/app/apk.json` | aethon-desktop | the Android pointer; `check-apk-pointer.mjs` fails when it lags the served version by an hour | yes |
| Al-Hayat Room | the site's `version.json` | the room Worker | version / versionName / versionCode; the APK cut and the pointer check both read it | yes |

## The rule these rows serve

Per platform, not per product. A version names an artifact, and Windows and Android ship at different rates, so
forcing one number bumps the platform that did not change and puts a number on a build nobody made. What must hold
is narrower and stricter: **each platform's own surfaces agree with each other, and no cut goes backwards.** A
desktop one patch behind its own Android is not a defect; a desktop whose package.json disagrees with its own feed
row is.

## Why this file exists

Four cuts in one night, and two of them were refused for a surface nobody had listed. A gate that refuses with the
file and both values is not an obstacle - it is the only reason the surfaces are known at all. Writing them down
turns the next release from a search into a checklist.
