# Releases

## A staged version is cut in the same run, or the bump is reverted

A version number that exists in `package.json` and nowhere in the release list is worse than an old
one: it tells the next reader the work shipped. So when a version is bumped, that run either cuts the
release or puts the number back.

PRISM, 2026-12-07: `prism/desk-src/package.json` said 1.0.63 while the newest desktop release was
1.0.62 (Windows/Linux) and 1.0.61 (macOS). Nothing was broken - the desktop pulls its web from the
payload at build time, so a web change does not need a desktop rebuild - but the staged number sat in
the tree for hours and the download page is a promise. It was cut the same morning.

## Platform version streams are separate on purpose, and that is not drift

- Android: `versionName` goes up with every APK published (1.0.70 ... 1.0.80 in one night of
  opening-screen work).
- Desktop and macOS: the version is the shell's `package.json`, and it only moves when the shell changes.
  The web reaches it through the payload at build time.

So the two numbers are not expected to match. What is not allowed is a staged number with no release
behind it, and a platform that simply stops being built while the others move on.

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
