#!/usr/bin/env bash
# What ORION's own shell reports for insets, read off the device.
#
# The shell prints one line per change to the page console:
#   [insets] padTop=N padBottom=N padLeft=N padRight=N vh=.. vw=.. dpr=.. host=.. at=<why>
# The wrapper writes every console line to logcat under the ORION tag, so the
# reading is the log's, not a claim about the code. Portrait and landscape are
# both taken, and the activity's own orientation is printed beside them: the
# wrapper's manifest locks the activity to landscape, so a portrait reading is
# only possible if the device can turn it, and the run says which happened.
set -u
mkdir -p ev
APK=$(ls ORION-Android-*.apk *.apk 2>/dev/null | head -1)
echo "--- ORION insets reading: $APK"
[ -n "$APK" ] || { echo "FAIL: no APK to install"; exit 1; }
PKG=com.aethon.orion
ACT=$PKG/.MainActivity

adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1 || true
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
adb install -r "$APK" >/tmp/install.txt 2>&1 || adb install "$APK" >>/tmp/install.txt 2>&1
tail -2 /tmp/install.txt

rotate() {
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1 || true
  adb shell settings put system user_rotation "$1" >/dev/null 2>&1 || true
}

grab() {
  local label=$1
  adb logcat -d -s ORION:I > "/tmp/orion-$label.txt" 2>/dev/null || true
  echo "--- [$label] the shell's own insets line"
  grep -o "\[insets\].*" "/tmp/orion-$label.txt" | tail -3 || echo "(none)"
  echo "--- [$label] console lines logged: $(grep -c 'console ' "/tmp/orion-$label.txt")"
  echo "--- [$label] host= present in the insets line: $(grep -c 'host=' "/tmp/orion-$label.txt")"
  echo "--- [$label] the wrapper's own insets line"
  grep "insets status=" "/tmp/orion-$label.txt" | tail -2 || echo "(none)"
  echo "--- [$label] screen and activity orientation"
  adb shell dumpsys window 2>/dev/null | grep -m2 -E "mCurrentFocus|mFocusedApp" || true
  adb shell dumpsys activity activities 2>/dev/null | grep -m3 -E "mOrientation|requestedOrientation|screenOrientation" || true
  adb exec-out screencap -p > "ev/$label.png" 2>/dev/null || true
  adb shell wm size | tr -d '\r' | sed 's/^/    screen: /'
}

rotate 0
sleep 2
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$ACT" >/tmp/start.txt 2>&1 || true
grep -E "Status|Activity" /tmp/start.txt | tr '\n' ' ' | sed 's/^/launch: /'
echo
sleep 14
grab portrait

rotate 1
sleep 10
grab landscape

rotate 0
sleep 10
grab portrait-again

echo "--- the reading"
grep -ho "\[insets\].*" /tmp/orion-*.txt | sort -u
