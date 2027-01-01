# alhayat-room

The account build of **الحياة** (Al-Hayat), the classroom app for Al-Hayat Vocational Training Center:
students sign in with a name and PIN, work through lessons, keep their progress and their place in each
section on the account, and share a room with presence, chat, screen share and voice.

Not a product of DATUM and carries no DATUM name. The ministry line "مرخص من وزارة العمل" sits under
الحياة everywhere it appears.

## One file, two fields, and they are not the same thing

`app/version.json` carries the page stamp and the Android pointer in one place, and mixing them has cost a
release. The rule, written down because its absence caused the incident on 2026-12-16:

- **`version` is the number the APK and the pointer can prove**, and it moves only when that file moves.
  **`webVersion` is the page stamp**, and it moves with the web payload. `app/version.json` carries both: the
  bump tool owns `webVersion`, the APK cut owns `version`. `build.sh` writes the page's `alhayat-web-<x.y.z>`
  marker from `webVersion` (falling back to `version`) and names the service worker cache with that number
  plus the derived content id and a hash of the built payload; the page's `meta name="build"` carries the
  content id, not the number. The Android build derives its own versionName and versionCode from that stamp
  and refuses any other answer.
- **`versionName`, `versionCode`, `apk`, `size` and `sha256` are the Android pointer.** They belong to the
  APK publish and may only ever name an asset that exists, with that asset's real size and digest.

So the page may move ahead of the APK - that is how a release is cut - but the pointer may not. On
2026-12-16 the two moved together: `/version.json` advertised versionCode 10519 while its `apk` field still
named the 1.5.18 file and that file's own sha256, so every installed phone was offered 10519, downloaded
1.5.18 bytes, passed the digest check because the digest was that file's, and Android refused the install
with 10518 over 10518. "App not installed" after a 5.1 MB download, for every phone.

The order that is safe: page stamp forward, deploy, prove the pointer still offers the versionCode that is
installed; build and walk the APK; publish it; then move the pointer fields in a commit that follows the
publish, with size and sha256 read off the host rather than typed from a build log.

## What decides "am I current", and the three different answers

A deploy that changes the page without bumping the number is a real case here: on 2026-12-30 the room was
deployed twice at 1.5.339 and the served content id moved between them. Three things on a device decide
whether it is current, and they read three different keys:

- **The service worker.** `build.sh` fills `sw.js`'s `const VERSION` with the number, the derived content id
  and a sha256 over the built payload, so a deploy that changes a file without bumping the number still gives
  the browser a reason to install a new worker (the "CONTENT-ADDRESSED, NOT JUST VERSIONED" block). This one
  changes when the content changes, which is the property every one of them needs.
- **The page's own update banner.** `app/app.js:3314` asks `verCmp(v.version, APP_VERSION) > 0`: the feed's
  `version` against the page's `alhayat-web-<x.y.z>` stamp. Both are numbers a person cut, so a deploy that
  moves the bytes under an unchanged number is announced to nobody - the person presses "check for updates"
  and is told they are current while the worker swaps the shell behind them. **This is a defect, not a
  question.** It is fixed in a change of its own, which must prove a moved build is announced: the banner
  compares content ids - the feed's against the page's `meta name="build"` - and falls back to the number
  only where one side carries no id, with the fallback said out loud in the code rather than made silently.
- **The Android shell.** `Updater.java:387-389` compares the pointer's `versionCode` with the installed one
  and answers "no offer" when it is not greater. A web deploy does not move it, correctly, because it is a
  different artifact; an APK republished under the same versionCode would be invisible to it too.

The rule this leaves: whatever a device compares to decide "am I current" must change when the content
changes. The worker obeys it. The banner does not, until the change above lands.

**The field meanings are settled here, because `build.sh` used to say two things at once.** Its line-72
comment called `app/version.json` "the web payload's number" owned by the bump tool, while the comment above
each `const v = ahDoc.webVersion || ahDoc.version` says `version` is what an APK can prove and only moves
when that file does, with `webVersion` the page stamp. Both cannot be true. The second is the meaning:
`version` belongs to the APK and the pointer, `webVersion` to the page. The banner's comparison sat on top of
that ambiguity, which is how a comparison of two numbers came to stand in for a comparison of two builds.

## Layout

    app/            the installable web app (service worker, self-updating)
    deploy/src/     the Cloudflare Worker and the room Durable Object
    deploy/src/routes.js   THE route list: Worker path pattern, object dispatch and the build check all read it
    server/         the standalone room server (same behaviour, for local work and for a plain host)
    check/          build checks
    build.sh        the only way the deploy zip is produced
    SHELLS.md       how the phone (TWA) and desktop (Electron) shells are built and released

## Build

    ./build.sh

Runs `check/routes.mjs` (every route in the list must answer on the standalone server), then assembles
`deploy/public` from `app/` and writes `alhayat-room-deploy.zip`. Both outputs are ignored by git.

## Run locally

    PORT=8100 node server/room-server.js          # room + accounts
    python3 -m http.server 8099                    # serve the repo root
    # open http://127.0.0.1:8099/app/index.html

The app talks to `http://127.0.0.1:8100` when served over plain http and to `/room/hayat` on the
deployed origin.

## Invariants worth keeping

- One route list. A route added to the Worker pattern but not to the object's handlers (or the reverse)
  fails at Worker load and in the build check. This was a real defect once: `/pic` shipped in the app
  while the Worker pattern did not list it, so it fell through to not-found.
- Progress, the place in each section, and the picture live on the account. The device keeps a copy and
  paints from it; the server wins on conflict.
- Every number on screen is read from real state. Nothing is faked for a screenshot.

## A push to this directory is a deploy, and the version is the number the app should carry

`alhayat-room-web-deploy.yml` runs on a push that touches `alhayat-room/**`. After the deploy it reads
back the live page, then dispatches the Android cut from the version in `alhayat-room/app/version.json`.
A release for that version already being public stops the cut and prints why, so an ordinary push costs
a deploy and one line.

The rule that follows from it, and the one to read before editing anything here: **a page change that
should not cut a new app must not move the version, and a page change that should cut one must move it.**
The version in `alhayat-room/app/version.json` is the number the APK will carry, so it is not a label for
the page alone - it is the pair's number.

## A fault that is recorded rather than chased

On 2027-01-01 the APK build in `alhayat-room-android-publish.yml` died at step 16, "Build the release APK",
twice on the same commit: runs 53110528971 (08:03:23Z) and 53111109435 (08:08:56Z), both on f38e00924c. The
gates below it did the right thing - step 19 the icon gate and step 27 the provenance check both answered
COULD-NOT-RUN rather than claiming anything about an APK that was never built - and a green run at 08:18 from
the same shape of tree published 1.5.350, so this is a build fault and not a gate fault.

The cause is not in hand: the logs endpoint returned the job header and not that step's output. It has not
recurred, so it is recorded rather than chased. **If it recurs, the sentence to fetch is step 16's own**, and
the retrieval route has to be one that returns step output for a run whose log archive does not.

A recurring fault with a recorded shape is cheap to chase. A one-off is not worth a retrieval expedition.

### The hold that is recorded as unproved

`alhayat-room-web-deploy.yml`'s tip guard holds a run whose head is not the tip of the branch, and since
2027-01-01 that hold is a warning and a false output rather than a red run (e3feae78). Nobody has seen it fire,
and it cannot be made to fire on demand:

- it fires only on a superseded head, and a dispatch can only name a branch or tag, so a dispatched run is the
  tip by definition;
- a dispatch would not be a no-op even if it took that path: `tools/ci/room-payload-changed.py` is handed
  `github.event.before`, which is empty on a dispatch, and its rule is that everything unmeasured answers true -
  so payload=true and the deploy, the cut and the readback all run. That is a real deploy of the tree that is
  already served, not a proof about a hold.

Ruled: no temporary branch behind main, and no commit-naming input - both are more machinery than the thing they
protect. The hold stays unproved until a run is naturally superseded, and what has to be read at that moment is
the tip job's `is_tip=false`, the "HOLD - superseded" warning annotation, and the job list showing changed, gates
and tip run with before, deploy, apk-cut, readback and after skipped.

What stands in its place is the check at the point of use: the deploy job asks again whether this run's head is
still the tip, one step before the upload, and refuses with both commits named. A hold that might not fire is
survivable only if the thing it guards also checks itself.
