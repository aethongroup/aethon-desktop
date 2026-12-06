#!/usr/bin/env bash
# Runs inside the emulator gate for المهدي: install, open, and prove it came up
# on the real site with the Arabic name, without a browser bar.
set -euo pipefail
mkdir -p ev

APK=$(ls Almahdy-Android-*.apk | head -1)
echo "installing $APK"
adb install -r "$APK"

adb shell am start -W -n com.aethon.almahdy/.MainActivity | tail -5
sleep 20

adb shell screencap -p /sdcard/almahdy-1.png || true
adb pull /sdcard/almahdy-1.png ev/almahdy-1-launch.png || true

echo "--- app log"
adb logcat -d -s ALMAHDY:I > /tmp/almahdy-logcat.txt 2>/dev/null || true
tail -20 /tmp/almahdy-logcat.txt

if grep -q 'loaded=https://almahdy-store.pages.dev' /tmp/almahdy-logcat.txt; then
  echo "PASS: the app loaded the store site"
else
  echo "FAIL: the app never reported loading the store site"
  exit 1
fi

adb shell dumpsys window > /tmp/almahdy-window.txt 2>/dev/null || true
if grep -q 'com.aethon.almahdy/com.aethon.almahdy.MainActivity' /tmp/almahdy-window.txt; then
  echo "PASS: the app is the window in front"
else
  echo "FAIL: the app is not in front"
  exit 1
fi

# The launcher icon, as the phone draws it, plus the home screen.
adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:com.aethon.almahdy >/dev/null 2>&1 || true
sleep 14
adb shell screencap -p /sdcard/almahdy-icon.png || true
adb pull /sdcard/almahdy-icon.png ev/almahdy-2-icon.png || true
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
sleep 5
adb shell screencap -p /sdcard/almahdy-home.png || true
adb pull /sdcard/almahdy-home.png ev/almahdy-3-home.png || true
