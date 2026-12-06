#!/usr/bin/env bash
# Runs inside the emulator gate: install the built APK, open it, and prove it
# laid the shell out at the desktop width rather than the phone width.
set -euo pipefail
mkdir -p ev

APK=$(ls ORION-Android-*.apk | head -1)
echo "installing $APK"
adb install -r "$APK"

adb shell am start -W -n com.aethon.orion/.MainActivity | tail -5
sleep 25

adb shell wm size
adb shell wm density
adb shell dumpsys window | grep -iE "mCurrentFocus|mFocusedApp" | head -3 || true

adb shell screencap -p /sdcard/orion-1.png
adb pull /sdcard/orion-1.png ev/orion-1-launch.png

echo "--- app log"
adb logcat -d -s ORION:I | tail -40

if adb logcat -d -s ORION:I | grep -q 'viewport=1280'; then
  echo "PASS: the shell laid out at the desktop width (innerWidth 1280)"
else
  echo "FAIL: the shell did not lay out at the desktop width"
  exit 1
fi

if adb shell dumpsys window | grep -q 'com.aethon.orion/com.aethon.orion.MainActivity'; then
  echo "PASS: the ORION activity is the one in front"
else
  echo "FAIL: the ORION activity is not in front"
  exit 1
fi
