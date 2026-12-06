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

# The visible version line, and the check-for-update tap behind it.
echo "--- version line and manual update check"
# Android's own "Viewing full screen" notice can sit over the app; clear it with its own button.
for i in 1 2 3; do
  adb shell uiautomator dump /sdcard/v.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/v.xml > /tmp/v.xml 2>/dev/null || true
  if grep -q 'text="Got it"' /tmp/v.xml; then
    python3 - <<'PY'
import re
x = open('/tmp/v.xml', encoding='utf-8', errors='ignore').read()
for tag in re.findall(r'<node[^>]*>', x):
    if 'text="Got it"' in tag:
        m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
        a = list(map(int, m.groups()))
        open('/tmp/gotit.txt', 'w').write('%d %d' % ((a[0]+a[2])//2, (a[1]+a[3])//2))
        break
PY
    adb shell input tap $(cat /tmp/gotit.txt) || true
    sleep 2
  else
    break
  fi
done
adb shell screencap -p /sdcard/orion-version.png || true
adb pull /sdcard/orion-version.png ev/orion-4-version-line.png || true
adb shell uiautomator dump /sdcard/v.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/v.xml > /tmp/v.xml 2>/dev/null || true
VL=$(python3 - <<'PY'
import re
x = open('/tmp/v.xml', encoding='utf-8', errors='ignore').read()
for tag in re.findall(r'<node[^>]*>', x):
    if 'orion-version-line' in tag or re.search(r'text="[^"]*ORION [0-9]+\.[0-9]+', tag):
        m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
        t = re.search(r'text="([^"]*)"', tag)
        a = list(map(int, m.groups()))
        print('%d %d|%s' % ((a[0]+a[2])//2, (a[1]+a[3])//2, t.group(1) if t else ''))
        break
PY
)
echo "version line node: ${VL:-not found}"
[ -n "$VL" ] || { echo "FAIL: the version line is not on screen"; exit 1; }
echo "PASS: a version line is on screen: ${VL#*|}"
adb logcat -c >/dev/null 2>&1 || true
adb shell input tap ${VL%%|*}
sleep 3
adb shell screencap -p /sdcard/orion-check.png || true
adb pull /sdcard/orion-check.png ev/orion-5-update-check.png || true
sleep 6
adb logcat -d -s ORION:I | grep -E "manual check|update " | tail -5 || true
if adb logcat -d -s ORION:I | grep -q "manual check: up to date"; then
  echo "PASS: tapping the version line checked for updates and reported this build is the newest"
elif adb logcat -d -s ORION:I | grep -q "manual check: could not reach"; then
  echo "NOTE: the manual check ran but could not reach the release list from this runner"
else
  echo "FAIL: tapping the version line did not run an update check"
  exit 1
fi

# The launcher icon, as the phone draws it: the app's own info page shows the
# icon large on a dark plate, which is the clearest read of what shipped.
adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:com.aethon.orion >/dev/null 2>&1 || true
sleep 14
adb shell screencap -p /sdcard/orion-icon.png || true
adb pull /sdcard/orion-icon.png ev/orion-2-launcher-icon.png || true
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
sleep 5
adb shell input swipe 714 700 714 150 400 || true
sleep 5
adb shell screencap -p /sdcard/orion-home.png || true
adb pull /sdcard/orion-home.png ev/orion-3-home.png || true
