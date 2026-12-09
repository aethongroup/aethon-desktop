#!/bin/bash
# Drive the LUCID island on the emulator after the first capture: grant the overlay permission the
# way a person would in Settings (appops, on a device that has no fingers), relaunch, and then put
# another screen in front of it so the pill has something to float over.
#
# It prints what it did and what the focused window is at each step. It does not decide whether the
# overlay works - the second screenshot does that.
set -u
PKG=dev.lucid.island

echo "--- focus at the start:"
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -2

echo "--- granting SYSTEM_ALERT_WINDOW through appops"
adb shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow
adb shell appops get "$PKG" SYSTEM_ALERT_WINDOW || true

echo "--- relaunching with the permission held"
adb shell am force-stop "$PKG"
sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r'
sleep 8
adb exec-out screencap -p > ev/lucid-relaunched.png 2>/dev/null || true
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -2

echo "--- putting another screen in front: the launcher, then a browser page"
adb shell input keyevent KEYCODE_HOME
sleep 4
adb exec-out screencap -p > ev/lucid-over-home.png 2>/dev/null || true
adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -2

echo "--- overlay windows the app owns, from dumpsys window"
adb shell dumpsys window windows 2>/dev/null | grep -E "Window\{.*$PKG|mOwnerUid" | head -10
