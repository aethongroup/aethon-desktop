#!/usr/bin/env bash
# The PRISM locale frames gate's device run, as a script rather than as a reactivecircus script: block.
#
# A script: block runs one sh -c per line, so the `set -euo pipefail` it carried was inert: the `set -o
# pipefail` twelve lines below it was set in a shell that had already exited, and `| tee` handed the
# step tee's exit status. Here both are real: a locale_frames.py that fails on the second mode now
# fails the step instead of uploading one frame and reporting success.
#
#   DEVICE_LOCALE=ar-EG bash tools/device/prism_locale_frames_run.sh
#
# Needs: adb, apk/*.apk in the working directory, websocket-client (installed below), a device or
# emulator that can be rebooted by `setprop ctl.restart zygote`.
set -euo pipefail

# The code that judges, recorded in the log: a payload can be pinned and the gate still be wrong.
git rev-parse HEAD 2>/dev/null | sed 's/^/code: /' || echo 'code: (not a git tree, nothing recorded)'

# A missing input is a run that could not measure, not a red row and not a green one: exit 3 with the
# reason, the same code the rest of the fleet uses for a check that could not run.
[ -n "${DEVICE_LOCALE:-}" ] || { echo "NOT MEASURED: DEVICE_LOCALE is not set, so the device locale cannot be switched and no frame here would answer the question it was taken for"; exit 3; }

python3 -m pip install --quiet websocket-client
echo "--- emulator api level $(adb shell getprop ro.build.version.sdk), requested locale $DEVICE_LOCALE"
adb root || true
sleep 3
adb shell "settings put system system_locales $DEVICE_LOCALE"
adb shell "setprop persist.sys.locale $DEVICE_LOCALE"
adb shell "setprop ctl.restart zygote" || true
sleep 25
echo "--- device locale now: $(adb shell getprop persist.sys.locale)"

# The immersive-mode confirmation is a system window that takes focus the first time an app goes
# fullscreen ("Swipe down to exit"). Measured on this image: mCurrentFocus was Window{...
# ImmersiveModeConfirmation}, so the first screencap would have been of that dialog. Confirming it once
# for the device removes it rather than working around it per frame.
adb shell settings put secure immersive_mode_confirmations confirmed
adb install -r apk/*.apk

# pipefail is set at the top of this file, and this is the line that needs it: the first run of this
# workflow lost the devtools socket after the first mode, and `| tee` handed the step tee's exit status,
# so one frame was captured and the run reported success. A script that fails here (launcher in front,
# identical frames, stale rail) now fails the step.
FRAMES_DIR=frames python3 tools/device/locale_frames.py | tee frames.txt
test "$(ls frames/*.png 2>/dev/null | wc -l)" -eq 4 || { echo "FAIL: fewer than four frames"; exit 1; }
