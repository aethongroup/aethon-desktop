#!/usr/bin/env bash
# LUCID v53 runtime gate. Runs inside the emulator action as one command.
set -e
mkdir -p ev
adb install -r LUCID-Android.apk
V=$(adb shell dumpsys package com.aethon.lucid | grep -m1 -o 'versionName=[^ ]*' | cut -d= -f2 | tr -d '\r')
echo "installed versionName: $V"
test "$V" = "1.9.3"
adb logcat -c
adb shell monkey -p com.aethon.lucid -c android.intent.category.LAUNCHER 1
sleep 20
python3 lv53/ui.py tap 'Got it' || true
sleep 1
adb exec-out screencap -p > ev/1-dark.png
adb shell uiautomator dump /sdcard/u0.xml >/dev/null 2>&1 || true
adb pull /sdcard/u0.xml ev/1-dark-ui.xml >/dev/null 2>&1 || true
echo "--- visible text, dark ---"
python3 lv53/dump.py || true
python3 lv53/ui.py found 'LUCID' contains
adb shell pidof com.aethon.lucid
python3 lv53/ui.py tap 'Theme' || echo "theme control not found"
sleep 3
adb exec-out screencap -p > ev/2-light.png
sleep 5
adb exec-out screencap -p > ev/3-light-later.png
adb shell uiautomator dump /sdcard/u1.xml >/dev/null 2>&1 || true
adb pull /sdcard/u1.xml ev/2-light-ui.xml >/dev/null 2>&1 || true
echo "--- visible text, light ---"
python3 lv53/dump.py || true
adb shell am force-stop com.aethon.lucid
sleep 2
adb shell monkey -p com.aethon.lucid -c android.intent.category.LAUNCHER 1
sleep 3
adb exec-out screencap -p > ev/4-cold-first-frames.png
sleep 12
adb exec-out screencap -p > ev/5-cold-settled.png
adb shell pidof com.aethon.lucid
adb logcat -d > ev/logcat.txt || true
if grep -q 'FATAL EXCEPTION' ev/logcat.txt; then echo 'FATAL EXCEPTION in logcat'; grep -A20 'FATAL EXCEPTION' ev/logcat.txt | head -40; exit 1; fi
echo "no fatal exception"
echo "gate runtime complete"
