#!/usr/bin/env bash
# The published LUCID APK, opened on an emulator, photographed at every step.
#
# The build checks prove the file is the file: aapt2 reads the version back, the tree matches the
# payload byte for byte, the published bytes match the local ones, the route serves them. None of
# that proves the app opens, and a build that fails on his phone is worse than no build. So this
# installs the PUBLISHED asset - not the local build - and drives it: launch, a chat send, the
# settings panel, and the same app at a 360px width.
#
# The LUCID wrapper does not enable WebView debugging, so there is no DevTools socket to ask the
# page anything (ORION's does, which is how its bridge probes work). Everything here is adb input
# and a photograph, and the photographs are the evidence: they are uploaded whatever happens.
set -u
PKG=com.aethon.lucid
APK="${APK:?set APK to the published apk path}"
OUT="${OUT:-/tmp/lucid-device}"
ADB="${ADB:-adb}"
T0=$(date +%s)
elapsed() { echo "+$(( $(date +%s) - T0 ))s"; }
# Every adb call is capped: a hung screencap or install must fail in a minute, not hold the gate open
# for fifteen, which is how a gate stops being run.
adb_t() { timeout "${ADB_TIMEOUT:-90}" "$ADB" "$@"; }
FAILS=0
mkdir -p "$OUT"
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
note() { echo "  $*"; }
shot() { adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; echo "  $(elapsed) shot $1.png ($(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0) bytes)"; }
alive() { adb_t shell pidof "$PKG" 2>/dev/null | tr -d '\r'; }
resumed() { adb_t shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity|topResumedActivity" | head -2 | tr -d '\r'; }

echo "=== 1. the file being installed"; elapsed
ls -l "$APK"
sha256sum "$APK"

echo "=== 2. install"; elapsed
adb_t install -r "$APK" > "$OUT/install.txt" 2>&1
cat "$OUT/install.txt"
grep -q "Success" "$OUT/install.txt" || fail "adb install did not report Success"
adb_t shell dumpsys package "$PKG" 2>/dev/null | grep -E "versionName|versionCode|lastUpdateTime" | head -4 | tee "$OUT/package.txt" | sed 's/^/  /'
grep -q "versionName=1.9.49" "$OUT/package.txt" || fail "the installed package does not report versionName 1.9.49"

echo "=== 3. geometry"; elapsed
SIZE=$(adb_t shell wm size 2>/dev/null | grep -oE '[0-9]+x[0-9]+' | head -1)
W=${SIZE%x*}; H=${SIZE#*x}
DENS=$(adb_t shell wm density 2>/dev/null | grep -oE '[0-9]+' | head -1)
echo "  screen ${W}x${H} at ${DENS}dpi = $(( W * 160 / DENS )) CSS px wide"
[ -n "$W" ] && [ -n "$H" ] || fail "could not read the screen size, so no tap below could be placed"
x() { echo $(( W * $1 / 100 )); }
y() { echo $(( H * $1 / 100 )); }

echo "=== 4. launch"; elapsed
adb_t logcat -c 2>/dev/null
adb_t shell am force-stop "$PKG"
adb_t shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > "$OUT/launch.txt" 2>&1
tail -2 "$OUT/launch.txt" | sed 's/^/  /'
sleep 1; shot 01-launch-1s
sleep 1; shot 02-launch-2s
sleep 2; shot 03-launch-4s
sleep 4; shot 04-launch-8s
PID=$(alive)
if [ -n "$PID" ]; then note "the process is alive at 8s (pid $PID)"; else fail "the app has no process 8 seconds after launch: it died or never started"; fi
resumed | tee "$OUT/resumed.txt" | sed 's/^/  /'
grep -q "$PKG" "$OUT/resumed.txt" || fail "the app is not the resumed activity after launch"

echo "=== 5. the settings panel"; elapsed
adb_t shell input tap "$(x 94)" "$(y 6)"; sleep 2; shot 05-settings-tap
adb_t shell input swipe "$(x 50)" "$(y 75)" "$(x 50)" "$(y 30)" 300; sleep 1; shot 06-settings-scrolled
adb_t shell input swipe "$(x 50)" "$(y 75)" "$(x 50)" "$(y 30)" 300; sleep 1; shot 07-settings-scrolled-2
adb_t shell input keyevent 4; sleep 1; shot 08-settings-closed

echo "=== 6. a chat send"; elapsed
adb_t shell input tap "$(x 50)" "$(y 92)"; sleep 1; shot 09-composer-focused
adb_t shell input text "gate%scheck"; sleep 1; shot 10-typed
adb_t shell input keyevent 66; sleep 4; shot 11-after-enter
adb_t shell input keyevent 4; sleep 1; shot 12-keyboard-hidden
adb_t shell input tap "$(x 93)" "$(y 92)"; sleep 5; shot 13-after-send-tap
PID=$(alive)
if [ -n "$PID" ]; then note "the process is still alive after the send (pid $PID)"; else fail "the app died during the chat send"; fi
adb_t shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity" | head -1 | tr -d '\r' | sed 's/^/  /'

echo "=== 7. the same app at 360px"; elapsed
adb_t shell wm size 360x800; adb_t shell wm density 160; sleep 2
SIZE=$(adb_t shell wm size 2>/dev/null | grep -oE '[0-9]+x[0-9]+' | head -1)
DENS=$(adb_t shell wm density 2>/dev/null | grep -oE '[0-9]+' | head -1)
W=${SIZE%x*}; H=${SIZE#*x}
echo "  now ${SIZE} at ${DENS}dpi = $(( W * 160 / DENS )) CSS px wide"
adb_t shell am force-stop "$PKG"
adb_t shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
sleep 2; shot 14-360-launch-2s
sleep 3; shot 15-360-launch-5s
adb_t shell input tap "$(x 50)" "$(y 92)"; sleep 1; shot 16-360-composer
adb_t shell input keyevent 4; sleep 1
adb_t shell wm size reset; adb_t shell wm density reset

echo "=== 8. what the app logged"; elapsed
adb_t logcat -d > "$OUT/logcat.txt" 2>/dev/null
echo "  logcat: $(wc -l < "$OUT/logcat.txt") lines"
if grep -qE "FATAL EXCEPTION|ANR in $PKG|Force finishing activity $PKG" "$OUT/logcat.txt"; then
  grep -nE "FATAL EXCEPTION|ANR in $PKG|Force finishing activity $PKG" "$OUT/logcat.txt" | head -10 | sed 's/^/  /'
  fail "the log carries a crash or an ANR for $PKG"
else
  note "no FATAL EXCEPTION, no ANR in the log"
fi
grep -cE "chromium|Capacitor" "$OUT/logcat.txt" 2>/dev/null | sed 's/^/  chromium\/Capacitor lines: /'

echo "=== summary"; elapsed
ls -1 "$OUT"/*.png | wc -l | sed 's/^/  screenshots: /'
if [ "$FAILS" -gt 0 ]; then echo "RESULT: $FAILS check(s) failed"; exit 1; fi
echo "RESULT: no check failed. The screenshots are the evidence for what the app actually drew."
