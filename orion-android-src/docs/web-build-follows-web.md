# The Android cut should follow the web

**Status: proposal, not built.** This note exists so the APK lane can pick it up with the trigger and
the inputs already named. Nothing here is wired yet.

## The problem it removes

The payload inside an APK is the live ORION web at the moment the APK was cut
(`orion-android-src/gate/fetch-web.py`, called with `SITE` from `.github/workflows/orion-android.yml`).
It never changes after the cut, and the app's own updater downloads a **new APK**, not a new payload.
So an installed ORION is exactly as old as the last Android cut, whatever the web has done since.

Measured 2026-12-21: the only published release, `orion-android-v0.6.5`, was cut
2026-12-20T01:06Z carrying web `orion-web-v760` (web version 0.5.15). The live web that morning was
`orion-web-v788`, web version 0.5.43 — 28 web stamps later. Every web change in between, including the
launcher fix and the window top, is in nobody's hand.

The app must not fix this by fetching the live site at runtime. An OS that cannot open its own
launcher offline is worse than one that is a day behind, and the bundled payload is the reason it
opens at all. The cut has to happen on its own.

## The trigger

`orion-web` has no workflow: it is deployed by Cloudflare's git integration, so there is no deploy
event to dispatch from. The trigger is therefore a **comparison on a schedule**, not an event:

- every 6 hours, and on `workflow_dispatch`
- read `https://orion-2t5.pages.dev/build.json` → `stamp` (for example `orion-web-v788`)
- read the newest **published** `orion-android-v*` release's body and take its `web payload:` stamp
  (that line exists because of the labelling change in the same handover; before it, the notes named
  the stamp with no word that it was the web's)
- if the two differ, dispatch `orion-android.yml`

The stamp is the trigger, not the web version: the stamp is what a package can be compared against
exactly, and the web version is a counter that also moves.

## The inputs the dispatch needs

`.github/workflows/orion-android.yml` takes (see its `workflow_dispatch.inputs`):

| input | value |
| --- | --- |
| `version` | the next `versionName` above the tree: read `orion-android-src/app/build.gradle`, do not type a number (`tools/release/next-above-tree.sh` already exists for the ordering rule) |
| `version_code` | the next `versionCode` above the published floor (`tools/check-versioncode.py` knows the floor) |
| `site` | `https://orion-2t5.pages.dev` |
| `publish` | `true` |
| `prove_update_from` | the newest published tag, for example `orion-android-v0.6.5` — the run refuses `publish=true` without it once any release is published, because an update path nobody proved is not an update path |

## The guards it needs

1. **One dispatch per web build.** Record the stamp that was dispatched in the run itself (a job
   summary or a small ledger file committed by the cut). Otherwise a failing build re-dispatches every
   six hours forever.
2. **Never two cuts at once.** Skip while an `orion-android.yml` run is in flight.
3. **Never publish a web build already shipped.** Before dispatching, re-read the newest published
   release's stamp: if it already equals the live one, stop.
4. **A red cut must not block the next one.** The dispatch is keyed on the web stamp, not on the last
   run's conclusion, so a failed cut is retried by the next web change rather than freezing the lane.

## What it does not do

It does not shorten the cut itself, and it does not touch the web. If the web moves twice in an hour,
the app gets one of the two builds; that is the intended trade, since the alternative is an APK per
web stamp.
