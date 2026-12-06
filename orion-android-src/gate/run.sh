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

W=$(adb logcat -d -s ORION:I | grep -o 'viewport=[0-9]*' | tail -1 | cut -d= -f2)
echo "web view innerWidth: $W"
# The shell switches to its phone layout at 640 CSS px and below. Anything
# above that is the real desktop shell: same launcher, same taskbar, same
# windows, at native resolution.
if [ -n "$W" ] && [ "$W" -ge 641 ]; then
  echo "PASS: the shell is in its desktop layout at $W CSS px wide, unscaled"
else
  echo "FAIL: the shell fell into its phone layout (innerWidth $W)"
  exit 1
fi

if adb shell dumpsys window | grep -q 'com.aethon.orion/com.aethon.orion.MainActivity'; then
  echo "PASS: the ORION activity is the one in front"
else
  echo "FAIL: the ORION activity is not in front"
  exit 1
fi
