#!/bin/bash
# Drive the LUCID island after the first capture, and answer the one question the code cannot:
# does a tap just outside the pill reach the app underneath it?
#
# The window is WRAP_CONTENT and centred, 86% of the screen width. FLAG_NOT_FOCUSABLE stops it
# taking keyboard focus; it does not stop it eating touches inside its bounds. So the test is:
# put Settings in front, tap above the pill (outside it), and see whether Settings responds -
# the search field takes the tap and the keyboard comes up. Then tap on the pill itself and see
# that the app is what responded.
#
# Every step prints what the system says, so the screenshots are read against facts and not instead
# of them.
set -u
PKG=dev.lucid.island
W=$(adb shell wm size 2>/dev/null | sed -n 's/.*: *\([0-9]*\)x\([0-9]*\).*/\1/p' | tr -d '\r')
H=$(adb shell wm size 2>/dev/null | sed -n 's/.*: *\([0-9]*\)x\([0-9]*\).*/\2/p' | tr -d '\r')
echo "--- screen ${W:-?}x${H:-?}"

echo "--- granting SYSTEM_ALERT_WINDOW through appops"
adb shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow
adb shell appops get "$PKG" SYSTEM_ALERT_WINDOW || true

echo "--- relaunching with the permission held"
adb shell am force-stop "$PKG"
sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r'
sleep 8
adb exec-out screencap -p > ev/lucid-inapp.png 2>/dev/null || true
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -2

echo "--- Settings in front, so the pill has another app to float over"
adb shell am start -W -n com.android.settings/.Settings 2>&1 | tr -d '\r' | head -2
sleep 5
adb exec-out screencap -p > ev/lucid-over-settings.png 2>/dev/null || true
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -2
echo "--- resumed activity before any tap:"
adb shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity" | head -2

# A tap well above the middle of the screen: outside a centred wrap-content pill on any phone.
echo "--- TAP OUTSIDE the pill, high on the screen"
adb shell input tap 540 260
sleep 3
adb exec-out screencap -p > ev/lucid-tap-outside.png 2>/dev/null || true
echo "--- resumed activity after the outside tap:"
adb shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity" | head -2
echo "--- keyboard state after the outside tap:"
adb shell dumpsys input_method 2>/dev/null | grep -E "mInputShown|mIsInputViewShown" | head -3

# And a tap where the pill is, on the middle of the screen.
echo "--- TAP INSIDE where the pill sits, mid-screen"
adb shell input tap 540 1200
sleep 3
adb exec-out screencap -p > ev/lucid-tap-inside.png 2>/dev/null || true
echo "--- resumed activity after the inside tap:"
adb shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity" | head -2

echo "--- windows the app owns"
adb shell dumpsys window windows 2>/dev/null | grep -E "Window\{.*$PKG" | head -6
echo "--- the app's own last log lines"
PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
if [ -n "$PID" ]; then adb logcat -d --pid="$PID" 2>/dev/null | tail -25; else echo "(app is not running)"; fi
