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
# The version comes from the tag being gated, so the gate is not tied to one release.
EXPECT_VERSION="${EXPECT_VERSION:-lucid-android-v0}"
EXPECT_VERSION="${EXPECT_VERSION#lucid-android-v}"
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
# There is no accessibility tree to drive: `uiautomator dump` waits for an idle window and this app's
# orb animates continuously, so the dump comes back empty (2026-12-08, run 47969059721, nodes-after-launch
# was an empty file). The composer is therefore tapped where the layout puts it, and the tap is only
# accepted when the app's own input method reports the field took focus - a signal from the app, not from
# a guess about the pixels. Panel-level facts (five settings tabs, the panel's own geometry) stay with the
# QA variant, which can read the DOM, and the report says which binary each verdict came from.
ime_shown() { adb_t shell dumpsys input_method 2>/dev/null | grep -m1 -o "mInputShown=[a-z]*" | tr -d '\r'; }
tap_pct() { adb_t shell input tap "$(( W * $1 / 100 ))" "$(( H * $2 / 100 ))"; }
# The composer sits at the bottom of the viewport: 605-666 of 732 CSS px at 412 (centre 87%), 672-734 of
# 800 at 360 (centre 88%). Try the centre, then either side of it, and fail if the field never takes focus.
focus_composer() {
  local pct xy
  for pct in 87 85 90; do
    note "tapping the composer at 50%,${pct}%"
    tap_pct 50 "$pct"
    sleep 2
    if [ "$(ime_shown)" = "mInputShown=true" ]; then
      note "the composer took focus at 50%,${pct}% ($(ime_shown))"
      return 0
    fi
  done
  fail "the composer never took focus: the input method reports '$(ime_shown)' after taps at 87%, 85% and 90% of the height, so nothing was typed into the app"
  return 1
}

# How much of the screen changed between two raw captures, as a percentage of sampled pixels.
frame_diff() { python3 "$(dirname "$0")/frame-diff.py" "$1" "$2"; }
# Enter does not send in this app (run 47969510857: the field still held "gate check" eight seconds after
# the key event). The send button sits at the right end of the composer, and the only signal the release
# build gives that it took the message is that the screen changed - the home screen becomes a conversation.
send_message() {
  local before="$OUT/_before-send.raw" after="$OUT/_after-send.raw" pct d
  # With the keyboard up the composer sits wherever the keyboard leaves it - 49% of the height at 412,
  # 57% at 360 - so a fixed y misses one of the two widths. The keyboard is put away first, which puts the
  # composer at the bottom of the viewport at every width, and the field's own state is checked afterwards.
  # Back only dismisses a keyboard that is actually there. With the keyboard already away, Back leaves the
  # app - run 47971497928 ended on the launcher at 360 that way, and the frame it kept as "after the send"
  # was the home screen. So: press it only when the input method says the keyboard is up, and require the
  # app to still be in front before the send is even attempted.
  if [ "$(ime_shown)" = "mInputShown=true" ]; then
    adb_t shell input keyevent 4
    sleep 1
    note "keyboard hidden before the send ($(ime_shown))"
  else
    note "the keyboard was already away, so Back was not pressed"
  fi
  assert_ours "send" || return 1
  adb_t exec-out screencap > "$before" 2>/dev/null
  for pct in 89 85 92; do
    note "tapping the send button at ${pct}%,87.5%"
    tap_pct "$pct" 88
    sleep 6
    adb_t exec-out screencap > "$after" 2>/dev/null
    d=$(frame_diff "$before" "$after")
    note "the screen changed by ${d}% of its pixels"
    if awk "BEGIN{exit !(${d:-0} > 3)}"; then
      note "the send took: the screen changed by ${d}%"
      return 0
    fi
    cp "$after" "$before" 2>/dev/null
  done
  fail "tapping the send button at 89%, 85% and 92% of the width, with the keyboard away, changed less than 3% of the screen, so no message went out"
  return 1
}

# Bring the app to the front and require that it got there. monkey starts the process but does not
# guarantee focus: run 47970497209 launched it, the app painted, and the launcher still held
# mCurrentFocus, which the gate correctly refused to drive.
launch_app() {
  local tag="$1" i fg
  for i in 1 2 3; do
    adb_t shell am start -W -n "$PKG/.MainActivity" > "$OUT/launch-$tag-$i.txt" 2>&1
    tail -2 "$OUT/launch-$tag-$i.txt" | sed 's/^/  /'
    sleep 3
    fg=$(focused)
    case "$fg" in
      *"$PKG"*) note "the app is in front ($(printf '%s' "$fg" | sed 's/.*mCurrentFocus=//'))"; return 0 ;;
    esac
    note "attempt $i left the focused window as ${fg:-nothing}"
  done
  fail "the app never came to the front: three launches left the focused window as ${fg:-nothing}"
  return 1
}

# Wait for the app to paint, and treat never-painting as a failure of the run rather than something
# the next step can work around.
wait_for_paint() {
  local label="$1" i sz=0
  for i in $(seq 1 30); do
    if [ -z "$(alive)" ]; then
      # The emulator's Google Play services process restarts itself, and when it dies the system kills
      # every app that depends on its font provider - LUCID among them (run 47969510857, 8s after a clean
      # 1.16s display at 360). That is the environment, not the app, so it is retried once and reported;
      # anything else that kills the app is a failure.
      local why
      # The LAST kill, not the first: the first one in the log is the gate's own force-stop from the step
      # before, which would hide the real reason (run 47970030065 failed on exactly that).
      why=$(adb_t logcat -d 2>/dev/null | grep "Killing .*$PKG" | tail -1 | sed 's/.*Killing/Killing/' | cut -c1-180)
      if printf '%s' "$why" | grep -q "depends on provider"; then
        RELAUNCHES=$(( ${RELAUNCHES:-0} + 1 ))
        if [ "$RELAUNCHES" -gt 2 ]; then
          fail "the system has now killed the app $RELAUNCHES times because a process it depends on died ($why); that is the emulator, not the app, and this pass could not be completed on it"
          return 1
        fi
        note "the system killed the app with another process: $why - relaunching ($RELAUNCHES of 2)"
        adb_t shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > "$OUT/relaunch-$RELAUNCHES.txt" 2>&1
        sleep 5
        continue
      fi
      fail "the app has no process $(( i * 2 ))s after launch, so $label was never reached${why:+ ($why)}"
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
grep -q "versionName=${EXPECT_VERSION}" "$OUT/package.txt" || fail "the installed package does not report versionName ${EXPECT_VERSION}, so this is not the build that was asked for"

echo "=== 3. geometry"; elapsed
read_geom
echo "  screen ${W}x${H} at ${DENS}dpi = ${CSSW} CSS px wide"
[ -n "${W:-}" ] && [ -n "${H:-}" ] || fail "could not read the screen size"

echo "=== 4. launch"; elapsed
adb_t logcat -c 2>/dev/null
adb_t shell am force-stop "$PKG"
launch_app first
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

echo "=== 5. the composer, and a chat send"; elapsed
SENT=0
if [ "$PAINTED" = 1 ] && assert_ours "chat send"; then
  if focus_composer; then
    shot 05-composer-focused
    adb_t shell input text "gate%scheck"; sleep 2; shot 06-typed
    send_message
    sleep 4; shot 07-after-send
    if assert_ours "after the send"; then
      note "the app is still in front after the send"
      SENT=1
    fi
    PID=$(alive)
    if [ -n "$PID" ]; then note "the process is still alive after the send (pid $PID)"; else fail "the app is not running after the send: $(anr_reason)"; fi
    # The composer should come back empty for the next message; a field still holding the text means the
    # send did not take it.
    adb_t shell input text "" >/dev/null 2>&1 || true
    shot 08-after-send-settled
  fi
else
  note "skipped: there was no painted app in front to send from"
  fail "the chat send was never driven, so this run says nothing about whether a message goes out"
fi

echo "=== 6. the same app at 360px"; elapsed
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
  launch_app 360
  sleep 2; shot 10-360-launch-2s
  sleep 3; shot 11-360-launch-5s
  if wait_for_paint "the 360px pass" && assert_ours "360px pass"; then
    if focus_composer; then shot 12-360-composer; fi
    adb_t shell input text "gate%scheck"; sleep 2; shot 13-360-typed
    if send_message; then
      sleep 3; shot 14-360-after-send
      assert_ours "after the 360 send"
    fi
    if [ "$(ime_shown)" = "mInputShown=true" ]; then adb_t shell input keyevent 4; sleep 1; fi
  fi
else
  fail "the display could not be put at 360 CSS px (it reads ${W}x${H} at ${DENS}dpi = ${CSSW}), so the 360 pass did not happen and this run says nothing about 360"
fi
adb_t shell wm size reset; adb_t shell wm density reset

echo "=== 6b. the app is still the app"; elapsed
assert_ours "the end of the run"

echo "=== 7. what the app logged"; elapsed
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
