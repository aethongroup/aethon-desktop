# alhayat-room

The account build of **الحياة** (Al-Hayat), the classroom app for Al-Hayat Vocational Training Center:
students sign in with a name and PIN, work through lessons, keep their progress and their place in each
section on the account, and share a room with presence, chat, screen share and voice.

Not a product of DATUM and carries no DATUM name. The ministry line "مرخص من وزارة العمل" sits under
الحياة everywhere it appears.

## One file, two fields, and they are not the same thing

`app/version.json` carries the page stamp and the Android pointer in one place, and mixing them has cost a
release. The rule, written down because its absence caused the incident on 2026-12-16:

- **`version` is the page stamp.** It belongs to the web deploy. `build.sh` writes it into the page and the
  service worker cache name (`alhayat-web-1.5.19`, `alhayat-1.5.19`), and the Android build derives its own
  versionName and versionCode from that stamp and refuses any other answer.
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
