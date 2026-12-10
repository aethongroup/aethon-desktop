#!/bin/bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# The first screen of Nur, and the log that goes with it.
#
# The APK he installed rendered "تعذّر تحميل المحتوى" because twelve of the thirteen scripts its page
# asks for were not in the package, so window.MK_INDEX was undefined and the home rendered no cards.
# Nothing threw, so the crash buffer was empty and the pass was called green. So this asks the
# question that failure never asked: after the splash, is there a screen with cards on it, and what
# does the log say in the first half-minute of the process.
set -u
PKG=com.aethon.nur

echo "--- clearing the log so the launch is the only thing in it"
adb logcat -c >/dev/null 2>&1 || true

echo "--- launch and hold the log open"
adb shell am force-stop "$PKG"
sleep 2
adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' | grep -E 'Status|TotalTime' | head -3

for t in 5 10 20 30; do
  sleep 5
  adb exec-out screencap -p > "ev/nur-$t.png" 2>/dev/null || true
  echo "--- at ~${t}s: focused window: $(adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus' | head -1 | tr -d '\r')"
done

echo "--- what the page drew: the text on screen at 30s"
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/ui.xml 2>/dev/null > ev/nur-ui.xml || true
tr '>' '>\n' < ev/nur-ui.xml | grep -oE 'text="[^"]+"' | grep -v 'text=""' | head -30

echo "--- the app's own log, first thirty seconds"
PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
echo "    pid: ${PID:-none (the app is gone)}"
if [ -n "$PID" ]; then
  adb logcat -d --pid="$PID" 2>/dev/null | grep -viE 'nativeloader|GraphicsEnvironment|CompatibilityChange|ziparchive' | head -60
fi

echo "--- every error-level line since the launch"
adb logcat -d 2>/dev/null | grep -E "^[0-9]{2}-[0-9]{2} [0-9:.]+ +[0-9]+ +[0-9]+ E " | head -20 || echo "    (none)"

echo "--- the crash buffer"
adb logcat -d -b crash 2>/dev/null | head -20 || echo "    (empty)"

echo "--- the page's own lines about what it loaded"
adb logcat -d 2>/dev/null | grep -iE 'MK_INDEX|could not load|تعذّر|console|chromium' | head -20 || echo "    (none)"

echo "--- the app's own first-paint lines"
if [ -n "$PID" ]; then adb logcat -d --pid="$PID" 2>/dev/null | grep -iE 'firstframe|pagepaint|build stamp|files=' | head -10; fi
