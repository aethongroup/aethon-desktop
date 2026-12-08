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
#
# Two rules this gate learned the hard way, both from one run on 2026-12-08:
#   - Nothing touches the screen until the app has painted. A tap on a WebView that is still
#     first-loading is an input-dispatch ANR waiting to happen, and after the ANR dialog appears a
#     blind tap lands on its Close button, which kills the app. That run then reported "the app died
#     during the chat send" - the harness had killed it. A harness failure that reads as an app
#     failure is worse than no gate.
#   - A geometry change is asserted, not assumed. `wm size` prints the physical size and then the
#     override, so reading the first match reports 1080x1920 even after the override to 360, and a
#     360px pass that never happened reads as a pass.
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
# A frame that came back empty is not a photograph of the app: a hung screencap used to leave three
# 0-byte files in the evidence and the gate carried on. Absence of the gate's own input is a FAIL.
shot() {
  local sz
  adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null
  sz=$(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0)
  echo "  $(elapsed) shot $1.png ($sz bytes)"
  if [ "$sz" -lt 1000 ]; then fail "the screencap for $1 came back empty ($sz bytes), so there is no photograph of the app at that step"; fi
}
alive() { adb_t shell pidof "$PKG" 2>/dev/null | tr -d '\r'; }
resumed() { adb_t shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity|topResumedActivity" | head -2 | tr -d '\r'; }
anr_present() { adb_t shell dumpsys window 2>/dev/null | grep -qi "Application Not Responding"; }
anr_reason() {
  adb_t logcat -d 2>/dev/null | grep -A6 "ANR in $PKG" | grep -m1 "Reason:" | sed 's/.*Reason: //' | cut -c1-160
}
# The effective geometry: the override wins over the physical size, and `wm size` prints both.
read_geom() {
  local out sz dens
  out=$(adb_t shell wm size 2>/dev/null | tr -d '\r')
  sz=$(printf '%s\n' "$out" | grep -oE '[0-9]+x[0-9]+' | tail -1)
  dens=$(adb_t shell wm density 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+' | tail -1)
  W=${sz%x*}; H=${sz#*x}; DENS=${dens:-0}
  CSSW=$(( ${W:-0} * 160 / ${DENS:-1} ))
}
x() { echo $(( W * $1 / 100 )); }
y() { echo $(( H * $1 / 100 )); }
# Refuse to touch the screen while the app is unresponsive: the tap would land on the ANR dialog.
tap_at() {
  if anr_present; then
    fail "an ANR dialog was up before the $3 tap, so the tap would land on it rather than the app: $(anr_reason)"
    return 1
  fi
  adb_t shell input tap "$(x "$1")" "$(y "$2")"
}
# Wait for the app to paint, and treat never-painting as a failure of the run rather than something
# the next step can work around. A blank frame at the deadline is kept as evidence.
wait_for_paint() {
  local label="$1" i sz=0
  for i in $(seq 1 30); do
    if [ -z "$(alive)" ]; then
      fail "the app has no process $(( i * 2 ))s after launch, so $label was never reached"
      return 1
    fi
    if anr_present; then
      fail "the app went unresponsive during first paint, before the gate touched the screen: $(anr_reason)"
      return 1
    fi
    adb_t exec-out screencap -p > "$OUT/_paint.png" 2>/dev/null
    sz=$(stat -c%s "$OUT/_paint.png" 2>/dev/null || echo 0)
    if [ "$sz" -gt 120000 ]; then
      note "the app painted after $(( i * 2 ))s ($sz bytes on screen)"
      return 0
    fi
    sleep 2
  done
  cp "$OUT/_paint.png" "$OUT/00-never-painted.png" 2>/dev/null
  fail "the app never painted: a minute of frames stayed blank (last one $sz bytes, kept as 00-never-painted.png), so nothing below this line was tested"
  return 1
}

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
read_geom
echo "  screen ${W}x${H} at ${DENS}dpi = ${CSSW} CSS px wide"
[ -n "${W:-}" ] && [ -n "${H:-}" ] || fail "could not read the screen size, so no tap below could be placed"

echo "=== 4. launch"; elapsed
adb_t logcat -c 2>/dev/null
adb_t shell am force-stop "$PKG"
adb_t shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > "$OUT/launch.txt" 2>&1
tail -2 "$OUT/launch.txt" | sed 's/^/  /'
sleep 1; shot 01-launch-1s
sleep 1; shot 02-launch-2s
sleep 2; shot 03-launch-4s
sleep 4; shot 04-launch-8s
PAINTED=0
wait_for_paint "the settings panel" && PAINTED=1
PID=$(alive)
if [ -n "$PID" ]; then note "the process is alive (pid $PID)"; else fail "the app has no process after launch: it died or never started"; fi
resumed | tee "$OUT/resumed.txt" | sed 's/^/  /'
grep -q "$PKG" "$OUT/resumed.txt" || fail "the app is not the resumed activity after launch"

echo "=== 5. the settings panel"; elapsed
if [ "$PAINTED" = 1 ]; then
  tap_at 94 6 "settings" && { sleep 2; shot 05-settings-tap; }
  tap_at 50 75 "settings scroll" && { adb_t shell input swipe "$(x 50)" "$(y 75)" "$(x 50)" "$(y 30)" 300; sleep 1; shot 06-settings-scrolled; }
  adb_t shell input swipe "$(x 50)" "$(y 75)" "$(x 50)" "$(y 30)" 300; sleep 1; shot 07-settings-scrolled-2
  adb_t shell input keyevent 4; sleep 1; shot 08-settings-closed
else
  note "skipped: the app never painted, so there was no settings button to tap"
fi

echo "=== 6. a chat send"; elapsed
if [ "$PAINTED" = 1 ] && [ -n "$(alive)" ]; then
  tap_at 50 92 "composer" && { sleep 1; shot 09-composer-focused; }
  adb_t shell input text "gate%scheck"; sleep 1; shot 10-typed
  adb_t shell input keyevent 66; sleep 4; shot 11-after-enter
  adb_t shell input keyevent 4; sleep 1; shot 12-keyboard-hidden
  tap_at 93 92 "send" && { sleep 5; shot 13-after-send-tap; }
  PID=$(alive)
  if [ -n "$PID" ]; then
    note "the process is still alive after the send (pid $PID)"
  else
    fail "the app is not running after the chat send: $(anr_reason)"
  fi
  adb_t shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity" | head -1 | tr -d '\r' | sed 's/^/  /'
else
  note "skipped: there was no running, painted app to send from"
  fail "the chat send was never driven, so this run says nothing about whether a message goes out"
fi

echo "=== 7. the same app at 360px"; elapsed
G360=0
for attempt in 1 2 3; do
  adb_t shell wm size 360x800; adb_t shell wm density 160; sleep 3
  read_geom
  [ "$CSSW" = "360" ] && { G360=1; break; }
  note "the display reads ${W}x${H} at ${DENS}dpi = ${CSSW} CSS px, not 360 - re-applying"
done
echo "  now ${W}x${H} at ${DENS}dpi = ${CSSW} CSS px wide"
if [ "$G360" = 1 ]; then
  adb_t shell am force-stop "$PKG"
  adb_t shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
  sleep 2; shot 14-360-launch-2s
  sleep 3; shot 15-360-launch-5s
  if wait_for_paint "the 360px pass"; then
    tap_at 50 92 "composer at 360" && { sleep 1; shot 16-360-composer; }
    adb_t shell input keyevent 4; sleep 1
  fi
else
  fail "the display could not be put at 360 CSS px (it reads ${W}x${H} at ${DENS}dpi = ${CSSW}), so the 360 pass did not happen and this run says nothing about 360"
fi
adb_t shell wm size reset; adb_t shell wm density reset

echo "=== 8. what the app logged"; elapsed
adb_t logcat -d > "$OUT/logcat.txt" 2>/dev/null
echo "  logcat: $(wc -l < "$OUT/logcat.txt") lines"
if grep -qE "FATAL EXCEPTION|ANR in $PKG|Force finishing activity $PKG" "$OUT/logcat.txt"; then
  grep -nE "FATAL EXCEPTION|ANR in $PKG|Force finishing activity $PKG" "$OUT/logcat.txt" | head -10 | sed 's/^/  /'
  grep -A6 "ANR in $PKG" "$OUT/logcat.txt" | grep -m1 "Reason:" | cut -c1-200 | sed 's/^/  /'
  fail "the log carries a crash or an ANR for $PKG"
else
  note "no crash and no ANR for $PKG in $(wc -l < "$OUT/logcat.txt") lines"
fi
echo "  chromium/Capacitor lines: $(grep -ciE 'chromium|capacitor' "$OUT/logcat.txt" || true)"

echo "=== summary"; elapsed
echo "  screenshots: $(ls "$OUT"/*.png 2>/dev/null | wc -l)"
if [ "$FAILS" -gt 0 ]; then echo "RESULT: $FAILS check(s) failed"; exit 1; fi
echo "RESULT: all checks passed"
