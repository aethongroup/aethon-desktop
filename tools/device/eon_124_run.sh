#!/usr/bin/env bash
# HISTORICAL ONE-OFF, NOT A GATE. This script was written to drive one run by hand and is kept for the record.
# It greps the whole logcat buffer for "FATAL EXCEPTION" and exits 1 on a match, which attributes another
# process's crash to the app: the rule for anything that still runs is in tools/release/gate/
# logcat-attribution.sh (the app's own pid, or a line that names the package). Do not copy this pattern.
# The retired eon-android-124 gate's device run, as a script rather than as a reactivecircus script: block.
# Retired or not, it is dispatchable, and the block ran one sh -c per line: the `set -e` at its top set
# errexit in a process that exited immediately, so an install that failed was followed by the launch and
# the rows after it described an app that was never installed.
#
#   bash tools/device/eon_124_run.sh
#
# The APK is EON-Android.apk in the workspace root.
set -euo pipefail

# The code that judges, recorded in the log: a payload can be pinned and the gate still be wrong.
git rev-parse HEAD 2>/dev/null | sed 's/^/code: /' || echo 'code: (not a git tree, nothing recorded)'

command -v adb >/dev/null 2>&1 || { echo "NOT MEASURED: adb is not on this runner, so nothing on the device was read"; exit 3; }
[ -f EON-Android.apk ] || { echo "NOT MEASURED: EON-Android.apk is not in the workspace, so there was nothing to install"; exit 3; }

mkdir -p ev
adb install -r EON-Android.apk
# A probe reports; it does not judge. || true keeps a missing version line from killing
# the step at the assignment, before this line can say what it found and what it expected.
V=$(adb shell dumpsys package com.aethon.eon | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true); [ -n "$V" ] || { echo "FAIL: nothing was compared: the installed package reports no versionName"; exit 1; }
V=$(adb shell dumpsys package com.aethon.eon | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true); echo "installed versionName: '${V}' (expected '1.12.4')"; test "$V" = "1.12.4" || { echo "FAIL: the installed versionName is '${V}', expected '1.12.4'"; exit 1; }
adb logcat -c
adb shell monkey -p com.aethon.eon -c android.intent.category.LAUNCHER 1
sleep 20
python3 eon124/ui.py tap 'Got it' || true
sleep 1
adb exec-out screencap -p > ev/1-launch.png
adb logcat -d > ev/logcat-launch.txt || true
(grep -A30 'FATAL EXCEPTION' ev/logcat-launch.txt | head -60) || true
(grep -i -E 'com.aethon.eon|chromium|Capacitor|AndroidRuntime|Process .* died' ev/logcat-launch.txt | tail -40) || true
adb shell uiautomator dump /sdcard/u0.xml >/dev/null 2>&1; adb pull /sdcard/u0.xml ev/1-launch-ui.xml >/dev/null 2>&1 || true
if grep -q 'AETHON' ev/1-launch-ui.xml; then echo 'uppercase AETHON on screen'; exit 1; fi
python3 eon124/ui.py found 'EON' contains
adb shell pidof com.aethon.eon
echo "app rendered with the network on"
adb shell svc wifi disable
adb shell svc data disable
adb shell cmd connectivity airplane-mode enable
adb shell am force-stop com.aethon.eon
sleep 2
adb shell monkey -p com.aethon.eon -c android.intent.category.LAUNCHER 1
sleep 15
python3 eon124/ui.py tap 'Got it' || true
sleep 1
adb exec-out screencap -p > ev/2-offline.png
adb shell uiautomator dump /sdcard/u1.xml >/dev/null 2>&1; adb pull /sdcard/u1.xml ev/2-offline-ui.xml >/dev/null 2>&1 || true
python3 eon124/ui.py found 'EON' contains
adb shell pidof com.aethon.eon
echo "app rendered with the network off"
adb logcat -d > ev/logcat.txt || true
# crash-verdict: the marker does not name the process, so the tool reads each block's Process: line.
bash "$(cd "$(dirname "$0")" && pwd)/crash-verdict.sh" ev/logcat.txt com.aethon.eon --gate || exit 1
echo "no fatal exception"
