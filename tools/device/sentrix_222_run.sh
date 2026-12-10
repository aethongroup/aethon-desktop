#!/usr/bin/env bash
# The sentrix-android-222 gate's device run, as a script rather than as a reactivecircus script: block.
# A script: block runs one sh -c per line, so the `set -e` at its top set errexit in a process that exited
# immediately: an install that failed was followed by the launch and the shots, and the rows after it
# described an app that was never installed.
#
#   bash tools/device/sentrix_222_run.sh
#
# The APK is Sentrix-Android.apk in the workspace root.
set -euo pipefail

# The code that judges, recorded in the log: a payload can be pinned and the gate still be wrong.
git rev-parse HEAD 2>/dev/null | sed 's/^/code: /' || echo 'code: (not a git tree, nothing recorded)'

command -v adb >/dev/null 2>&1 || { echo "NOT MEASURED: adb is not on this runner, so nothing on the device was read"; exit 3; }
[ -f Sentrix-Android.apk ] || { echo "NOT MEASURED: Sentrix-Android.apk is not in the workspace, so there was nothing to install"; exit 3; }

mkdir -p ev
adb install -r Sentrix-Android.apk
# A probe reports; it does not judge. || true keeps a missing version line from killing
# the step at the assignment, before this line can say what it found and what it expected.
V=$(adb shell dumpsys package app.sentrix | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true); [ -n "$V" ] || { echo "FAIL: nothing was compared: the installed package reports no versionName"; exit 1; }
V=$(adb shell dumpsys package app.sentrix | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true); echo "installed versionName: '${V}' (expected '2.2.2')"; test "$V" = "2.2.2" || { echo "FAIL: the installed versionName is '${V}', expected '2.2.2'"; exit 1; }
adb shell svc wifi disable
adb shell svc data disable
adb shell cmd connectivity airplane-mode enable
adb logcat -c
adb shell monkey -p app.sentrix -c android.intent.category.LAUNCHER 1
sleep 20
adb exec-out screencap -p > ev/1-launch.png
adb shell uiautomator dump /sdcard/u0.xml >/dev/null 2>&1; adb pull /sdcard/u0.xml ev/1-launch-ui.xml >/dev/null 2>&1 || true
python3 ui.py tap 'Got it' || true
sleep 1
adb shell uiautomator dump /sdcard/u1.xml >/dev/null 2>&1; adb pull /sdcard/u1.xml ev/1b-after-hint.xml >/dev/null 2>&1 || true
python3 ui.py tap 'Create a starter workflow'
sleep 1
adb exec-out screencap -p > ev/2-workflow-created.png
python3 ui.py tap 'Run'
sleep 2
adb exec-out screencap -p > ev/3-run-waiting.png
python3 ui.py tap 'Approvals'
sleep 1
adb exec-out screencap -p > ev/4-approval-queue.png
python3 ui.py tap 'Approve and continue'
sleep 1
python3 ui.py tap 'Runs'
sleep 1
adb exec-out screencap -p > ev/5-run-completed.png
adb shell am force-stop app.sentrix
sleep 2
adb shell monkey -p app.sentrix -c android.intent.category.LAUNCHER 1
sleep 10
python3 ui.py tap 'Got it' || true
python3 ui.py tap 'Runs'
sleep 1
adb exec-out screencap -p > ev/6-after-restart-runs.png
python3 ui.py tap 'Workflows'
sleep 1
adb exec-out screencap -p > ev/7-after-restart-workflows.png
adb logcat -d -s SentrixLocal AndroidRuntime chromium > ev/relevant-logcat.txt || true
adb logcat -d > ev/logcat.txt || true
