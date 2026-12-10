# LUCID Island - state at 01:00, 10 Dec 2026

## Runs (verified on this box: Linux, Electron 45.7.0, Xvfb 1600x900, mock player)

- strip: orb + equaliser + title + art; idle shows the clock
- hover peek: art, title, artist, transport, chevron
- panel: now-playing with scrubber and transport, timer, notifications,
  next calendar event, Ask LUCID bar; empty sections stay out of the panel, and
  the panel is only as tall as what is in it
- agent card (computer control and friends) anywhere in the stack: title line,
  steps, one progress element, free-text footer and notice. Measured with a
  415-character Arabic footer and a 100-character notice: the card wraps, grows,
  and pushes the panel taller; past the work area the panel scrolls and every
  line stays reachable (wheel test: scrollTop reached max). No ellipsis and no
  clipped line in that card at any length tested, including a 2080-character
  footer.
- notification toast, dismiss from the island
- timer: start/pause/resume/reset, +-1m, presets 5/10/25/50, Focus 25
- shelf: drag files in, sizes, remove, clear all
- to-do: add, tick, persisted in the renderer
- settings sheet: General, Display, Appearance, Music and lyrics, Timer, Shelf,
  HUD and popups, About; height follows the open tab instead of a fixed box
- language: chrome is Arabic first and RTL, English fallback; player and agent
  text is shown as supplied. Longest-string check run in both directions: no
  element clipped horizontally and nothing spilling past the panel edge
- confirm card (its own shape, not the plan card): title, consequence lines, an
  irreversible flag above the buttons, three answers. Measured with three long
  Arabic labels: 3 buttons, 0px clipping on each, 320px total inside a 394px
  panel. Escape answers with default_decision; focus names the control to focus.
  The answer leaves as {"op":"agent","action":"decide","request_id":..,"decision":..}
  on the same channel, once. Focus delivery itself is unverified: under Xvfb with
  no window manager the window cannot take OS focus, so activeElement stays body
- pomodoro: a real cycle now. Focus 25 -> break 5, a long break every fourth
  focus, each transition pushing its own notification and the label showing the
  phase and the round. Verified by driving the timer to completion twice:
  focus -> break -> focus round 2
- volume: its own line under the transport, full width, with a percentage
  readout; mute toggles through the shell. Mock path exercised end to end
  (0.8 -> 80 in the readout); the Windows CoreAudio path is written and parses,
  and has never run
- shell channel: handshake, state, notify, view, timer, media over NDJSON
- window is island-sized (plus 14px shadow margin) and grows per state, so
  nothing else on screen is covered and no click-through trickery is needed
- state mirror file, single instance, tray, theme follow

## Packaged, not run on Windows

- dist/LUCID Island-win32-x64/LUCID Island.exe: PE32+ x64 GUI, icon and
  version resource written, 159 MB zip; rebuilt after the glow, i18n and agent
  card changes
- dist/Install-LUCID-Island.ps1: per-user install, Start Menu + Desktop
  shortcuts, uninstall entry

## Unproven (needs the Windows verification run)

- WinRT media bridge: PowerShell parses clean, JSON format tested (Latin and
  Arabic, plus the no-session null case) under PowerShell 7 on Linux; the WinRT
  session reads and transport calls have never executed
- named pipe on Windows: same framing tested over a unix socket here
- focus behaviour, real DPI scaling, tray, drag from Explorer, backdrop-filter
  cost on Windows
- the agent card check in verify-island.ps1 has never run: the wrapping is
  proven in Electron here, not under Windows font metrics

## Not built yet

- volume on Windows: the CoreAudio op (IAudioEndpointVolume via Add-Type) is
  written into the bridge and parse-checked, but no Windows machine has run it
- lyrics need a source: the renderer draws a line if one is published, nothing
  publishes yet
- Android overlay: not started, no SDK on this box
