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
# page anything (ORION's does, which is how its bridge probes work). Everything here goes through the
# accessibility tree and a photograph, and the photographs are the evidence: they upload whatever
# happens.
#
# Three rules this gate learned the hard way, all on 2026-12-08:
#   - Nothing touches the screen until the app has painted. A tap on a WebView that is still
#     first-loading is an input-dispatch ANR waiting to happen, and once the ANR dialog is up a blind
#     tap lands on its Close button. That run reported "the app died during the chat send"; the
#     harness had killed it.
#   - Controls are found by name, never by a percentage of the screen. A percentage tap cannot tell
#     "the control is not there" from "I tapped empty space": the next run tapped 94%/6% for the
#     settings gear, missed, pressed BACK, exited to the launcher, and then typed into Google Search
#     while reporting "all checks passed".
#   - The app has to be in front before every step, not once after launch. One assertion at launch
#     followed by twelve blind taps is how a green run ends up measuring the launcher.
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
# A frame that came back empty is not a photograph of the app: absence of the gate's own input is a FAIL.
shot() {
  local sz
  adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null
  sz=$(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0)
  echo "  $(elapsed) shot $1.png ($sz bytes)"
  if [ "$sz" -lt 1000 ]; then fail "the screencap for $1 came back empty ($sz bytes), so there is no photograph of the app at that step"; fi
}
alive() { adb_t shell pidof "$PKG" 2>/dev/null | tr -d '\r'; }
resumed() { adb_t shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity|topResumedActivity" | head -2 | tr -d '\r'; }
focused() { adb_t shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'; }
anr_present() { adb_t shell dumpsys window 2>/dev/null | grep -qi "Application Not Responding"; }
anr_reason() {
  adb_t logcat -d 2>/dev/null | grep -A6 "ANR in $PKG" | grep -m1 "Reason:" | sed 's/.*Reason: //' | cut -c1-160
}
# The app has to be the focused window for a step to be about the app at all.
assert_ours() {
  local fg
  fg=$(focused)
  case "$fg" in
    *"$PKG"*) return 0 ;;
  esac
  fail "the app is not in front before the $1 step (focused window: ${fg:-none}), so that step would drive whatever is in front instead"
  return 1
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
ui_dump() {
  adb_t shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb_t shell cat /sdcard/ui.xml 2>/dev/null | tr -d '\r'
}
# Every node the app exposes, so a control the gate cannot find is a readable list rather than a guess.
nodes() {
  ui_dump | python3 -c 'import sys, xml.etree.ElementTree as ET
try: root = ET.fromstring(sys.stdin.read())
except Exception as e:
    print("  unparseable ui dump: %s" % e); sys.exit(0)
for n in root.iter("node"):
    t = (n.get("text") or "").strip(); d = (n.get("content-desc") or "").strip()
    if t or d: print("  node text=%r desc=%r bounds=%s" % (t, d, n.get("bounds")))'
}
find_node() {
  ui_dump | python3 -c 'import sys, re, xml.etree.ElementTree as ET
needle = sys.argv[1].lower()
try: root = ET.fromstring(sys.stdin.read())
except Exception: sys.exit(1)
for n in root.iter("node"):
    s = ((n.get("text") or "") + " " + (n.get("content-desc") or "")).lower()
    m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", n.get("bounds") or "")
    if needle in s and m:
        print((int(m.group(1)) + int(m.group(3))) // 2, (int(m.group(2)) + int(m.group(4))) // 2); break' "$1"
}
tap_name() {
  local xy
  if anr_present; then fail "an ANR dialog was up before the $2 tap: $(anr_reason)"; return 1; fi
  xy=$(find_node "$1")
  if [ -z "$xy" ]; then
    fail "no control matching '$1' on screen for the $2 step, so it was not driven; the nodes on screen are listed above"
    return 1
  fi
  note "tapping '$1' at $xy for the $2 step"
  adb_t shell input tap $xy
}
# Wait for the app to paint, and treat never-painting as a failure of the run rather than something
# the next step can work around.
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
[ -n "${W:-}" ] && [ -n "${H:-}" ] || fail "could not read the screen size"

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
nodes | tee "$OUT/nodes-after-launch.txt" | head -40

echo "=== 5. the settings panel"; elapsed
if [ "$PAINTED" = 1 ] && assert_ours "settings panel"; then
  OPENED=""
  for cand in Settings Menu General Appearance; do
    if [ -n "$(find_node "$cand")" ]; then OPENED="$cand"; break; fi
  done
  if [ -n "$OPENED" ] && tap_name "$OPENED" "settings panel"; then
    sleep 2; shot 05-settings-tap
    nodes > "$OUT/nodes-settings.txt"; head -25 "$OUT/nodes-settings.txt"
    grep -qiE "Appearance|Permissions|About" "$OUT/nodes-settings.txt" \
      || fail "the settings panel did not show its own tabs after tapping '$OPENED', so it did not open"
    assert_ours "closing settings" && adb_t shell input keyevent 4
    sleep 1; shot 06-settings-closed
  else
    fail "no settings control could be found by name (tried Settings, Menu, General, Appearance); the node list is in nodes-after-launch.txt"
  fi
else
  note "skipped: there was no painted app in front to open settings on"
fi

echo "=== 6. a chat send"; elapsed
if [ "$PAINTED" = 1 ] && assert_ours "chat send"; then
  if tap_name "Message Lucid" "composer"; then
    sleep 1; shot 07-composer-focused
    adb_t shell input text "gate%scheck"; sleep 1; shot 08-typed
    # Enter sends in this app; the QA probe drove the same path through the DOM and saw the message
    # node appear, so the release build is held to the same event rather than to a send-button pixel.
    adb_t shell input keyevent 66; sleep 6; shot 09-after-send
    assert_ours "after the send" && note "the app is still in front after the send"
    nodes > "$OUT/nodes-after-send.txt"; head -25 "$OUT/nodes-after-send.txt"
    grep -qi "gate check" "$OUT/nodes-after-send.txt" \
      || fail "the text that was typed never appeared on screen as a message, so the send was not driven"
    grep -qi "Message Lucid" "$OUT/nodes-after-send.txt" \
      || fail "the composer is gone after the send, so the app did not return to its own screen"
  fi
else
  note "skipped: there was no painted app in front to send from"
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
  sleep 2; shot 10-360-launch-2s
  sleep 3; shot 11-360-launch-5s
  if wait_for_paint "the 360px pass" && assert_ours "360px pass"; then
    nodes > "$OUT/nodes-360.txt"; head -20 "$OUT/nodes-360.txt"
    tap_name "Message Lucid" "composer at 360" && { sleep 1; shot 12-360-composer; }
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
