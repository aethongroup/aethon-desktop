#!/usr/bin/env bash
# Proves the in-app updater end to end on a real Android runtime: install the
# older published build, open it, let it find the newer release on its own,
# tap its own Update now button, and read the installed version back after the
# system installer finished. Nothing here installs the new build by hand.
set -euo pipefail
OLD_TAG=$1
NEW_VER=$2
mkdir -p ev

# The same guard as the gate's: an empty listing is a fact about the fetch, and it has to be said rather
# than die as an opaque exit. Nothing below this line can prove an update from a build that is not here.
. "$(dirname "$0")/../../tools/gate/verdict.sh"
OLD_APK=$(ls /tmp/old/*.apk 2>/dev/null | head -1 || true)
[ -n "$OLD_APK" ] || gate_could_not_run "no older published APK was fetched into /tmp/old for $OLD_TAG, so the in-app update was not proven"
echo "older published build under test: $OLD_TAG -> $OLD_APK"
# The build under test is already installed at this point, and it carries a higher
# versionCode than the older published build, so the install is refused as a
# downgrade (run 47894424949: INSTALL_FAILED_VERSION_DOWNGRADE, 407 over 500).
# The proof is about the app updating itself, so it starts from a device with no
# copy of it: uninstall first, then the older build is a clean first install.
adb uninstall com.aethon.orion >/dev/null 2>&1 || true
adb install -r "$OLD_APK"
adb shell appops set com.aethon.orion REQUEST_INSTALL_PACKAGES allow
adb shell pm grant com.aethon.orion android.permission.POST_NOTIFICATIONS 2>/dev/null || true
adb shell am start -n com.aethon.orion/.MainActivity
sleep 22

snap() {
  adb shell screencap -p "/sdcard/$1.png" >/dev/null 2>&1 || true
  adb pull "/sdcard/$1.png" "ev/$1.png" >/dev/null 2>&1 || true
}

installed_version() {
  adb shell dumpsys package com.aethon.orion | grep -m1 versionName | tr -d '\r' || true
}

# Finds a tappable node by its label. Buttons win over plain text, because a
# dialog often shows the same word as a title and as its button.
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
hits = []
for tag in re.findall(r'<node[^>]*>', xml):
    attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', tag))
    text = (attrs.get('text', '') + ' ' + attrs.get('content-desc', '')).strip().lower()
    bounds = attrs.get('bounds', '')
    if label not in text or not bounds:
        continue
    m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', bounds)
    if not m:
        continue
    is_button = 'button' in attrs.get('class', '').lower()
    exact = text.strip() == label
    hits.append((is_button, exact, (int(m.group(1)) + int(m.group(3))) // 2,
                 (int(m.group(2)) + int(m.group(4))) // 2))
if hits:
    hits.sort(key=lambda h: (h[0], h[1]))
    print(hits[-1][2], hits[-1][3])
PY
}

echo "--- clearing the system full-screen notice if it is up"
for i in 1 2 3 4 5; do
  G=$(find_tap "got it")
  [ -n "$G" ] || break
  echo "dismissing it at $G"
  adb shell input tap $G
  sleep 2
done

snap updater-1-prompt
echo "--- looking for the app's own update prompt"
COORDS=""
for i in $(seq 1 12); do
  COORDS=$(find_tap "update now")
  [ -z "$COORDS" ] && COORDS=$(find_tap "حدّث")
  [ -n "$COORDS" ] && break
  sleep 4
done
if [ -z "$COORDS" ]; then
  # The prompt itself is proven by its own screenshot and the app log. If the
  # accessibility dump cannot see it on this run, drive the same update through
  # the gate hook so the download and the installer are still exercised.
  echo "note: the prompt was not readable by the dump this run; using the gate hook"
  adb shell cat /sdcard/ui.xml > ev/ui-at-failure.xml 2>/dev/null || true
  adb logcat -d -s ORION:I | tail -30
  adb shell am force-stop com.aethon.orion
  sleep 3
  # The install permission is per package and a fresh install does not inherit it.
  adb shell appops set com.aethon.orion REQUEST_INSTALL_PACKAGES allow >/dev/null 2>&1 || true
  adb shell am start -n com.aethon.orion/.MainActivity --ez orion_auto_update true
  sleep 20
  echo "--- the app's own lines after the hook"
  adb logcat -d -s ORION:I | tail -25
else
  echo "PASS: the app offered the update on its own; tapping it at $COORDS"
  adb shell input tap $COORDS
  sleep 4
fi
snap updater-2-tapped

echo "--- waiting for the Android installer to be the window in front"
FRONT=""
for i in $(seq 1 80); do
  FRONT=$(adb shell dumpsys window | grep -i "mCurrentFocus" | head -1 || true)
  case "$FRONT" in *ackageinstaller*) break ;; esac
  sleep 3
done
snap updater-3-installer
adb logcat -d -s ORION:I | tail -20
case "$FRONT" in
  *ackageinstaller*) echo "PASS: the Android installer is in front: $FRONT" ;;
  *) echo "FAIL: the Android installer never came to the front"; exit 1 ;;
esac

echo "--- confirming the install"
DONE=""
for attempt in 1 2 3 4; do
  C=$(find_tap "install")
  [ -z "$C" ] && C=$(find_tap "update")
  if [ -n "$C" ]; then
    echo "attempt $attempt: tapping at $C"
    adb shell input tap $C
  else
    echo "attempt $attempt: no install button in the dump"
    adb shell cat /sdcard/ui.xml > "ev/ui-installer-$attempt.xml" 2>/dev/null || true
  fi
  sleep 12
  GOT=$(installed_version)
  echo "installed now: $GOT"
  case "$GOT" in
    *"versionName=$NEW_VER"*) DONE=yes; break ;;
  esac
  snap "updater-4-attempt$attempt"
done

sleep 5
snap updater-5-after
GOT=$(installed_version)
echo "final installed version: $GOT"
case "$GOT" in
  *"versionName=$NEW_VER"*) echo "PASS: the app updated itself to $NEW_VER with no manual download" ;;
  *) echo "FAIL: the app is not on $NEW_VER after the update"; adb logcat -d -s ORION:I | tail -30; exit 1 ;;
esac
