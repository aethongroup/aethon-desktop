#!/usr/bin/env bash
# EON 1.12.5 runtime gate. Runs inside the emulator action as one command.
set -e
mkdir -p ev
adb install -r EON-Android.apk
V=$(adb shell dumpsys package com.aethon.eon | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r')
echo "installed versionName: $V"
test "$V" = "1.12.5"
adb logcat -c
adb shell monkey -p com.aethon.eon -c android.intent.category.LAUNCHER 1
sleep 20
adb exec-out screencap -p > ev/1-dark.png
adb shell uiautomator dump /sdcard/u0.xml >/dev/null 2>&1 || true
adb pull /sdcard/u0.xml ev/1-dark-ui.xml >/dev/null 2>&1 || true
python3 eo1125/dump.py || true
adb shell pidof com.aethon.eon
adb shell am force-stop com.aethon.eon
sleep 2
adb shell monkey -p com.aethon.eon -c android.intent.category.LAUNCHER 1
sleep 3
adb exec-out screencap -p > ev/2-cold-first.png
sleep 12
adb exec-out screencap -p > ev/3-cold-settled.png
adb logcat -d > ev/logcat.txt || true
if grep -q 'FATAL EXCEPTION' ev/logcat.txt; then echo 'FATAL EXCEPTION in logcat'; grep -A20 'FATAL EXCEPTION' ev/logcat.txt | head -40; exit 1; fi
echo "no fatal exception"
echo "gate runtime complete"
