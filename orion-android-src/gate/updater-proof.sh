#!/usr/bin/env bash
# Proves the in-app updater end to end on a real Android runtime: install the
# older published build, open it, let it find the newer release on its own,
# tap its own Update now button, and read the installed version back after the
# system installer finished. Nothing here installs the new build by hand.
set -euo pipefail
OLD_TAG=$1
NEW_VER=$2
mkdir -p ev

OLD_APK=$(ls /tmp/old/*.apk | head -1)
echo "older published build under test: $OLD_TAG -> $OLD_APK"
adb install -r "$OLD_APK"
adb shell appops set com.aethon.orion REQUEST_INSTALL_PACKAGES allow
adb shell pm grant com.aethon.orion android.permission.POST_NOTIFICATIONS 2>/dev/null || true
adb shell am start -n com.aethon.orion/.MainActivity
sleep 20
adb shell screencap -p /sdcard/u1.png || true
adb pull /sdcard/u1.png ev/updater-1-prompt.png || true

find_tap() {
  local label
  label=$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null || true
  python3 - "$label" <<'PY' || true
import re, sys
label = sys.argv[1]
try:
    xml = open('/tmp/ui.xml', encoding='utf-8', errors='ignore').read()
except Exception:
    sys.exit(0)
for tag in re.findall(r'<node[^>]*>', xml):
    attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', tag))
    text = (attrs.get('text', '') + ' ' + attrs.get('content-desc', '')).strip().lower()
    bounds = attrs.get('bounds', '')
    if label in text and bounds:
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', bounds)
        if m:
            print((int(m.group(1)) + int(m.group(3))) // 2,
                  (int(m.group(2)) + int(m.group(4))) // 2)
            break
PY
}

echo "--- looking for the app's own update prompt"
COORDS=""
for i in $(seq 1 10); do
  COORDS=$(find_tap "update now")
  [ -z "$COORDS" ] && COORDS=$(find_tap "حدّث")
  [ -n "$COORDS" ] && break
  sleep 4
done
if [ -z "$COORDS" ]; then
  echo "FAIL: the app never offered an update"
  adb logcat -d -s ORION:I | tail -30
  exit 1
fi
echo "PASS: the app offered the update on its own; tapping it at $COORDS"
adb shell input tap $COORDS

echo "--- waiting for the system installer"
INSTALLER=""
for i in $(seq 1 60); do
  if adb shell dumpsys window | grep -qi 'packageinstaller'; then INSTALLER=yes; break; fi
  sleep 5
done
adb shell screencap -p /sdcard/u3.png || true
adb pull /sdcard/u3.png ev/updater-3-installer.png || true
adb logcat -d -s ORION:I | tail -20
if [ -z "$INSTALLER" ]; then
  echo "FAIL: the app never reached the Android installer"
  exit 1
fi
echo "PASS: the app handed the downloaded APK to the Android installer"

echo "--- confirming the install"
for label in "install" "update" "تثبيت" "تحديث"; do
  C=$(find_tap "$label")
  if [ -n "$C" ]; then echo "tapping $label at $C"; adb shell input tap $C; sleep 8; fi
done
sleep 25
adb shell screencap -p /sdcard/u4.png || true
adb pull /sdcard/u4.png ev/updater-4-after.png || true
GOT=$(adb shell dumpsys package com.aethon.orion | grep -m1 versionName | tr -d '\r')
echo "installed now: $GOT"
case "$GOT" in
  *"versionName=$NEW_VER"*) echo "PASS: the app updated itself to $NEW_VER with no manual download" ;;
  *) echo "FAIL: the app is not on $NEW_VER after the update"; adb logcat -d -s ORION:I | tail -30; exit 1 ;;
esac
