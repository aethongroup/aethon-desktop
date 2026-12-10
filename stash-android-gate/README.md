# STASH emulator gate

**The rules that are true of every gate live in [`gate-common/gate-rules.md`](../../gate-common/gate-rules.md).** This file keeps only what is specific to the STASH emulator gate.

This gate installs STASH on an emulator, launches it, downloads one real file, opens the format
sheet, goes back, merges a two-stream fixture and converts an audio sample to MP3, and reads each
screen through `uiautomator dump`. It runs as the step "Install, launch, download and photograph on
an emulator" in `stash-android-emu.yml`, which calls `bash stash-android-gate/run.sh`.

Before every dump it waits for the app's own frame counter to read the same twice (`ui_settle`), and
each retry asks the window to settle again: on 2026-12-10 four dumps failed four times with no settle
line in the log, while every dump that succeeded had one.
