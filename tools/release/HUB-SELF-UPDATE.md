# The hub's self-update hop, measured

Measured 2026-12-17 17:42-17:43 UTC on Linux x64, because the hub had never been shown to move itself from an
installed older build to the current one, and "it updates itself" is the sentence a person relies on when they
install it once and stop thinking about it.

Two paths, and they are different sentences:

- **From 1.1.16 onward the hop needs no press.** The app checks eight seconds after launch, on its own, and
  applies what it finds.
- **Before 1.1.16 the app offers and needs one press.** The automatic check entered `main.js` in `0e6580b`
  ("the updater asks on launch and on a schedule, not when someone opens a panel") and first shipped in 1.1.16.
  1.1.7 has the IPC handlers and the panel, and no timer.

## No press: 1.1.16 to 1.1.18

Started `DATUM-1.1.16.AppImage` under a virtual display and touched nothing. The app's own log
(`~/.config/DATUM/update.log`), times as the app wrote them:

```
17:42:29.726 start DATUM hub 1.1.16 build unlabelled on linux-x64
17:42:37.729 check https://datum-dl.pages.dev/version/hub/linux
17:42:37.788 feed 1.1.18 DATUM-1.1.18.AppImage sha256 8ed004097fd0
17:42:37.788 compare this build 1.1.16 -> 1.1.18: newer
17:42:37.788 offer 1.1.18
17:42:37.789 download https://github.com/aethongroup/aethon-desktop/releases/download/hub-v1.1.18/DATUM-1.1.18.AppImage
17:42:39.310 handoff installer started, quitting
```

Twelve seconds after launch the file at that path was 108,326,965 bytes, sha256
`8ed004097fd02673b34d91d5fb267abad80a661566c758cfa813abaf696377c7` - the published 1.1.18 AppImage, and the
hash the version route publishes for it. Repeated 31 seconds later from a clean HOME: same lines, same bytes,
same twelve seconds.

## One press: 1.1.7 to 1.1.18

`DATUM-1.1.7.AppImage` reported itself as 1.1.7 and its info panel said "1.1.18 is available" with an
"update now" control. Pressing that control replaced the file with the same 1.1.18 bytes four seconds later.
The offer is automatic; the apply is the person's.

## The version afterwards, read out of the app

Not out of the release, and not off the filename. Launching the replaced file, the renderer answers

```json
{"platform":"linux","appId":"group.datum.hub","version":"1.1.18","build":null}
```

and its info panel reads "1.1.18 this is the newest build". Before the hop the same call answered 1.1.7.

## Untested, and named rather than left out

- **Windows and macOS.** No machine of either was available. The Windows handoff is a different path (`/S` to
  the NSIS installer), so this Linux result says nothing about it.
- **The .deb path.** It needs a privileged step and is not the same code as the AppImage hop.
- **The app's own relaunch of the replaced binary.** The updater spawns the new file with no arguments, and the
  headless container this was measured in needs a Chromium sandbox flag to start, so that child does not come up
  there. The replaced file was launched by hand to read its version: same bytes, same file the updater wrote,
  but launching it by hand proves the bytes and not the handoff. This is the one stage of the automatic path
  that was not watched succeeding.

## Reproducing it

```bash
curl -sLO https://github.com/aethongroup/aethon-desktop/releases/download/hub-v1.1.16/DATUM-1.1.16.AppImage
chmod +x DATUM-1.1.16.AppImage
HOME=$(mktemp -d) APPIMAGE_EXTRACT_AND_RUN=1 xvfb-run -a ./DATUM-1.1.16.AppImage --no-sandbox --disable-gpu
# wait ~20s, then: sha256sum DATUM-1.1.16.AppImage   # 8ed00409... is 1.1.18
```

`APPIMAGE_EXTRACT_AND_RUN=1` is for a container with no `/dev/fuse`; on a desktop the file runs directly.
`--no-sandbox` is the container's requirement, not the app's. `APPIMAGE` must be set for the updater to take the
AppImage path at all - `updateOs()` reads it to decide between `linux` and `linux-deb` - and running the file
normally sets it.
