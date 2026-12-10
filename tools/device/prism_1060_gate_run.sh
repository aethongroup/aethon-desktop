#!/usr/bin/env bash
# The PRISM Android 1.0.60 gate's device run, as a script rather than as a reactivecircus script: block.
#
# A script: block runs one sh -c per line, so the `set -e` it carried was inert: a failed install could
# be followed by a capture, a launch and a green step. Here errexit is real, and the same code can be run
# by hand against an attached device:
#
#   bash tools/device/prism_1060_gate_run.sh
#
# Needs: adb, PRISM-Android.apk in the working directory, cdp.py, a device or emulator.
set -euo pipefail

# The code that judges, recorded in the log: a payload can be pinned and the gate still be wrong.
git rev-parse HEAD 2>/dev/null | sed 's/^/code: /' || echo 'code: (not a git tree, nothing recorded)'

mkdir -p ev
adb install -r PRISM-Android.apk
# A probe reports; it does not judge. || true keeps a missing version line from killing the script at the
# assignment, before this line can say what it found and what it expected.
V=$(adb shell dumpsys package dev.aethongroup.prism | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true)
[ -n "$V" ] || { echo "FAIL: nothing was compared: the installed package reports no versionName"; exit 1; }
echo "installed versionName: '${V}' (expected '1.0.60')"
test "$V" = "1.0.60" || { echo "FAIL: the installed versionName is '${V}', expected '1.0.60'"; exit 1; }
adb logcat -c
adb shell monkey -p dev.aethongroup.prism -c android.intent.category.LAUNCHER 1
sleep 30
adb exec-out screencap -p > ev/1-launch.png
adb logcat -d > ev/logcat-launch.txt || true
adb shell pidof dev.aethongroup.prism || { echo "FAIL: the app process is not running after launch"; exit 1; }
python3 cdp.py
adb shell svc wifi disable
adb shell svc data disable
adb shell cmd connectivity airplane-mode enable
sleep 5
adb shell am force-stop dev.aethongroup.prism
adb shell monkey -p dev.aethongroup.prism -c android.intent.category.LAUNCHER 1
sleep 25
adb exec-out screencap -p > ev/2-offline.png
adb shell pidof dev.aethongroup.prism || { echo "FAIL: the app does not start with the network off"; exit 1; }
echo "ANDROID FLOW PASS: installed, PRISM shell and controls rendered, launched online and offline"
