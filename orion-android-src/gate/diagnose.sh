#!/usr/bin/env bash
# Why the launcher icons are placeholders on the phone, and why the update check fails.
# Installs the APK under test, opens it, and asks the page what it requested and what
# came back. Nothing here judges the answer; it records it.
set -u

APK="${1:-ORION.apk}"
mkdir -p ev

adb install -r "$APK" || { echo "FAIL: $APK did not install, so there is nothing to observe"; exit 1; }
adb shell appops set com.aethon.orion REQUEST_INSTALL_PACKAGES allow >/dev/null 2>&1 || true
adb logcat -c || true
adb shell am start -n com.aethon.orion/.MainActivity || true

P=""
for i in $(seq 1 30); do
  P=$(adb shell pidof com.aethon.orion | tr -d '\r')
  [ -n "$P" ] && { echo "com.aethon.orion is running as pid $P"; break; }
  sleep 2
done
[ -n "$P" ] || { echo "FAIL: the app never started"; adb logcat -d | tail -30; exit 1; }

sleep 8
adb exec-out screencap -p > ev/diag-1-launch.png || true
echo "--- the page's own URL"
adb shell dumpsys window | grep -m1 mCurrentFocus || true

echo "--- what the page asked for on a cold start"
python3 "$(dirname "$0")/netcapture.py" --out ev/netlog.json || echo "note: netcapture did not finish"

echo "--- the same question from the log, in case the socket missed it"
adb logcat -d > ev/logcat.txt || true
grep -i 'chromium\|ERR_FILE\|CORS\|icons' ev/logcat.txt | tail -40 || true

adb exec-out screencap -p > ev/diag-2-after.png || true
exit 0
