# alhayat-room

The account build of **الحياة** (Al-Hayat), the classroom app for Al-Hayat Vocational Training Center:
students sign in with a name and PIN, work through lessons, keep their progress and their place in each
section on the account, and share a room with presence, chat, screen share and voice.

Not a product of DATUM and carries no DATUM name. The ministry line "مرخص من وزارة العمل" sits under
الحياة everywhere it appears.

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
