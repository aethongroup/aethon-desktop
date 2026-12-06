# The package gate: every file main.js loads must be in the package

`tools/release/requires-guard.mjs` unpacks the built artifact and asserts that every path the packaged `main.js` loads by string literal exists inside it. A missing file fails the build.

It reads the package, not the source tree. For an asar build it extracts `resources/app.asar` and checks inside the extracted tree. FORGE ships with asar off, so it reads `resources/app` directly. `build.files` in `package.json` decides what gets packaged; the guard is the only thing that checks the result of that decision.

## Why a gate and not a probe

A probe guesses which output to look for. The PRISM title-bar check was one: it looked for a `#pTb` element, was removed once when a grep of `index.html` did not find it, and the bar turned out to be injected by `preload.js` anyway. A grep of the source is not evidence about the package; the asar is.

The guard does not guess. It reads what `main.js` actually asks for and looks for exactly that.

## The two defects it caught in its first run

**PRISM desktop, payload v89.** `main.js` sets `preload: ./preload.js` (line 97), `build.files` lists only `main.js` and `app/**/*`, and `preload.js` holds the title bar and the updater bridge. The packaged app shipped without it: a window with no title-bar buttons and no updater. Three references, one present.

**CORTEX desktop.** `build.files` was missing `updater.cjs`, the file the updater work added. Every reference `main.js` made resolved except that one, so a packaged CORTEX would have shipped with an updater that could not start. Seven references, seven present after the fix.

Neither defect was visible from the source tree. Both were visible from the package in seconds.

## Where it runs

- LUCID desktop, windows, linux and mac packaging jobs: after the asar extract, before the packs check.
- PRISM desktop: the windows build job and the linux-ui job.
- FORGE desktop: the build job.
- CORTEX and EON: their desktop build jobs do not exist on main yet. The guard goes in with the job, not after it. A packaging config that is audited once but not guarded drifts the first time someone edits `build.files`.

## The wrinkle that would have made it untrustworthy

The mac workflow checks out only the gate branch, which carries the app source and not the release tools. The guard step would have failed on a missing script rather than a missing file: red for the wrong reason, which is how a guard gets disabled. The mac job now takes `tools/release` from main the way the windows and linux jobs already did.

A guard that fails for the wrong reason is worse than no guard, because the first wrong red is the one that gets it switched off.
