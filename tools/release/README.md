# Releases

## A staged version is cut in the same run, or the bump is reverted

A version number that exists in `package.json` and nowhere in the release list is worse than an old
one: it tells the next reader the work shipped. So when a version is bumped, that run either cuts the
release or puts the number back.

PRISM, 2026-12-07: `prism/desk-src/package.json` said 1.0.63 while the newest desktop release was
1.0.62 (Windows/Linux) and 1.0.61 (macOS). Nothing was broken - the desktop pulls its web from the
payload at build time, so a web change does not need a desktop rebuild - but the staged number sat in
the tree for hours and the download page is a promise. It was cut the same morning.

## A windowed read is not evidence about a full repository

A push run reads the release list windowed: it stops where the previous generation says to, which is
what keeps a run cheap. The rows, though, are resolved from the repository's own newest tags. So a
windowed run can print, correctly and misleadingly,

    redline/windows: kept 0.8.60 (redline-desktop-v0.8.60); the release list offered 0.8.44 (v0.8.44),
    published 2026-12-15T10:48:41Z, which is lower

and a reader takes from that "two answers to the same question" - the rows say 0.8.60, the list says
0.8.44, something is wrong. Nothing is. The list had not been read that far.

THE RULE: a windowed read must not be compared against rows resolved from the full repository. When a
line like the one above appears, the question it answers is "did this window cover the newest release",
not "do the rows and the list disagree". The way to settle it is one run with `full_release_list=true`,
which reads every page: if the line disappears, the window was short and nothing was wrong.

Measured 2026-12-25: push run 51783067735 printed it for all six REDLINE platforms (rows on
0.8.60/0.8.59/0.8.57/0.8.58, list offering 0.8.44, android 0.8.43), and full read 51784233905 printed
none of them. The same push run also failed the unclaimed-package guard, which was a real defect and is
now fixed in the router; the window line beside it was not, and chasing it as a defect costs a morning.

## The account is a user, not an org, so enumerate it with /users

`aethongroup` is a user account with ten public repos, not an organization. So `GET /orgs/aethongroup/repos`
answers 404, and a repo-listing tool that returns "the repositories accessible to the authenticated user"
returns yours instead of the account's - both read as "there is nothing there" rather than "wrong endpoint".
Enumerate with `GET /users/aethongroup/repos`. Code search is not affected: `org:aethongroup` and
`user:aethongroup` return the same hits. Measured 2026-12-25 while sweeping every repo for anything that reads
or prints the checksum path.

## One product wears one number - superseding "the streams are separate on purpose"

Until 2026-12-09 this file said the platform version streams were separate on purpose and that the
numbers were not expected to match. They are now. A person with the phone and the laptop compares them,
and three numbers for one product is a question they cannot answer without a changelog. IDENT shipped
2.2.23 on Android, 2.2.16 on macOS and 2.2.13 on Windows and Linux; LUCID 1.9.70 on Android against
1.9.48 everywhere else. Every button was honest about its own platform and the product was three
products wearing one name.

The rule:

- Every platform a product ships carries the same version, cut from one commit. A build is not done
  until they all carry that number, or the page says plainly which platform is behind and why.
- Android's two channels (store, updater) share the `versionName` and are told apart by `versionCode`.
  The store variant still keeps the updater compiled out - that is a code difference, not a number.
- The web family (`lucid-web-v816`) numbers a payload build, not the product, so it is not compared.
- Take the number to a new one for every platform rather than rebuilding the laggards at the number
  the leader already carries: 2.2.23 on Android is a specific build of a specific commit, and a
  desktop binary rebuilt from tonight's tree wearing 2.2.23 makes the number mean two things at once.
  A number that identifies a build is worth four releases.
- A versionName is half of an Android release. A phone compares versionCodes, so the next cut needs
  a versionName whose derived code (`major*10000 + minor*100 + patch`) clears the last code that
  actually went out - `tools/published-versioncode.txt`, written by the Android workflow on publish.
  1.12.8 is 11208 and clears 11207; a cut at 1.12.7 would have been 11207 and refused as a downgrade.
  `tools/check-versioncode.py` enforces both halves and `version-parity.mjs` prints the floor.
- `node tools/release/version-parity.mjs` (needs `GH_TOKEN`) reads the published releases with the
  download worker's own tag families and exits non-zero when one product's platforms disagree. The
  install map shows what a page says; this shows what shipped.

What is still not allowed: a staged number with no release behind it, and a platform that quietly
stops being built while the others move on.

## CORTEX: one product, one number, answered 2026-12-14

`cortex-android-build.yml` left a question open on 2026-12-09: is CORTEX Android the same shell as the
desktop product, or a genuinely different product that should be renamed instead? It is the same
product. The answer comes from the artifacts, not the name:

- **Both shells run the same page.** The desktop shell is Electron and loads `app://omniverse/index.html`
  from `cortex/desk-src/app`. The Android wrapper is a WebView and loads
  `https://appassets.androidplatform.net/index.html`, which is the live site pulled into `assets/` at
  build time by `tools/pull-live-web.sh`. One `index.html`, one `app.js`, one web product.
- **Both carry the same application id**, `com.aethon.omniverse`: `appId` in `cortex/desk-src/package.json`,
  `applicationId` in `cortex-android-src/app/build.gradle`.
- **CORTEX Full is not a second product.** It is the `full` flavor of that same `build.gradle`: same
  source, same site payload, plus the notification listener and an `applicationIdSuffix`. A flavor is an
  edition, not a product.

So the Android line took the desktop number rather than a rename: **CORTEX Android 5.87.2, versionCode
58702** (5*10000 + 87*100 + 2, above the 51625 the phone carried), cut on 2026-12-14.

**One number here means one product, not one binary.** 5.87.2 names the 13 December desktop builds
(Windows in `cortex-desktop-v5.87.2-r37`; Linux and macOS in `cortex-desktop-v5.87.2`) and the 14
December Android APK: same product, same web layer, two build dates. A matching number on the phone and
the laptop says the two devices are on one product; it does not say they are the same build, and nobody
should read it that way.

The rule above prefers taking the number to a new one for every platform over rebuilding the laggard at
the leader's number, so that one number means one build. That preference was not followed here, on
purpose: the desktop lanes were not being cut with it, and the point of this cut was that the phone and
the laptop read the same number. **Commitment: the next cut that moves the desktop takes a new number for
every platform, Android included.** That is what stops this from becoming the permanent arrangement.

## CORTEX: the dock over an open sheet - the finding, and the instrumentation that is live until it is fixed

2026-12-15. On the device the dock was drawn over the lower rows of an open settings sheet - the Microphone
row sat under it - while every render that can be run locally, at 411x731 and 360x640, normal and
faked-launcher, hid the page's own dock with `#root:has(.window:not(.min)) .os-dock` (app.css line 354).
The frame cannot say which selector matched, so the page now says it itself.

**The line is temporary. It ships in the site build named below, and the cut that fixes the dock removes it
rather than inheriting it.**

- Source: `cortex/site-src/src/windows.js`, in `openApp`, after the sheet is appended - source commit
  c8c470f, built with `node build.mjs` into `cortex/site-src/public/app.js` in commit 5cadb8b.
- Site build id: **v734c603** (`public/version.json`), deployed 2026-12-15 05:30Z. CORTEX Android 5.87.5
  packages it, so the line is inside that APK's web layer.
- It fires only when a sheet opens (a `.window.sheet`), once, 700ms after the append.
- What it prints, and nothing else: the sheet's own class list, the number of `.window` elements under
  `#root`, whether the sheet is inside `#root`, whether a `.os-dock` exists and its computed `display`, its
  parent's id or tag, whether `#root:has(.window:not(.min))` matches, `body[data-ui]`, whether `#root` is
  hidden, the sheet's ancestor chain (ids and class names), and the viewport size. No window titles, no
  sheet text, no account name, nothing a person typed.
- How to read it: `adb logcat -d -s CORTEX:I | grep dockdiag`. The Android shell forwards every console line
  (`MainActivity.onConsoleMessage`, tag `CORTEX`, prefix `console `), so the device gate's own logcat carries
  it. The open proof saves its logcat under `ev/*.logcat.txt` in the `cortex-open-proof-<edition>` artifact.
- What the fields decide: `rootHasWindow=no` means `:has` has nothing to match, so the open screen is not a
  `.window` under `#root`; `rootHasWindow=yes` with `dockDisplay=flex` means the rule matched and something
  later in the cascade wins; `dockPresent=no` means there is no page dock on that screen at all.

The padding rule at app.css ~1922 (`body[data-ui="phone"] .window.sheet .w-body`) stays as the last line of
defence for the page's own dock while this is open. Do not replace it with an inset until the line says what
is actually covering the sheet.

## :has() is a rule that silently does nothing on an old WebView - the fleet baseline

Measured 2026-12-15. A stylesheet drops any rule whose selector it cannot parse, so a rule written with
`:has()` is not degraded on a WebView older than Chrome 105 - it is absent, with no error anywhere but the
device's own console. CORTEX's dock was drawn across an open settings sheet for exactly that reason: the
open-proof emulator's console said "Failed to execute 'querySelector' on 'Document':
'#root:has(.window:not(.min))' is not a valid selector", while the same APK hid the dock on an emulator whose
WebView does parse it. No local render could see it, because every local browser supports :has().

The baseline the shared check is judged against, counted the same way in each tree:

| tree | :has() in stylesheets | :has() in inline `<style>` blocks |
| --- | --- | --- |
| cortex/site-src/public | 6 (replaced by body[data-win], 2026-12-15) | 0 |
| cortex/desk-src/app | 6 (was stale; re-synced to the site build, 2026-12-15) | 0 |
| eon-web | 11 | 0 |
| lucid-web | 6 (styles.css 3, redesign.css 3) | 1 html file |
| ident-web | 0 | 0 |

What a fix looks like, and what it must not be: replace the selector with a state the page writes itself - one
attribute, one writer, kept current by an observer - so the rule works on every WebView the product supports.
Do not add a media query, a bigger padding, or a native bridge for something that is page-drawn. CORTEX's
`syncWinState()` in `cortex/site-src/src/windows.js` writes `body[data-win]` and every rule that asked "is a
window open" reads it.

And the copy: `cortex/desk-src/app` is a hand-kept copy of the site tree, and it had gone stale in silence -
six dead rules and 109 files missing, including ones the page asks for. `tools/release/desk-copy.mjs` records
the build the copy was synced from (`cortex/desk-src/app/PAYLOAD-STAMP.json`) and the `desk-copy` job in
hygiene-checks.yml refuses a push whose shared content and site build disagree. Desktop-only files and
additive, translated locale cells the site has not filled are preserved. A changed translation in a cell that
both trees carry is still reported as a mismatch.

The CORTEX desktop tree has its own content ID and uses `cortex/desk-src/package.json` for its version.
`PAYLOAD-STAMP.json` records the source site's ID as `site_build`, not as a desktop carrier. The desktop
carriers are `app/index.html`, `app/sw.js` and `app/version.json`. `node tools/release/desk-copy.mjs . --sync`
syncs shared bytes and runs the common stamper; for a desk-only change, use
`node tools/release/stamp-build.mjs --src cortex/desk-src/app --version-from cortex/desk-src/package.json`.
Check the result with `python3 tools/release/build-id.py cortex --from-tree cortex/desk-src/app` and the
copy check. Move the three existing desktop baseline rows to that derived ID in the same change.

## The release is the truth; a workflow file is a claim

`.github/workflows/sentrix-desk-2213.yml` publishes tag `sentrix-v2.2.13` with assets named
`<product>-Setup.exe`. What actually exists is release `ident-v2.2.13`, carrying
`IDENT-Setup-2.2.13.exe`, `IDENT-Linux-x64-2.2.13.AppImage` and `IDENT-Linux-x64-2.2.13.deb`. The file
on disk did not produce that release. Copying it to cut 2.2.24 would have shipped the wrong tag and the
wrong asset names and looked completely normal while doing it.

Before copying a per-version workflow to cut a new version, diff what it claims against the release that
exists: the tag, the asset names, and the version inside the artifact. It is the same shape as a build
stamp that hashed four of the 127 files a build ships - a record that describes work it did not do.

## What a cut needs

Each product's workflows are parameterised: `payload_tag`, `tag`, `version` (and `publish` where the
workflow has it). No payload numbers live in a workflow file; every hash a build trusts comes from the
payload's own manifest at run time.

## Making a LUCID payload: the command that works, and the three traps

The APK, desktop and macOS builds all come from a payload release, so a payload that matches the
deployed site is the first step of any release, not a step to remember. The workflow
`LUCID payload from the repo trees` does it, and it refuses to run unless the repo's `lucid-web`
is the build the live site is serving.

The documented command in `make-payload.mjs` does not work on this repo as it stands. Three things
bite, all found on 2026-12-08 while making the payload for 1.9.49:

- **`products.json` points lucid's desktop tree at `apps/d`, which does not exist.** The shell is
  `lucid-desk-src`. Pass `--desktop lucid-desk-src` or the run fails with "the desktop tree has no
  main.js", which reads like a missing file rather than a wrong directory.
- **`lucid-desk-src/package.json` must equal `--version`.** A package at 1.9.48 makes a 1.9.49
  payload impossible: "the desktop package.json says 1.9.48, not 1.9.49". Bump the package first,
  in the same commit as the release, or the payload cannot be made at all.
- **A mirror of the live site cannot make a payload.** `web.required` includes `_worker.js`, which
  Cloudflare Pages does not serve (the site answers that path with index.html and a 200), so a
  scrape fails with "the web build has no _worker.js". The payload comes from `lucid-web` in this
  repo, which carries it and is byte-identical to the site for every file the site does serve.

### The payload tag is a counter, and the build inside it is not the same number

`lucide-payload-v784` carries web build `v785`: `make-payload` stamps a fresh build id when it
packs, so the tag cannot be the build id. Two numbers in one release, and guessing which is which
has cost hours before. The rule: **every payload release body names both**, the tag and the
`web_build` from its manifest.

### The payload is held to the site as it was when it was packed, not as it is now

The site deploys every few minutes, so a build-time comparison against the live site fails a correct
payload the moment the next deploy lands. A guard that cries wolf twice gets switched off, and then
there is no guard. So the payload records `site_build_at_pack` in its manifest, and the rules are:

- Pack time: the repo's `lucid-web` must not be older than the site; a tree newer than the site is a
  deploy in flight and only warns.
- Build time: the payload must not be older than the `site_build_at_pack` it records. That is the
  defect the guard exists for, and it fails.
- Build time, live site newer than the payload: expected, so it warns and the APK ships the shell it
  carries. The next payload picks up the newer site.

### A payload carries every file its package names

`products.json`'s `desktop.files` is the whole list of what a desktop payload carries, and the
payload's `package.json` is the file the build actually reads its builder config from. On 14 December
those two disagreed: the package names `deb.afterInstall` as `build/after-install.sh`, the list named
five flat files, and `make-payload.mjs` copied them with `copyFileSync`, which cannot create a
directory - so a nested entry could not have been added even if someone had written it down. The Linux
leg then died on `work/build/after-install.sh` (run 49274308013) and no desktop package could be cut
from that payload. Fixed in 59ad741e9: the list names `build/after-install.sh` and the two installer
icons, and the copy creates parent directories. Before adding a file to a package, add it here too.

**Correction to 59ad741e9's own message.** That commit says electron-builder skipped a missing
`afterInstall` silently and that "every .deb cut so far carried electron-builder's own postinst". The
second half is wrong, and the packaging lane disproved it by unpacking the published debs rather than
reading the config: FERRY 0.1.9 line 37 is `chmod 4755 "$f" || true`, LUCID 1.10.35 line 16 is
`chmod 4755 '/opt/LUCID/chrome-sandbox' || true`, FORGE 1.0.41 carries the same rule in words. The
shipped debs do set the helper. What failed was a build against a payload that did not carry a file,
and that is all this fix is about.

### The payload workflow owns the desktop package version

`lucid-desk-src/package.json` must equal the version being released or `make-payload` refuses. That
bump is the workflow's job, not a person's: a manual step means every APK waits on someone landing
one line, and the release that stalls at 3am is the one nobody is awake to unstick. The workflow
writes the bump, commits it as `automated: lucid-desk-src/package.json -> <version> for payload
<tag>`, pushes it, and **fails if the working tree is dirty** rather than committing on top of
someone else's half-finished edit. Do not "fix" this back into a manual step.


## The chain: a web tree cuts a payload, a payload cuts the APK

A pinned payload means every web release needs a fresh payload and a rebuild, and nobody remembers.
PRISM, 2026-12-08: its APK and desktop installers carried web build v216 with twelve complete
language packs while the site served v232 with sixty-two of ninety-six. Months of translation work
sat on the server and never reached the app, and the only reason anyone noticed was somebody reading
pack counts out of the asar.

So it is a chain with one entry point, not three habits:

- `release-payload.yml` is how a payload is cut, for any product with an entry in `products.json`. It
  reads the product's site, web tree, desktop shell and build-id regex from that file, refuses a tree
  older than the site, records `site_build_at_pack`, bumps the desktop package itself, and publishes.
- Each APK workflow refuses a payload that is not the **newest** one for its product. That is the
  same shape as the versionCode floor: the run fails rather than shipping something the product has
  already moved past.
- A site that has moved on since the payload was packed only warns. A newer site is expected; a
  payload older than the site it was packed against is the defect.

## Before a repository goes private, its pipeline moves onto a quota

Public repositories run Actions unmetered; private ones are metered, Windows counts double and macOS
counts ten times, and when the allowance runs out the builds stop with no obvious reason. A repository
flipped to private therefore moves its whole pipeline onto a quota silently. So before flipping one:
change its triggers to tag-only, stop running the full OS matrix on every push, and tell the owner.
`overdrive`, 2026-12-08: a floor of 100 runs and 292 wall-clock minutes in one day in a private repo.

### The emulator's Play Services cascade, counted rather than re-diagnosed

Google Play services on these emulators restarts itself, and when it dies the system kills every app that
depends on its font provider - our Capacitor app included. It has cost three gate runs across two builds on
2026-12-08: 47969510857 (8s after a clean display), 47972267540 (15s into the 360 pass, after which the gate
typed into the launcher's search box), 47991194240 (15s into the 360 pass; the harness detected it, relaunched
once, and the pass completed, which the run then reported as INFRASTRUCTURE rather than as a failure). The
logcat line is always "Killing <pid>:com.aethon.lucid ... depends on provider
com.google.android.gms/.fonts.provider in dying proc com.google.android.gms.persistent". Read it as the
environment, say so in the run's summary, and keep the count - if it starts landing on most runs the lever is a
different image, not a different gate.

### A readiness check must assert the app has left its opening screen

Not that pixels arrived. Every product here has an opening animation now, and the orb on LUCID's opening
screen is 129 KB at 412 and 28 KB at 360 - it passes any "did anything draw" threshold, so a gate that
waits for pixels starts tapping a screen that has no composer on it yet. Wait until the frame is several
times the opening frame (the gate uses three times, with a floor), and fail saying the app never left its
opening screen when it does not: that is a true statement about the run either way, which a false pass is
not. The check that works is the one that asks for the app's own furniture: LUCID's composer is 0.0% lit
inside its own rect on the opening screen and 18.7% at 412 / 28.6% at 360 on the home screen, so the gate
waits for the composer to appear in the rect the app reports for it. A size ratio is not a substitute - a
fast boot reaches the home screen before the first sample, and then the ratio can never be met, which is how
run 47989252734 failed a healthy pass on 2026-12-08. Measured after a gate typed into the launcher's search
box believing it had a composer.

### A payload tag is `lucide-payload-*`, and both spellings resolve

**The misspelling is deliberate: the product is LUCID, the tag is not.** `lucide-payload-` is the
convention for every new payload, and the tools read both spellings only because a drift once made a real
payload invisible. Changing `products.json` to `lucid-payload-` would not fix a typo - it would move every
future payload onto the legacy spelling the guards already treat as the exception. Read this section before
touching that string.

The convention in `make-payload.mjs` and in every historical tag is `lucide-payload-vNNN` - with the e.
The APK workflow's "newest payload" guard accepts both spellings, `^lucid(e)?-payload-v[0-9]+$`, on
purpose: LUCID also cut `lucid-payload-v788` and `-v789` to satisfy an earlier guard that tested the
no-e spelling, and narrowing the pattern would make those two unreachable. Do not narrow it. Use
`lucide-` for new tags.

Write that pattern as `lucid(e)?-`, not `luci(de)?-`. The second one reads like it accepts both
spellings and accepts neither: `(de)?` means "nothing" or "de", so it matches `luci-payload-v` and
`lucide-payload-v`, and `lucid-payload-v788` stays invisible. It shipped that way for part of a day,
and the workflow now asserts the pattern against both real spellings, and against a PRISM tag and a
tag with no `-v`, before it trusts it. A regex that guards a name has to be run against the names. A copy-pasteable wrong example is worse than no example: a typo in four
workflow descriptions cost a wasted release on 2026-12-08.

### A release is published when its assets read back

`gh release create` returning is not the same as the release being readable: LUCID's v788 build failed
with "the android payload is not the one the manifest names" and the same three files hashed correctly
minutes later, which is a read during the write. So the chain downloads every asset the manifest names
and holds each to the manifest's own hash, retrying for a minute, and fails if one still does not match.

## A release that published and a feed that says it did not

Third in the same family as the four-file stamp and the workflow that never produced its release: a
record describing work that did not happen, with every status green in between.

On 2026-12-09 EON's desktop published 1.12.8 and the download feed kept serving 1.12.7. A pin table
that did not exist, the generator and the worker were each blamed in turn. The answer was that
nothing had told the feed to rebuild: `downloads-page.yml` rebuilds on `release: published`, and
GitHub does not create a workflow run for an event a workflow raised with the default `GITHUB_TOKEN`,
so our own releases never fired it. The last rebuild was a manual dispatch, and two releases had
published after it.

The fix is `tools/release/ask-feed-rebuild.sh`, called by every publish path: it dispatches the
rebuild and fails the run if it cannot, so a publish cannot go green while the feed stays behind. The
daily 03:37 UTC cron remains the backstop. A new publishing workflow gets one line calling it.


## A tag is a promise about bytes, so the name carries both sides

Two rules, decided 2026-12-09, for every release path in the fleet.

**1. Bytes never change under an existing tag.** If the build changes, or the server half changes
under the same build, cut a NEW tag. Never replace an asset under a tag that already exists. A feed
that records hashes is worthless if an asset can move underneath its tag, and the download worker
refuses a reused tag precisely because every hash it recorded for that name would then be a lie.

The naming convention is `<product>-web-v<build>-s<server>`, with the server's leading `v` dropped
and "none" spelled out when the tree has no host files:

    build vf1764be + server v72227a6  ->  lucid-web-vf1764be-s72227a6
    build vf1764be + no host files    ->  lucid-web-vf1764be-snone

A caller that passes no server gets no tag at all: an incomplete pair cannot be named.
`webTag()` in `publish-web-release.mjs` already does this and its selftest drives all four shapes,
so a web publisher should call it rather than build a tag string by hand.

The replacement path is deleted, not guarded. A publish that finds its tag already carrying
different bytes refuses and tells the caller to cut a new tag; it does not overwrite.

Measured on 2026-12-09, the paths that still replace rather than re-cut: 93 `--clobber` arguments
across 54 workflow files - `eon-mac` (6), `eon-desk` (6), `prism-desk` (4), `sentrix-mac` (2),
`forge-mac` (2), `forge-desk` (2), and singles in `prism-web-release`, `prism-build-desktop`,
`prism-build-android`, `prism-apk`, `prism-android`, `omniverse-*`, `wrapper-console-gate`,
`retired-eon-android` and `release-payload`. Each of those needs the clobber removed and the new tag
cut on a change, not a guard added in front of the clobber. `prism-build-desktop.yml` also builds
its web tag by hand as `prism-web-v${N}`, with no server side in the name.

**2. A release step authenticates with `RELEASE_TOKEN`.** A repository secret holding the token the
lane already pushes with, exported as `GH_TOKEN` only on the release create/upload steps. Never
print it, never pass it between agents.

The reason this rule was proposed - that the default workflow token is refused even when the
workflow declares `contents: write` - did not survive measurement on 2026-12-09. Run 48356668762
created a draft release in `aethon-desktop` with `${{ github.token }}` and `permissions: contents:
write`, got release id 475536063, deleted it, and left no tag behind. What does fail with
`Resource not accessible by integration` is the same token with **read** scope: the repository
default is `read` (`default_workflow_permissions: read` in both `aethon-desktop` and `orion-os`), so
a workflow that never declares `contents: write` gets a read token and cannot create a release, and
a *draft* release's asset cannot be read at all without write (measured in `orion-os`, runs
48354774579 and 48355035785). So the first fix is to declare the scope on the job that releases,
and `RELEASE_TOKEN` is for the cases a repository token cannot cover at all.

## What a tree carries, and where its build id comes from

`tools/release/BUILD-IDENTITY.md`. A committed tree carries a placeholder, `products.json` says
`stamped_in_tree: false` in the same commit, the id is derived from the bytes being built, and the
deploy refuses a source tree that carries a real id. Read it before changing a stamp.

## "The guard is in the path" means at the commit the run actually built

On 2026-12-10 the CORTEX lane re-uploaded `cortex-desktop-v5.87.0`'s two dmgs at 14:07:39Z, replacing
published bytes. The publisher that refuses exactly that had been wired into `cortex-desk-mac.yml`
minutes earlier (6a1fef27) - but the run that did the damage built `15e1bf04`, a ref that did not
contain that commit, and its publish step ran a bare `gh release upload --clobber`. The guard was not
skipped and not bypassed; it was absent from the code that ran. A workflow run is a claim about a ref,
and the ref is part of the fact: when you say a guard covers a release path, say which commit it was
in.

## A publish step that fails on a network blip should retry

Run 48565978668 (EON desktop 1.12.15) lost its mac and linux publish steps at 14:20:24Z to
"error connecting to api.github.com" - weather, not logic - and the whole cut had to be re-dispatched,
which rebuilds three platforms. Publishing an asset is idempotent (identical bytes are a retry), so a
publish step should retry a transient API failure in place rather than hand the release back to a
person. The windows job in the same run failed for a real reason (the image pin, fixed in f4e80fa6);
the other two were noise, and the run could not tell them apart.

## A draft release has no tag on GitHub's side

`GET /releases/tags/<tag>` answers 404 for a draft, even to a token with write access. A publisher
that resolves its release that way cannot publish onto a draft, and the desktop path publishes onto a
draft first. `tools/release/gate-lessons.md` recorded this on 2026-12-10 and `publish-release-asset.sh`
was written ignoring it, which cost EON desktop 1.12.15 a whole run on all three platforms
(48566933243). Resolve with `gh release view --json databaseId`, then read the release by id.

The rule for every reader in this directory: a check may read the feed once per run, and may not read
it in parallel. A parallel reader against a host that throttles is a proof that can take the product
down while it proves the product is up - measured 2026-12-12, when a burst got the host answering 429
and every download link in the product was dead for as long as it lasted.

## The emulator action runs a script block one line at a time

`.github/workflows/ident-android.yml` hands its step-17 body to `reactivecircus/android-emulator-runner@v2`
as a `script: |` block, and the action does not run that block as one script: it runs it a line at a time,
each line in its own `/usr/bin/sh`. Measured on 2026-12-14, on two runs. Run 49290975497 died with
`Syntax error: end of file unexpected (expecting "fi")` because a multi-line `if` can never close across
separate shells. Run 49293430360 set `DIR="${RUNNER_TEMP:-/tmp}/step17"` on one line and found it empty on
the next (`mkdir: cannot create directory ''`), so the step failed before the probe it was there to record
had run. Both looked like a broken workflow file and neither was.

So nothing multi-line belongs in that block. The body lives in `tools/release/step17-run.sh` and the block
is one line, `bash tools/release/step17-run.sh`. A script in a file can also be run locally, read and
syntax-checked, which a string inside a workflow cannot. If a step needs more than one command, put it in a
file beside this one rather than adding a second line to the block.
