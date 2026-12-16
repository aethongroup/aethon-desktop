# DATUM hub

One program that holds every company product, published and unpublished, and runs each one at its
newest live build. He asked for it on 16 Dec 2026 (app chat, 19:29): full screen, choose computer or
mobile on entry, then try every program after its updates, with the updates live and no update
button pressed anywhere.

## What is real in here

- The catalogue is never typed into the program. `fleet.json` holds one line per product (name, icon,
  web URL, and either a dedicated repo or the tag prefixes that belong to it); versions, dates and
  download URLs come from `api.github.com/repos/.../releases` at every launch and every 60 seconds
  while the catalogue is open.
- Newest build per product is chosen by release date, never by sorting version strings, because the
  fleets do not share a version scheme.
- A tag that matches no product is reported, not dropped. Programs he keeps out of the hub
  (Al-Hayat, Al-Mahdi) and pipeline tags (payloads, CI stamps, setup kits) are named in
  `notInHub` / `infraPatterns` so the warning stays meaningful.
- Requests are conditional (ETag), so a refresh that finds nothing new costs no GitHub quota.
- Running a product launches the installed build and watches it for 2.5s: if it exits, the hub says
  why instead of pretending it opened. The web build is a second, smaller action for a quick look.

## Run it

    npm install
    npm start

## Check it without a display

    HUB_SHOT_DIR=/tmp/shots xvfb-run -s "-screen 0 1600x900x24" npx electron . --shot --no-sandbox
    xvfb-run -s "-screen 0 1600x900x24" npx electron . --selftest --no-sandbox

`--shot` drives the real window and writes the screens it drew. `--selftest` downloads the smallest
real release, installs it, launches it and reports what happened.

## Still to do before it ships to him

1. Android build (the phone half of the entry choice). Same UI, product opens by package intent.
   Needs Capacitor packaging plus the Android SDK.
2. Installers (Windows/macOS/Linux) and a `hub-v*` / `hub-android-v*` release, then `fleet.json`
   moves to the repo so adding a product needs no hub update.
3. The hub's own app icon in icon pack 1b, with no plate behind it.
