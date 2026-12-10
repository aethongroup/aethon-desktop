#!/usr/bin/env bash
# The sentrix-android-2211 cover gate's device run, as a script rather than as a reactivecircus script:
# block. A script: block runs one sh -c per line, so the `set -e` at its top set errexit in a process that
# exited immediately: an install that failed was followed by the launcher shot, the launch and the frames,
# and the rows after it described a handover that never happened.
#
#   APK_NAME=Sentrix-Android.apk bash tools/device/sentrix_2211_run.sh
#
# The APK name arrives on the step's env; a missing one is a run that could not measure: exit 3.
set -euo pipefail

# The code that judges, recorded in the log: a payload can be pinned and the gate still be wrong.
git rev-parse HEAD 2>/dev/null | sed 's/^/code: /' || echo 'code: (not a git tree, nothing recorded)'

command -v adb >/dev/null 2>&1 || { echo "NOT MEASURED: adb is not on this runner, so nothing on the device was read"; exit 3; }
[ -n "${APK_NAME:-}" ] || { echo "NOT MEASURED: APK_NAME is not set, so there was nothing named to install"; exit 3; }
[ -f "$APK_NAME" ] || { echo "NOT MEASURED: $APK_NAME is not in the workspace, so there was nothing to install"; exit 3; }

mkdir -p ev
adb install -r "${APK_NAME}"
adb logcat -c
adb shell am force-stop app.sentrix || true
# The subject, before anything is measured. A gate on EON shot the launcher twelve seconds
# after start and every check read the wallpaper instead of the app, so this gate records
# the launcher as a reference and then proves Sentrix is the focused, resumed, awake
# activity. The frames are measured only after that.
adb shell input keyevent 3 || true
sleep 3
adb exec-out screencap -p > ev/home.png
{ echo '--- before the launch'; adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' || true; adb shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'topResumedActivity|mResumedActivity' || true; adb shell dumpsys power 2>/dev/null | grep -m1 mWakefulness || true; } > ev/focus.log
# shoot as fast as the shell allows from the moment of launch, so a frame exists inside
# the cover's lifetime as well as after it
( adb shell am start -W -n app.sentrix/.MainActivity > ev/start.txt 2>&1 ) &
for i in 1 2 3 4 5 6 7 8 9 10; do adb exec-out screencap -p > ev/f$i.png 2>/dev/null || true; sleep 0.12; done
wait || true
sleep 4
{ echo '--- after the launch'; adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' || true; adb shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'topResumedActivity|mResumedActivity' || true; adb shell dumpsys power 2>/dev/null | grep -m1 mWakefulness || true; } >> ev/focus.log
echo '--- focus'; cat ev/focus.log
adb exec-out screencap -p > ev/after.png
adb logcat -d -s SentrixCover:I > ev/cover.log || true
echo '--- SentrixCover log'; cat ev/cover.log
echo '--- start'; cat ev/start.txt
