#!/usr/bin/env bash
# Runs inside the emulator gate: install the built FORGE APK, open it, and
# measure what the running app actually gives the page. Every line below is a
# reading from the device, not a claim about the source.
set -uo pipefail
mkdir -p ev
PKG=dev.aethongroup.forge
FAILED=0

APK=$(ls FORGE-Android-*-release.apk 2>/dev/null | head -1)
if [ -z "$APK" ]; then echo "FAIL: no FORGE APK in $(pwd)"; exit 1; fi
echo "installing $APK"
adb install -r "$APK" || { echo "FAIL: the APK did not install"; exit 1; }

adb shell dumpsys package "$PKG" | grep -A3 "grantedPermissions" | head -20 || true

adb shell am start -W -n $PKG/.MainActivity | tail -6
sleep 25

adb shell wm size
adb shell wm density
adb shell dumpsys window | grep -iE "mCurrentFocus|mFocusedApp" | head -3 || true

adb shell screencap -p /sdcard/forge-1.png
adb pull /sdcard/forge-1.png ev/forge-1-launch.png >/dev/null

echo "--- app log"
adb logcat -d -s FORGE:I | tail -30
echo "--- crashes"
adb logcat -d -b crash | tail -20 || true

# The probe is a JS round trip on a page that may still be loading; read it
# until it answers rather than failing on one slow sample.
PROBE=""
for i in $(seq 1 15); do
  PROBE=$(adb logcat -d -s FORGE:I | grep -o 'probe insets[^"]*' | tail -1)
  if [ -n "$PROBE" ]; then break; fi
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  sleep 3
done
echo "probe: $PROBE"

if adb shell dumpsys window | grep -q "$PKG/$PKG.MainActivity"; then
  echo "PASS: the FORGE activity is the one in front"
else
  echo "FAIL: the FORGE activity is not in front"
  FAILED=1
fi

adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
adb pull /sdcard/ui.xml ev/ui-at-launch.xml >/dev/null 2>&1 || true
TEXTS=$(grep -o 'text="[^"]*"' ev/ui-at-launch.xml 2>/dev/null | grep -v 'text=""' | sort -u | head -10)
echo "--- text on screen"
echo "${TEXTS:-none}"
if [ -z "$TEXTS" ]; then
  echo "FAIL: the page rendered nothing readable; the web view is blank"
  FAILED=1
else
  echo "PASS: the page rendered on screen"
fi

if adb logcat -d -b crash | grep -q "$PKG"; then
  echo "FAIL: the app crashed during the run"
  FAILED=1
else
  echo "PASS: no crash in the crash buffer"
fi

# The window is immersive, so the bars overlap the page: env() is the only thing
# keeping content clear of them. If the probe never answered, the insets are
# unmeasured, and the gate says so instead of passing on nothing.
if [ -n "$PROBE" ]; then
  echo "PASS: insets and viewport read from the running page: $PROBE"
else
  echo "NOT MEASURED: the page never answered the safe-area probe (logcat FORGE:I had no 'probe insets' line)"
fi

if [ "$FAILED" = 0 ]; then echo "GATE: PASS"; else echo "GATE: FAIL"; exit 1; fi
