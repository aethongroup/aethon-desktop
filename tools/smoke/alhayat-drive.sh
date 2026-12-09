#!/bin/bash
# Drive Al-Hayat 2.5 the way a person does: type a name, press Enter, land in the room, then kill
# the app and open it again to see whether it goes straight back in.
#
# Coordinates are for the 1080x2400 profile the run uses, read off the first capture of run
# 48426633220: the name field sits at about y=435 and the Enter button at about y=613, both centred.
# Every step captures and prints the focused window, so the claim "it remembers" is a screenshot and
# not a sentence.
set -u
PKG=com.datum.alhayat

echo "--- the first screen, before any input"
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -2

echo "--- tap the name field and type"
adb shell input tap 540 435
sleep 2
adb shell input text "Mina"
sleep 2
adb exec-out screencap -p > ev/ah-typed.png 2>/dev/null || true

echo "--- press Enter"
adb shell input tap 540 613
sleep 10
adb exec-out screencap -p > ev/ah-after-enter.png 2>/dev/null || true
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -2

echo "--- what the app says it did"
PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
if [ -n "$PID" ]; then adb logcat -d --pid="$PID" 2>/dev/null | tail -25; fi

echo "--- kill it and open it again: does it go straight in"
adb shell am force-stop "$PKG"
sleep 3
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | tr '\n' ' '
echo
sleep 10
adb exec-out screencap -p > ev/ah-relaunch.png 2>/dev/null || true
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -2
PID2=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
if [ -n "$PID2" ]; then
  echo "--- the second launch, from the app's own log"
  adb logcat -d --pid="$PID2" 2>/dev/null | tail -20
fi
