# v5.87.4 (desktop): the 5.87.3 desktop did not start

## What was wrong
The 5.87.3 Windows and Linux builds did not start. updater.cjs loads ./updatelog.cjs, the file was in the
source tree, and package.json build.files (an allowlist) did not name it, so neither package carried it. The
app died on "Cannot find module './updatelog.cjs'" before it showed a window. Read from the published
AppImage and from the unpacked Windows installer, not from the source tree. 5.87.3 was taken back to draft.

## What changed
updatelog.cjs is in build.files. Nothing else in the shell moved. The web layer is the one 5.87.3 carried.

## Why it was not caught
Nothing in the build or the gate started the packaged app or read what the package holds. The existing
require check read main.js one level deep, and the missing file was loaded by a file main.js loads. The
packaging check now walks every relative require from main.js inside the built package (Linux, Windows and
macOS lanes), and the Linux lane runs the real update self-test on the built AppImage before the artifact is
kept.

## Android
The Android line stays at 5.87.3, which has no defect of this kind. The desktop is one patch ahead of it.
