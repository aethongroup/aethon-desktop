#!/usr/bin/env bash
# HISTORICAL ONE-OFF, NOT A GATE. This script was written to drive one run by hand and is kept for the record.
# It greps the whole logcat buffer for "FATAL EXCEPTION" and exits 1 on a match, which attributes another
# process's crash to the app: the rule for anything that still runs is in tools/release/gate/
# logcat-attribution.sh (the app's own pid, or a line that names the package). Do not copy this pattern.
# The [retired] EON Android 1.12.7 gate's device run, as a script rather than as a reactivecircus
# script: block.
#
# A script: block runs one sh -c per line, so the `set -e` it carried was inert: a failed install could
# be followed by a capture, a launch and a green step. Here errexit is real.
#
# This gate's payload is pinned on the branch gate-eon-android-1127, which is what the job checks out as
# the workspace: the APK, its hashes and eon1127/ come from there, and every path below is relative to
# it. The CODE comes from main, checked out beside it at gatekit/, so that a gate cannot carry a private
# copy of its own logic. The first line below records which code judged this run.
#
#   bash gatekit/tools/device/eon_1127_gate_run.sh        (from the payload tree, gatekit/ beside it)
#
# Needs: adb, a device or emulator, EON-Android.apk in the working directory, eon1127/ui.py.
set -euo pipefail

git -C gatekit rev-parse HEAD | sed 's/^/code: /' || echo 'code: (gatekit is not checked out, nothing recorded)'

mkdir -p ev
adb install -r EON-Android.apk
# A probe reports; it does not judge. || true keeps a missing version line from killing the script at the
# assignment, before this line can say what it found and what it expected.
V=$(adb shell dumpsys package com.aethon.eon | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r' || true)
[ -n "$V" ] || { echo "FAIL: nothing was compared: the installed package reports no versionName"; exit 1; }
echo "installed versionName: '${V}' (expected '1.12.7')"
test "$V" = "1.12.7" || { echo "FAIL: the installed versionName is '${V}', expected '1.12.7'"; exit 1; }

adb logcat -c
adb shell monkey -p com.aethon.eon -c android.intent.category.LAUNCHER 1
sleep 20
python3 eon1127/ui.py tap 'Got it' || true
sleep 1
adb exec-out screencap -p > ev/1-launch.png
# A dump that did not complete leaves the file from the previous run in place, and the grep below would
# then be reading a screen nobody took. The dump and the pull are each named here rather than swallowed.
adb shell uiautomator dump /sdcard/u0.xml >/dev/null 2>&1 || { echo "FAIL: the uiautomator dump did not complete, so the screen check would read a stale file"; exit 1; }
adb pull /sdcard/u0.xml ev/1-launch-ui.xml >/dev/null 2>&1 || { echo "FAIL: the dump could not be pulled off the device, so the screen check would read a stale file"; exit 1; }
if grep -q 'AETHON' ev/1-launch-ui.xml; then echo 'uppercase AETHON on screen'; exit 1; fi
python3 eon1127/ui.py found 'EON' contains
adb shell pidof com.aethon.eon || { echo "FAIL: the app process is not running after the launch with the network on"; exit 1; }
echo "app rendered with the network on"

adb shell svc wifi disable
adb shell svc data disable
adb shell cmd connectivity airplane-mode enable
adb shell am force-stop com.aethon.eon
sleep 2
adb shell monkey -p com.aethon.eon -c android.intent.category.LAUNCHER 1
sleep 15
python3 eon1127/ui.py tap 'Got it' || true
sleep 1
adb exec-out screencap -p > ev/2-offline.png
adb shell uiautomator dump /sdcard/u1.xml >/dev/null 2>&1 || { echo "FAIL: the offline uiautomator dump did not complete, so the screen check would read a stale file"; exit 1; }
adb pull /sdcard/u1.xml ev/2-offline-ui.xml >/dev/null 2>&1 || { echo "FAIL: the offline dump could not be pulled off the device, so the screen check would read a stale file"; exit 1; }
python3 eon1127/ui.py found 'EON' contains
adb shell pidof com.aethon.eon || { echo "FAIL: the app process is not running after the launch with the network off"; exit 1; }
echo "app rendered with the network off"

adb logcat -d > ev/logcat.txt || true
# crash-verdict: the marker does not name the process, so the tool reads each block's Process: line.
bash "$(cd "$(dirname "$0")" && pwd)/crash-verdict.sh" ev/logcat.txt com.aethon.eon --gate || exit 1
echo "no fatal exception"
