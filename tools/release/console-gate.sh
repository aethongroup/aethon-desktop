#!/usr/bin/env bash
# Does the page's console reach logcat? Installed, launched, read.
#
# env: PKG (package id), CTAG (logcat tag the wrapper writes console under),
#      SECS (how long to let the page run, default 20)
set -u
mkdir -p ev
PKG=${PKG:?console-gate.sh needs PKG}
CTAG=${CTAG:?console-gate.sh needs CTAG}
SECS=${SECS:-20}
APK=$(ls ./*.apk 2>/dev/null | head -1)
echo "--- console gate: $APK -> $PKG, tag $CTAG"
[ -n "$APK" ] || { echo "FAIL: no APK to install"; exit 1; }

adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1 || true
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
adb install -r "$APK" >/tmp/install.txt 2>&1 || adb install "$APK" >>/tmp/install.txt 2>&1
tail -2 /tmp/install.txt

adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb logcat -c >/dev/null 2>&1 || true
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/tmp/monkey.txt 2>&1 || true
tail -2 /tmp/monkey.txt
sleep "$SECS"

adb logcat -d > /tmp/all-log.txt 2>/dev/null || true
adb logcat -d -s "$CTAG":I > /tmp/console.txt 2>/dev/null || true
cp /tmp/console.txt ev/console.txt 2>/dev/null || true
cp /tmp/all-log.txt ev/all-log.txt 2>/dev/null || true
adb shell dumpsys window 2>/dev/null | grep -m2 -E "mCurrentFocus|mFocusedApp" | tee ev/focus.txt || true
adb exec-out screencap -p > ev/launch.png 2>/dev/null || true

N=$(grep -c "console" /tmp/console.txt 2>/dev/null || echo 0)
echo "--- console lines under $CTAG: $N"
grep "console" /tmp/console.txt 2>/dev/null | head -12
echo "--- console lines anywhere in the log: $(grep -ci "console" /tmp/all-log.txt 2>/dev/null || echo 0)"
grep -i "console" /tmp/all-log.txt 2>/dev/null | grep -v "^---------" | head -8

if [ "${N:-0}" -lt 1 ]; then
  echo "FAIL: the page's console did not reach logcat under $CTAG in ${SECS}s of a real launch"
  exit 1
fi
echo "PASS: $N console line(s) from a real launch reached logcat under $CTAG"
