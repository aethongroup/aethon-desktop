#!/usr/bin/env bash
# HISTORICAL ONE-OFF, NOT A GATE. This script was written to drive one run by hand and is kept for the record.
# It greps the whole logcat buffer for "FATAL EXCEPTION" and exits 1 on a match, which attributes another
# process's crash to the app: the rule for anything that still runs is in tools/release/gate/
# logcat-attribution.sh (the app's own pid, or a line that names the package). Do not copy this pattern.
# The prism-android-1051 gate's device run, as a script rather than as a reactivecircus script: block.
#
# A script: block runs one sh -c per line, so the `set -e` at its top set errexit in a process that exited
# immediately: an install that failed was followed by the version probe and the launch, and the rows after
# it described an app that was never installed. Here errexit and nounset are real, and the same code can be
# run by hand against an attached device:
#
#   VN=1.0.51 bash tools/device/prism_1051_run.sh
#
# The APK is PRISM-Android.apk in the workspace root.
set -euo pipefail

# The code that judges, recorded in the log: a payload can be pinned and the gate still be wrong.
git rev-parse HEAD 2>/dev/null | sed 's/^/code: /' || echo 'code: (not a git tree, nothing recorded)'

command -v adb >/dev/null 2>&1 || { echo "NOT MEASURED: adb is not on this runner, so nothing on the device was read"; exit 3; }
[ -f PRISM-Android.apk ] || { echo "NOT MEASURED: PRISM-Android.apk is not in the workspace, so there was nothing to install"; exit 3; }

mkdir -p ev
adb install -r PRISM-Android.apk
# A probe reports; it does not judge. || true keeps a missing version line from killing
# the step at the assignment, before this line can say what it found and what it expected.
V=$(adb shell dumpsys package dev.aethongroup.prism | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true); [ -n "$V" ] || { echo "FAIL: nothing was compared: the installed package reports no versionName"; exit 1; }
V=$(adb shell dumpsys package dev.aethongroup.prism | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true); echo "installed versionName: '${V}' (expected '1.0.51')"; test "$V" = "1.0.51" || { echo "FAIL: the installed versionName is '${V}', expected '1.0.51'"; exit 1; }
adb logcat -c
adb shell monkey -p dev.aethongroup.prism -c android.intent.category.LAUNCHER 1
sleep 20
python3 p1051/ui.py tap 'Got it' || true
sleep 1
adb exec-out screencap -p > ev/1-launch.png
adb shell uiautomator dump /sdcard/u0.xml >/dev/null 2>&1; adb pull /sdcard/u0.xml ev/1-launch-ui.xml >/dev/null 2>&1 || true
if grep -q 'AETHON' ev/1-launch-ui.xml; then echo 'uppercase AETHON on screen'; exit 1; fi
python3 p1051/ui.py found 'PRISM' contains
adb shell pidof dev.aethongroup.prism
echo "app rendered with the network on"
adb shell svc wifi disable
adb shell svc data disable
adb shell cmd connectivity airplane-mode enable
adb shell am force-stop dev.aethongroup.prism
sleep 2
adb shell monkey -p dev.aethongroup.prism -c android.intent.category.LAUNCHER 1
sleep 15
python3 p1051/ui.py tap 'Got it' || true
sleep 1
adb exec-out screencap -p > ev/2-offline.png
adb shell uiautomator dump /sdcard/u1.xml >/dev/null 2>&1; adb pull /sdcard/u1.xml ev/2-offline-ui.xml >/dev/null 2>&1 || true
python3 p1051/ui.py found 'PRISM' contains
adb shell pidof dev.aethongroup.prism
echo "app rendered with the network off"
adb logcat -d > ev/logcat.txt || true
# crash-verdict: the marker does not name the process, so the tool reads each block's Process: line.
bash "$(cd "$(dirname "$0")" && pwd)/crash-verdict.sh" ev/logcat.txt dev.aethongroup.prism --gate || exit 1
echo "no fatal exception"
