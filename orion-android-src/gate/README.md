# ORION landscape gate

**The rules that are true of every gate live in [`gate-common/gate-rules.md`](../../../gate-common/gate-rules.md).** This file keeps only what is specific to the ORION landscape gate.

This gate installs the ORION APK on an emulator, opens it, and proves the desktop layout at the
phone's own landscape size: the page's own `what=desktop` line, the tile grid's fit, the dock, the
labels' contrast against the wallpaper, and the bundle's own files. It runs as the step
"Install, open and prove the landscape desktop layout on an emulator" in `orion-android.yml`,
which calls `bash orion-android-src/gate/run.sh`.

Three things in it are worth knowing before changing a row: the chevron control runs at 1280x740
on purpose (the grid has to scroll before hiding the chevron proves anything); the app is restarted
after that control and the front row waits for `mCurrentFocus`, not for a string in the window dump;
and `check_fit` writes only the probe's JSON object, because `dock-compare.py` `json.load()`s the
whole file.
