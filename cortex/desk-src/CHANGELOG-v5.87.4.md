# v5.87.4 (desktop): the in-app updater did not load in 5.87.2 and 5.87.3

## What was wrong
In the 5.87.2 and 5.87.3 Windows, Linux and macOS builds the in-app updater never started. updater.cjs loads
./updatelog.cjs, the file was in the source tree, and package.json build.files (an allowlist) did not name it,
so no package carried it. The window opened and the app ran, but the load of the updater threw
"Cannot find module './updatelog.cjs'" inside the start-up callback, so the update handlers were never
registered. An installed 5.87.2 or 5.87.3 could not check for or apply an update. Read from the published
AppImage and from the unpacked Windows installer, and the Linux AppImage was run: it stayed up with a window,
and the updater failed to load. 5.87.2 and 5.87.3 were taken back to draft for that reason.

## What changed
updatelog.cjs is in build.files. Nothing else in the shell moved. The web layer is the one 5.87.3 carried.

## Why it was not caught
Nothing in the build or the gate loaded the updater in the packaged app or read what the package holds. The
existing require check read main.js one level deep, and the missing file was loaded by a file main.js loads. The
packaging check now walks every relative require from main.js inside the built package (Linux, Windows and
macOS lanes), and the Linux lane runs the real update self-test on the built AppImage before the artifact is
kept.

## Android
The Android line moves to 5.87.4 with no content change. It has no packaged JavaScript shell and was not affected.
