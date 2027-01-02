# STASH on the desktop

The shared shell every product we ship uses (Electron 37.10.3 + electron-builder 26.18.0, the same crash
block in `main.js`, the same `updatelog.cjs`), with STASH's own look inside it.

**What "done" means for this platform, in the terms the other phases use:**

| capability | what it does | what proves it |
| --- | --- | --- |
| A window that is STASH | one window, the app's own colours, no browser chrome | NOT MEASURED (no display on this lane) |
| A link becomes a download | the URL goes to the engine as the last argument behind `--`, so a link can never become a flag | `node --test engine.test.mjs` |
| Progress a person can read | percent, speed and time left, parsed from the engine's own line | unit |
| Three outcomes, never two | done, failed, and stopped is not failed | unit |
| A missing engine is said, not crashed | a job whose binary is absent fails with `engine-missing` and the path | code, NOT MEASURED |
| The engine that ships is the pinned one | `fetch-engine.mjs` downloads the asset the lock names, refuses on a sha256 mismatch, on a missing pin, or on a binary that does not report the pinned version | run here on 2027-01-02: filled 2026.12.12, sha256 matched, `--version` printed it; and the two refusals were proved red first |
| The release cannot ship without it | the workflow fills and checks before packaging, then refuses if the packaged app or the deb has no engine beside it | the workflow is code, NOT MEASURED - it has not run |
| The file it saved | the destination line the engine prints is kept and opened from the row | unit for the parse |

**What the release carries:** `STASH-Windows-<version>-<arch>.exe` (nsis) and
`STASH-Linux-<version>-<arch>.AppImage` / `.deb`, each with `engine/` beside the app in resources, from
`.github/workflows/stash-desk.yml`. That workflow proves four things and no more: the engine's rules pass,
the payload carries the version and the app id the run was asked for, both Linux artefacts exist, and the deb
carries `stash-desktop` at that version. It does not prove the window: there is no display on the runner, and a
photograph of a blank X server would prove nothing.

**The engine is `yt-dlp_linux`, not `yt-dlp`.** The plain file is a Python zipapp that needs Python 3.11 or newer on the
machine that runs it; a laptop without Python would open STASH, take a link and download nothing. The standalone build
carries its own runtime. That is not a preference, it was measured here: the zipapp filled and matched its pin and then
refused to run on this machine's Python 3.10.

**What is not here yet, and the page says so rather than implying otherwise:** the queue does not survive a
restart, there is no library screen, and the engine binary is not in this tree - `engine/` must be filled by
the build with the platform's yt-dlp before packaging, and until it is, a job fails with `engine-missing`
instead of pretending to download.
