# LUCID Island

A LUCID surface, not a product: a small always-on-top strip at the top of the
screen that shows what LUCID is doing and what is playing, expands on hover or
click, and goes back to a thin strip. One process, one entry point, NDJSON over
`\\.\pipe\lucid-island-v1` so LUCID's shell can read and drive it.

## Language

Chrome is Arabic first, RTL, with English fallback (`I18N.ar` / `I18N.en` in
`renderer/island.js`; the sheet has a language row). Text that comes from the
player or from an agent card is shown exactly as supplied, never translated and
never truncated.

## Run

    npm install
    npm start              # real media (Windows only)
    npm run start:mock     # simulated player, any platform

## Build (Windows x64)

    node tools/build-win.mjs
    # dist/LUCID Island-win32-x64/  +  dist/LUCID-Island-1.0.0-win-x64.zip
    # dist/Install-LUCID-Island.ps1 installs per-user and makes shortcuts

Icon and version resource are written with resedit (pure JS), so no Wine.

## Shell channel

Named pipe `\\.\pipe\lucid-island-v1`, one JSON object per line, UTF-8.

    <- {"v":1,"app":"lucid-island","version":"1.0.0","caps":["media","timer","notify","calendar","assistant"]}
    -> {"v":1,"id":"1","op":"state"}
    <- {"v":1,"id":"1","ok":true,"result":{...}}
    <- {"v":1,"event":"media","data":{...}}

Ops: state, show, hide, media (play|pause|toggle|next|prev|seek), timer
(start|pause|resume|reset|add|sub), notify, calendar, agent, view
(idle|peek|panel|settings), focus, shot, eval. Unknown ops answer ok:false and
leave the connection open.

`agent` carries the LUCID agent card (computer control and friends): a title,
steps, one progress element, a free-text footer and a notice. The footer and
notice are not truncated anywhere - they wrap and grow the card, and the panel
grows with them; past the work area the panel scrolls instead of clipping. The
card's stop button comes back as an `agent` event with `action: "stop"`.

State is also mirrored to `%LOCALAPPDATA%\Datum\Lucid\island-state.json` on every
change, for read-only consumers.

## Verification

    # Windows (GitHub Actions: .github/workflows/lucid-island-verify.yml when
    # this directory sits in aethon-desktop; verify-windows.yml otherwise)
    pwsh -File verify/verify-island.ps1 -OutDir verify-out/<sha>

Checks: named-pipe handshake/state/notify/view, WinRT media bridge + command
ack, focus unchanged through show and expand, agent card renders/wraps/grows the
window (long Arabic footer and notice, no ellipsis, no clipped line), display
scale 1.0 and 1.5.
Each check records pass / fail / could-not-run, with a screenshot, and the job
fails when any check did not pass.

## Status

See REPORT.md for what is verified, on what, and what is not.
