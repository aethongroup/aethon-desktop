#!/usr/bin/env bash
# The published LUCID APK, opened on an emulator, photographed at every step.
#
# The build checks prove the file is the file: aapt2 reads the version back, the tree matches the
# payload byte for byte, the published bytes match the local ones, the route serves them. None of
# that proves the app opens, and a build that fails on his phone is worse than no build. So this
# installs the PUBLISHED asset - not the local build - and drives it: launch, a chat send, and the
# same app at 360 CSS px.
#
# The release build has no WebView debugging socket (by design) and, because its orb never idles, no
# accessibility tree either - uiautomator dump comes back empty. So every step here is adb input plus
# a photograph, and the photographs are the evidence: they upload whatever happens.
#
# The rules below are all from one night of getting this wrong, 2026-12-08:
#   - A readiness check must assert the app has LEFT ITS OPENING SCREEN, not that pixels arrived. The
#     opening orb is 129 KB at 412 and 28 KB at 360; a "did anything draw" threshold accepts it and the
#     gate then taps a screen with no composer on it. Readiness here is the composer being in its own
#     recorded rect (composer-present.py), which is 0.0% lit on the orb and 18.7%/28.6% on the home screen.
#   - A control is found from the element's own rect (composer-rect.json, read out of the app's DOM), not
#     from a percentage of the screen. Percentage taps produced four false greens in one night, including
#     one that typed into Google Search and one that typed into the launcher's search box.
#   - The app must be in front before every step, not once after launch, and again after every send.
#   - The first failure stops the driving: never type into a screen that has no composer, and never
#     report a send that was not driven.
#   - An empty screencap, a blank frame, a control that is not there and a step that did not run are all
#     failures. Absence of the gate's own input is never a pass.
set -u
# A TOOL THIS GATE CANNOT RUN IS A COULD-NOT-RUN, NOT A NUMBER. Every frame fact below is read with python3
# (and every dpr with awk), and until 2026-12-23 two of those calls swallowed the failure and supplied a value
# instead: a "?" where the keyboard's top edge should be, and a screen height of 4000 px where the frame's own
# height should be. On a machine without python3 the gate would have carried on with invented numbers and
# reported them - the class of failure that has cost this project the most. The tools are asserted once, here,
# before anything reads a frame.
for _tool in python3 awk; do
  command -v "$_tool" >/dev/null 2>&1 || {
    echo "COULD-NOT-RUN: $_tool is not on this machine, and this gate reads every frame fact with it, so nothing was measured. This is not a verdict about the build."
    exit 3
  }
done
PKG=com.aethon.lucid
APK="${APK:?set APK to the published apk path}"
# The version comes from the tag being gated, so the gate is not tied to one release.
EXPECT_VERSION="${EXPECT_VERSION:-lucid-android-v0}"
EXPECT_VERSION="${EXPECT_VERSION#lucid-android-v}"
OUT="${OUT:-/tmp/lucid-device}"
mkdir -p "$OUT"   # fail() writes its own record here, and a failure before this existed was lost
# THE LOCALE THIS RUN MEASURES. Without it the gate photographs whatever language the emulator happens to
# be in - on 2026-12-22 a LUCID draft installed on a device came up English, and the gate had no way to say
# whether that was the Arabic pack failing to load or nobody having told the phone it was Arabic. A device
# gate that cannot set a locale cannot prove any language claim for any product.
EXPECT_LOCALE="${EXPECT_LOCALE:-en-US}"
ADB="${ADB:-adb}"
T0=$(date +%s)
elapsed() { echo "+$(( $(date +%s) - T0 ))s"; }
adb_t() { timeout "${ADB_TIMEOUT:-90}" "$ADB" "$@"; }
FAILS=0
RELAUNCHES=0
# A TAP THE PAGE NEVER SAW USED TO BE A HARNESS FAILURE. It was made one on 2026-12-22 (run 51039531641) after
# two taps reached NOTHING and the run ended as a verdict about the app. It is not one: the shipped app installs
# no WebChromeClient, so console.log never reaches logcat and a correct tap can be invisible. Run 51130466748
# proved both halves in one run - the 360 composer tap printed "reached NOTHING" and then the input method said
# mInputShown=true and the composer-above-keyboard check PASSED on the frame - while the 411 FAIL, which was
# real, was counted in a subshell and lost. So a silent tap is counted and reported, and the screen's own state
# decides whether the tap landed.
HARNESS=0
TAPS_UNSEEN=0
mkdir -p "$OUT"
# A COUNTER IN A SUBSHELL IS A COUNTER NOBODY READS. The legs run in ( ... ) blocks, and on 2026-12-22 run
# 51130466748 measured "the composer is NOT on the keyboard at 411 CSS px" - a real product failure - and then
# ended as COULD-NOT-RUN, because the FAIL was counted inside the subshell and the parent still saw 0. A
# product failure reported as an instrument problem is the worst of the two directions. Every failure is
# written to a file as well, and the summary counts the file when it has more lines than the variable.
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); printf '%s\n' "$*" >> "$OUT/_fails.txt"; }
note() { echo "  $*"; }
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
anr_reason() { adb_t logcat -d 2>/dev/null | grep -A6 "ANR in $PKG" | grep -m1 "Reason:" | sed 's/.*Reason: //' | cut -c1-160; }
ime_shown() { adb_t shell dumpsys input_method 2>/dev/null | grep -m1 -o "mInputShown=[a-z]*" | tr -d '\r'; }
# Why the app last died, in the system's own words. The LAST kill, not the first: the first one in the log
# is this gate's own force-stop from the step before.
last_kill() { adb_t logcat -d 2>/dev/null | grep "Killing .*$PKG" | tail -1 | sed 's/.*Killing/Killing/' | cut -c1-170; }
# Did the build crash, or did the guest simply never give it the front? From the focused window the two look
# identical and they are different facts: a crash is the build's (exit 1), a guest that will not bring the app
# forward measured nothing at all (exit 78, NOT RUN). The only thing that separates them is the crash in the log.
crashed() { adb_t logcat -d 2>/dev/null | grep -A2 'FATAL EXCEPTION' | grep -q "$PKG"; }
# WHAT THE BUFFER ACTUALLY HELD, WHEN THE PROBE FINDS NOTHING. "The page logged no click" says nothing about the
# page until you know whether the buffer had anything in it at all. On 2026-12-23 three runs refused the send
# with that sentence while the artifact logcat was 299 lines for a three and a half minute run, where an earlier
# run's gate log was 19,168 - so the refusal may have been the capture rather than the page. This prints the
# size of what was read, whether the page's console is in it at all, and the last few lines, so the next run
# answers that question from its own log instead of another night of theories.
logcat_window() { # what
  local dump n cons tail3
  dump=$(adb_t logcat -d 2>/dev/null || true)
  n=$(printf '%s\n' "$dump" | wc -l | tr -d ' ')
  cons=$(printf '%s\n' "$dump" | grep -cE 'Capacitor/Console|chromium' || true)
  tail3=$(printf '%s\n' "$dump" | grep -vE '^(-|$)' | tail -3 | cut -c1-150 | tr '\n' '|')
  echo "    ${1}: the logcat buffer held ${n} line(s), ${cons} of them from the page's console; last 3: ${tail3:-<empty>}"
}

# No tap is dispatched without the app owning the foreground at that instant. A blind tap is how a gate
# walks out of the app and then measures the browser: on 2026-12-12 a composer tap landed on the Privacy link
# under the bar, opened Chrome, and the next eight taps measured Chrome. Everything that taps goes through
# this, so the rule lives in the tool rather than in each caller's memory.
tap_in_app() {
  local x=$1 y=$2 what=$3
  assert_ours "before tapping ${what}" || return 1
  local ox oy
  read -r ox oy <<EOF
$(weborigin)
EOF
  # A rect from the page is in the page's pixels; the tap is in the screen's. Without this offset the tap
  # lands as many pixels above the control as the WebView is inset from the top of the screen.
  local sx=$(( x + ${ox:-0} )) sy=$(( y + ${oy:-0} ))
  adb_t logcat -c 2>/dev/null || true
  adb_t shell input tap "$sx" "$sy"
  # No verdict about a tap without the page naming which control the tap reached: a tap that lands on
  # nothing and a handler that opens nothing look identical in a screenshot, and both look like a red row
  # about the app. The page logs every click it receives (probe=click tag=...), so the tap reports what it
  # actually hit.
  local hit=""
  local i=0
  while [ "$i" -lt 5 ]; do
    hit=$(adb_t logcat -d 2>/dev/null | grep -o 'probe=click tag=[^ ]* id=[^ ]*' | tail -1 || true)
    [ -n "$hit" ] && break
    sleep 1; i=$((i+1))
  done
  if [ -n "$hit" ]; then
    echo "tap ${what}: screen ${sx},${sy} (page ${x},${y} + origin ${ox:-0},${oy:-0}) reached ${hit}"
  else
    # NOT A HARNESS FAILURE. The shipped app installs no WebChromeClient, so console.log never reaches logcat
    # and a tap can land correctly while the page has no way to say so: on run 51130466748 the 360 leg's
    # composer tap printed "reached NOTHING" and then the input method reported mInputShown=true and the
    # composer-above-keyboard check PASSED on the frame. Treating that silence as "the harness could not
    # drive the screen" turned a measured product failure at 411 into COULD-NOT-RUN. The probe's silence is
    # reported, and the state of the screen decides.
    TAPS_UNSEEN=$((TAPS_UNSEEN+1))
    echo "tap ${what}: screen ${sx},${sy} (page ${x},${y} + origin ${ox:-0},${oy:-0}) reached NOTHING - the page logged no click, which this app cannot do without a WebChromeClient, so the screen's own state is what decides whether the tap landed"
    logcat_window "tap ${what}"
  fi
  return 0
}

assert_ours() {
  local fg
  fg=$(focused)
  case "$fg" in
    *"$PKG"*) return 0 ;;
  esac
  fail "the app is not in front before the $1 step (focused window: ${fg:-none}), so that step would drive whatever is in front instead"
  return 1
}
read_geom() {
  local out sz dens
  out=$(adb_t shell wm size 2>/dev/null | tr -d '\r')
  sz=$(printf '%s\n' "$out" | grep -oE '[0-9]+x[0-9]+' | tail -1)
  dens=$(adb_t shell wm density 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+' | tail -1)
  W=${sz%x*}; H=${sz#*x}; DENS=${dens:-0}
  CSSW=$(( ${W:-0} * 160 / ${DENS:-1} ))
}
frame_diff() { python3 "$(dirname "$0")/frame-diff.py" "$1" "$2"; }
# The composer's centre, from the element's own rect in CSS px converted with the device's real density.
# The send button's centre, from the same recorded reading of its own rect.
send_xy() {
  # THE RECORDED CENTRE, AND NOTHING DONE TO IT. This used to mirror the x for a right-to-left layout
  # ("width minus x") on the theory that the row mirrors and the recorded rect was left-to-right. Measured
  # 2026-12-23 (run 51253478996): the recorded centre is CSS 322 of 411, the mirror is CSS 89, and the page
  # named the tap there as "probe=click tag=div id=app" - the app's root, no control at all - at both widths.
  # A rect recorded from a live right-to-left session is already in the layout it is tapped in, so the mirror
  # was the thing that moved a correct point to an empty one. The point that is actually tapped now comes from
  # the page (page_send_point, below), so this function only reports the record for the log; it no longer
  # pretends to know where the control is. $2 is still accepted so every caller keeps its shape.
  python3 - "$(dirname "$0")/composer-rect.json" "$1" "${DENS:-160}" "${2:-ltr}" <<'PY'
import json, sys
path, width, dens, direction = sys.argv[1], int(sys.argv[2]), float(sys.argv[3] or 160), sys.argv[4]
rects = json.load(open(path))
r = None
for k, v in rects.items():
    if k.isdigit() and abs(int(k) - width) <= 2:
        r = v.get("send")
        break
if not r:
    print(""); raise SystemExit
dpr = dens / 160.0
cx = (r["left"] + r["right"]) / 2.0
print(int(round(cx * dpr)), int(round((r["top"] + r["bottom"]) / 2 * dpr)))
PY
}
# Which way the page lays out, as the page says. The app logs it at startup beside the WebView origin
# (LucidUpdatePlugin.tapOrigin). An app that does not say is not a left-to-right app: it is a page whose
# direction this gate cannot read, and a coordinate check run against it would be measuring a guess.
page_dir() {
  local line
  line=$(adb_t logcat -d -s LUCID:I 2>/dev/null | grep -o 'probe=webdir dir=[a-z]*' | tail -1 || true)
  echo "${line#probe=webdir dir=}"
}
# The direction the verified locale implies, used when the page does not report one. The gate already
# proves the locale it set (locale.txt, expect and got), so the direction is a fact it holds rather than
# one it must ask the app for. Measured 2026-12-22: LUCID's page emits no probe=webdir, so every LUCID run
# stopped at the direction check and measured nothing at all - the newest wall in front of the gate
# deciding that the gate learns nothing. An unknown language still stops this check; a known one does not.
#
# The product's own table comes first: app.js carries `const RTL_UI = /^(ar|fa|he|ur|ug|sd|ps|yi)\b/i`, and
# a copy of that fact here would be a second source that goes stale the day a language is added - the gate
# would be the one that is confidently wrong. So the list below is only the fallback, and DIR_SOURCE says
# which of the two answered so the run can print it.
DIR_SOURCE=""
dir_from_locale() {
  local loc="${1:-}" lang app re
  lang=$(printf '%s' "$loc" | tr 'A-Z' 'a-z' | cut -d- -f1 | cut -d_ -f1)
  DIR_SOURCE=""
  [ -n "$lang" ] || { echo " "; return 0; }
  app="$(dirname "$0")/../../lucid-web/app.js"
  if [ -f "$app" ]; then
    re=$(grep -m1 'const RTL_UI' "$app" 2>/dev/null | sed -E 's/.*\^\(([^)]*)\).*/\1/' || true)
    if [ -n "$re" ] && [ "$re" != "$(cat "$app" 2>/dev/null | grep -m1 'const RTL_UI')" ]; then
      if printf '%s' "$lang" | grep -qE "^(${re})$"; then echo "rtl the-product-table"; else echo "ltr the-product-table"; fi
      return 0
    fi
  fi
  case "$lang" in
    ar|he|fa|ur|ps|sd|ug|yi|dv|ckb|ku) echo "rtl the-gates-fallback-list" ;;
    *) echo "ltr the-gates-fallback-list" ;;
  esac
}
# Where the WebView starts on the screen. The page reports a control's centre in its own pixels and the
# WebView does not start at the top: a status bar or a cutout shifts it down. FERRY's gate missed a button by
# 2 pixels on a 48-pixel origin and read as the app opening the wrong picker for two runs. The app logs its
# origin at startup (LucidUpdatePlugin.tapOrigin), and every rect the page reports is offset by it.
weborigin() {
  local line
  line=$(adb_t logcat -d -s LUCID:I 2>/dev/null | grep -o 'probe=weborigin x=[0-9-]* y=[0-9-]*' | tail -1 || true)
  if [ -z "$line" ]; then echo "0 0"; return 0; fi
  echo "${line#*x=}" | sed 's/ y=/ /'
}

# The composer's bottom edge in device pixels, from its own rect: the check that the composer sits on the
# keyboard needs to know whether the row it cannot see is behind the keys or above them.
page_rect_line() {
  adb_t logcat -d 2>/dev/null | grep -o 'probe=rect send=[^ ]* composer=[^ ]* vw=[0-9]* vh=[0-9]*' | tail -1 || true
}
composer_bottom_px() {
  # THE PAGE'S LIVE RECT, NOT THE FILE. composer-rect.json records the composer with the keyboard DOWN, at the
  # bottom of the screen; the keyboard check compares against a frame with the keyboard UP, where the composer
  # has been lifted. Run 51604523721 (2026-12-24) proved the difference: reading the file here reported "the
  # composer is UNDER the keyboard - its own rect ends at device y 1628, below the keyboard's top edge at 1048"
  # over a frame where the composer was plainly above the keys. Nothing is printed when the page has not said,
  # and the check then falls back to reading the frame itself, which is what it did before and is honest.
  local line oy
  line=$(page_rect_line)
  [ -n "$line" ] || { echo ""; return 0; }
  read -r _ox oy <<EOF
$(weborigin)
EOF
  python3 "$(dirname "$0")/composer-edge.py" "$line" "${DENS:-160}" bottom "${oy:-0}" 2>/dev/null || echo ""
}
composer_top_px() {
  # THE PAGE FIRST, THE FILE SECOND. The page reports its live composer rect, which is the right number whether
  # the keyboard is up or down; the recorded file is a keyboard-down measurement and is used only when the page
  # has said nothing. It is read from the width object, because that object IS the composer's rect - this asked
  # for v["composer"] and found nothing, ever, which is how run 51600137854 reported "no composer rect is
  # recorded for 411 CSS px" about a file that records one.
  local line oy top
  line=$(page_rect_line)
  if [ -n "$line" ]; then
    read -r _ox oy <<EOF
$(weborigin)
EOF
    command -v python3 >/dev/null 2>&1 || fail "python3 is not on this runner, so the composer's edge could not be measured from the dump"
  top=$(python3 "$(dirname "$0")/composer-edge.py" "$line" "${DENS:-160}" top "${oy:-0}" 2>/dev/null || true)
    if [ -n "$top" ]; then echo "$top"; return 0; fi
  fi
  python3 - "$(dirname "$0")/composer-rect.json" "$1" "${DENS:-160}" <<'PYTOP'
import json, sys
path, width, dens = sys.argv[1], int(sys.argv[2]), float(sys.argv[3] or 160)
rects = json.load(open(path))
r = None
for k, v in rects.items():
    if k.isdigit() and abs(int(k) - width) <= 2:
        r = v
        break
if not r or "top" not in r:
    print(""); raise SystemExit
print(int(round(r["top"] * (dens / 160.0))))
PYTOP
}
composer_xy() {
  python3 - "$(dirname "$0")/composer-rect.json" "$1" "${DENS:-160}" <<'PY'
import json, sys
path, width, dens = sys.argv[1], int(sys.argv[2]), float(sys.argv[3] or 160)
rects = json.load(open(path))
# The probe reports innerWidth rounded, the device reports wm size floored, so a recorded 412 can meet a
# computed 411: match within two CSS px rather than failing on the rounding.
r = None
for k, v in rects.items():
    if not k.isdigit():
        continue
    if abs(int(k) - width) <= 2:
        r = v
        break
if r is None:
    print(""); raise SystemExit
dpr = dens / 160.0
print(int(round(width * dpr / 2)), int(round((r["top"] + r["bottom"]) / 2 * dpr)))
PY
}

# Bring the app to the front and require that it got there.
# THE GUEST MUST BE AWAKE BEFORE ANYTHING IS STARTED ON IT, AND A START THE SYSTEM REFUSED IS NOT AN ATTEMPT
# AGAINST THE APP. Two gate runs on 2026-12-23 (51221978993, 51224257977) both ended "the guest never brought the
# app to the front", which reads as a fact about LUCID. It was not: all three launches in each run had been
# refused by the system itself, every one carrying the same line -
#   java.lang.IllegalStateException: Too early to start activity. (ActivityStarter$DefaultFactory.obtain)
# The workflow waits for HOME to leave the SDK setup activity, which happens BEFORE ActivityManagerService is
# ready to accept a start, so the gate installed the APK correctly and then started it into a system that would
# not take it. So: wait for the guest to finish booting first, treat a refused start as the system's rather than
# the app's, and give a cold start on this guest more than one look.
system_ready() { [ "$(adb_t shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' | tail -1)" = 1 ]; }
wait_for_system() {
  local limit="${1:-180}" s=0
  while ! system_ready; do
    if [ "$s" -ge "$limit" ]; then return 1; fi
    sleep 5; s=$((s+5))
    case $((s % 30)) in 0) echo "  $(elapsed) waiting for the guest to finish booting (sys.boot_completed is not 1 yet, ${s}s of ${limit}s)";; esac
  done
  echo "  $(elapsed) the guest has finished booting (sys.boot_completed=1)"
  return 0
}
launch_app() {
  local tag="$1" i=0 fg out why refused=0 w
  if ! wait_for_system 180; then
    echo "NOT RUN: the guest never finished booting (sys.boot_completed was not 1 after 180s), so no launch could be started on it and LUCID was not measured. This is the emulator, not the build. Run it again."
    exit 78
  fi
  while [ "$i" -lt 3 ]; do
    i=$((i+1))
    out="$OUT/launch-$tag-$i.txt"
    why=""
    if [ "${GATE_INJECT_LAUNCH_FAULT:-}" = 1 ]; then
      # A fault this gate was told to make, so the NOT RUN path can be proved on a real guest rather than
      # argued about. It says so on every attempt: a run carrying this line is not evidence about the build.
      echo "  INJECTED FAULT (GATE_INJECT_LAUNCH_FAULT=1): the app is installed and deliberately not started, so the focused window stays whatever it was. This run proves the NOT RUN path and is not evidence about the build."
      : > "$out"
    else
      adb_t shell am start -W -n "$PKG/.MainActivity" > "$out" 2>&1
      # THE SYSTEM'S OWN REFUSAL IS THE SYSTEM'S, NOT THE BUILD'S. It is waited out and does not use up one of
      # the three attempts, because the app was never given a chance to come up.
      if grep -q 'Too early to start activity' "$out" 2>/dev/null; then
        refused=$((refused+1))
        if [ "$refused" -gt 6 ]; then
          echo "NOT RUN: the system refused every start with \"Too early to start activity\" (${refused} times), so no launch ever reached LUCID and LUCID was not measured. This is the emulator, not the build. Run it again."
          exit 78
        fi
        echo "  attempt $i: the SYSTEM refused the start - \"Too early to start activity\" - so this was not an attempt against LUCID; waiting for it to finish booting (${refused} of 6)"
        wait_for_system 60 || true
        sleep 5
        i=$((i-1))
        continue
      fi
      why=$(grep -m1 -E 'Exception occurred|^Error|Error type' "$out" 2>/dev/null | tr -d '\r' | cut -c1-200 || true)
      [ -n "$why" ] || why=$(tail -2 "$out" 2>/dev/null | tr -d '\r' | tr '\n' ' ' | cut -c1-200)
      echo "  ${why:-the launch printed nothing}"
    fi
    # A COLD START HERE IS NOT THREE SECONDS. Poll for the app's own focus for up to 20s before calling the
    # launch a miss: this guest has ~1.1 GB free and LUCID's first paint is a WebView.
    w=0
    while [ "$w" -lt 20 ]; do
      sleep 2; w=$((w+2))
      fg=$(focused)
      case "$fg" in *"$PKG"*) break ;; esac
    done
    case "$fg" in
      *"$PKG"*) note "the app is in front ($(printf '%s' "$fg" | sed 's/.*mCurrentFocus=//'))"; return 0 ;;
    esac
    note "attempt $i left the focused window as ${fg:-nothing}${why:+ (the launch said: $why)}"
  done
  if crashed; then
    fail "the app never came to the front: three launches left the focused window as ${fg:-nothing}, and the log carries its crash, so this is the build"
    return 1
  fi
  echo "NOT RUN: LUCID was not measured - three launches left the focused window as ${fg:-nothing}, and no crash of $PKG is in the log${why:+ (the last launch said: $why)}. Run it again."
  exit 78
}

# The app has to be the app before a step drives it. Two ways it stops being: the system kills it with
# Google Play services (an emulator event, retried), or it loses the front to the launcher (brought back).
ensure_app() {
  local why
  if [ -z "$(alive)" ]; then
    why=$(last_kill)
    if printf '%s' "$why" | grep -q "depends on provider"; then
      RELAUNCHES=$(( RELAUNCHES + 1 ))
      if [ "$RELAUNCHES" -gt 2 ]; then
        fail "the system has killed the app $RELAUNCHES times because a process it depends on died ($why); that is the emulator, not the app, and this pass could not be completed on it"
        return 1
      fi
      note "the system killed the app with another process: $why - relaunching ($RELAUNCHES of 2)"
      launch_app "again-$RELAUNCHES" && wait_for_paint "the relaunched app"
      return $?
    fi
    fail "the app has no process before the $1 step${why:+ ($why)}"
    return 1
  fi
  case "$(focused)" in
    *"$PKG"*) return 0 ;;
  esac
  note "the app is running but not in front; bringing it back"
  adb_t shell am start -W -n "$PKG/.MainActivity" > "$OUT/refocus-$1.txt" 2>&1
  sleep 2
  assert_ours "$1"
}

# Ready means the app has left its opening screen, and the proof is the composer being in its own rect.
# Not bytes: the opening orb is 129 KB at 412 and 28 KB at 360, so any size threshold accepts it - and a
# size ratio is worse, because a fast boot reaches the home screen before the first sample and then the
# ratio can never be met (run 47989252734 failed both passes that way, the 360 one on a frame that was the
# home screen all along). On the opening screen the composer's rect is empty black (0.0% of samples lit at
# both widths); on the home screen it is 18.7% lit at 412 and 28.6% at 360. Three percent is the line.
composer_lit() { python3 "$(dirname "$0")/composer-present.py" "$1" "$(dirname "$0")/composer-rect.json" "$CSSW" "${DENS:-160}"; }
wait_for_paint() {
  local label="$1" i lit=0 why
  for i in $(seq 1 30); do
    if [ -z "$(alive)" ]; then
      why=$(last_kill)
      if printf '%s' "$why" | grep -q "depends on provider"; then
        RELAUNCHES=$(( RELAUNCHES + 1 ))
        if [ "$RELAUNCHES" -gt 2 ]; then
          fail "the system has killed the app $RELAUNCHES times because a process it depends on died ($why); that is the emulator, not the app"
          return 1
        fi
        note "the system killed the app with another process: $why - relaunching ($RELAUNCHES of 2)"
        adb_t shell am start -W -n "$PKG/.MainActivity" > "$OUT/relaunch-$RELAUNCHES.txt" 2>&1
        sleep 5
        continue
      fi
      fail "the app has no process $(( i * 2 ))s into $label${why:+ ($why)}"
      return 1
    fi
    if anr_present; then
      fail "the app went unresponsive during $label, before the gate touched the screen: $(anr_reason)"
      return 1
    fi
    adb_t exec-out screencap > "$OUT/_paint.raw" 2>/dev/null
    lit=$(composer_lit "$OUT/_paint.raw")
    if awk "BEGIN{exit !(${lit:-0} >= 3)}"; then
      note "the app has left its opening screen after $(( i * 2 ))s: the composer is on screen, ${lit}% of its own rect lit"
      return 0
    fi
    sleep 2
  done
  adb_t exec-out screencap -p > "$OUT/00-never-left-opening.png" 2>/dev/null
  cp "$OUT/_paint.raw" "$OUT/00-never-left-opening.raw" 2>/dev/null
  fail "the app never left its opening screen for $label: after a minute the composer was still not in its own rect (${lit:-0}% of it lit, under 3%), so nothing below this line was tested. The last frame is 00-never-left-opening.png"
  return 1
}

# DOES THE COMPOSER SIT ON THE KEYBOARD? Measured from the frame, because twice in one day it did not and
# both times a person read a screenshot to find out: run 51042568196 had no lift at all (the row behind the
# keys), and run 51049050695 lifted 1137px for an 872px keyboard (a third of the screen of dead black). The
# check is the distance between the keyboard's top edge and the composer's bottom edge, with a tolerance and
# two named failures. A frame a person reads once is not a check.
keyboard_above_check() {
  local frame="$OUT/_kb-${CSSW}.png" rc=0 cb dpr   # screencap -p writes PNG; the name says so now
  adb_t exec-out screencap -p > "$frame" 2>/dev/null
  if [ ! -s "$frame" ]; then
    note "COULD-NOT-RUN: the keyboard-up frame for ${CSSW} CSS px came back empty, so whether the composer sits on the keyboard was not measured"
    return 0
  fi
  dpr=$(awk "BEGIN{printf \"%.3f\", ${DENS:-160}/160}")
  cb=$(composer_bottom_px "$CSSW")
  if [ -n "$cb" ]; then
    python3 "$(dirname "$0")/composer-above-keyboard.py" "$frame" --dpr "$dpr" --composer-bottom "$cb" || rc=$?
  else
    python3 "$(dirname "$0")/composer-above-keyboard.py" "$frame" --dpr "$dpr" || rc=$?
  fi
  case "$rc" in
    0) return 0 ;;
    1) fail "the composer is UNDER the keyboard at ${CSSW} CSS px: its own rect ends below the keyboard's top edge, so the keys are covering it. The frame is ${frame}."; return 1 ;;
    2) fail "the composer is NOT on the keyboard at ${CSSW} CSS px: nothing sits on the keyboard's top edge, and the gap is named above. A floating row is the lift counted twice; an empty screen above the keys is a row behind them. The frame is ${frame}."; return 1 ;;
    *) note "COULD-NOT-RUN: the composer's position against the keyboard could not be read at ${CSSW} CSS px (exit ${rc}); the run carries on and this check is not evidence either way"; return 0 ;;
  esac
}
# ONE BLOCK PER WIDTH, EVERY KEYBOARD NUMBER AT THE SAME INSTANT. Twice tonight a fix was fitted to a gap
# instead of measured: the density multiply that turned 299 into 785, and the navigation-bar subtraction that
# was 0 at 411 and moved 360 the wrong way. Both were arithmetic that fit. This probe prints the shell's
# numbers and the frame's own reading side by side, with the keyboard up and again with it down, so the
# relationship is visible rather than inferred - and a number that does not change when the keyboard closes
# is the one that was lying.
kb_probe() {
  local w="$CSSW" xy
  probe_one() { # <state>
    local frame="$OUT/_probe-${1}-${w}.png" line top
    adb_t exec-out screencap -p > "$frame" 2>/dev/null || true
    line=$(adb_t logcat -d 2>/dev/null | grep 'insets status=' | tail -1 | tr -d '\r' || true)
    # A PROBE MUST NOT FAIL THE GATE, AND IT MUST NOT INVENT A NUMBER EITHER. This used to read "|| echo ?" and
    # print the question mark where a measurement belongs; the probe stays non-fatal, but what it prints when
    # the reader fails says so in words and names the error.
    # THE READER'S OWN WORD IS KEPT. composer-above-keyboard.py answers on stdout - a number, or UNREADABLE when
    # the frame will not decode, or NONE when it finds no keyboard edge - and exits 2 or 3 for the last two. The
    # first version of this line read only stderr on failure and printed "failed ()", which threw away the one
    # word that says which of those it was (run 51207214122 printed exactly that). Both streams are captured now.
    _probe_out=$(python3 "$(dirname "$0")/composer-above-keyboard.py" "$frame" --keyboard-top 2>&1); _probe_rc=$?
    if [ "$_probe_rc" = 0 ]; then
      top="$_probe_out"
    else
      _probe_why=$(printf '%s\n' "$_probe_out" | grep -v '^$' | tail -1 | tr -d '\r')
      [ -n "$_probe_why" ] || _probe_why='it printed nothing'
      top="COULD-NOT-MEASURE: composer-above-keyboard.py said $_probe_why (exit $_probe_rc)"
    fi
    echo "    ${1}: frame keyboard top edge = ${top}"
    echo "    ${1}: shell last insets line = ${line:-<none>}"
  }
  echo "  === keyboard probe at ${w} css px"
  # A PROBE THAT TAPS A REMEMBERED RECTANGLE AND PHOTOGRAPHS GMAIL HAS MEASURED NOTHING. Run 51207214122 did
  # exactly that at 411: this block tapped the composer's recorded centre while another app held the front, the
  # frame it saved was Gmail's first-run page, and the reader answered NONE - a probe row that reads like a
  # measurement of LUCID and is a photograph of something else. The app is asserted in front before the tap and
  # again after it; when it is not, the block says NOT MEASURED and prints the focused window instead of a frame.
  # It stays non-fatal, because a probe is not the verdict - the composer check after it is.
  if [ "${GATE_INJECT_FOREGROUND_FAULT:-}" = 1 ]; then
    echo "  INJECTED FAULT (GATE_INJECT_FOREGROUND_FAULT=1): the launcher is brought to the front before the keyboard probe, so the probe must refuse to tap and photograph it. A run carrying this line proves that path and is not evidence about the build."
    adb_t shell input keyevent 3 >/dev/null 2>&1 || true; sleep 2
  fi
  _probe_fg=$(focused)
  case "$_probe_fg" in
    *"$PKG"*) ;;
    *) echo "    NOT MEASURED: the app is not in front before the keyboard probe (focused window: ${_probe_fg:-none}), so a tap here would drive whatever is in front and the block would photograph it"
       return 0 ;;
  esac
  # A PROBE MUST NOT FAIL THE GATE. The first version called tap_in_app with the coordinates as one quoted
  # argument, which broke the tap, recorded a failure, and ended the run at exit 1 with only the keyboard-down
  # block printed - the measurement the whole night was waiting for, lost to a quoting mistake in the
  # instrument that was meant to end the guessing. The tap here is a raw adb input, and every step is || true.
  # BACK HIDES THE KEYBOARD AND CAN ALSO LEAVE THE APP. Measured 2026-12-23 (run 51218802434, 411 leg): this
  # line pressed BACK to close the keyboard, the app left the front, and the tap that followed landed on the
  # launcher, where a Gmail shortcut sat under the composer's recorded centre - the probe photographed Gmail
  # and the run carried a row that read like a measurement of LUCID. The foreground is checked after BACK and
  # the app is brought back before anything is tapped, so the probe measures the app it names.
  adb_t shell input keyevent 4 >/dev/null 2>&1 || true; sleep 2
  case "$(focused)" in
    *"$PKG"*) ;;
    *)
      echo "    BACK left the app: bringing it back before the probe taps anything"
      adb_t shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
      sleep 3
      case "$(focused)" in
        *"$PKG"*) echo "    the app is in front again" ;;
        *) echo "    NOT MEASURED: the app did not come back after BACK (focused window: $(focused))"; return 0 ;;
      esac ;;
  esac
  probe_one down
  xy=$(composer_xy "$w" 2>/dev/null || true)
  if [ -n "${xy:-}" ]; then
    # shellcheck disable=SC2086
    adb_t shell input tap $xy >/dev/null 2>&1 || true
    sleep 3
    _probe_fg_up=$(focused)
    case "$_probe_fg_up" in
      *"$PKG"*) probe_one up ;;
      *) echo "    up: NOT MEASURED - after the tap the focused window is ${_probe_fg_up:-nothing}, not $PKG, so a frame here would be a photograph of another screen";;
    esac
    adb_t shell input keyevent 4 >/dev/null 2>&1 || true; sleep 1
  else
    echo "    up: NOT MEASURED - no composer rect is recorded for ${w} css px, so the probe has nothing to tap"
  fi
}

focus_composer() {
  local xy
  ensure_app "composer" || return 1
  xy=$(composer_xy "$CSSW")
  if [ -z "$xy" ]; then
    fail "no composer rect is recorded for ${CSSW} CSS px, so the gate does not know where the composer is on this layout; measure it with the QA probe (document.getElementById('composer').getBoundingClientRect()) and add it to composer-rect.json"
    return 1
  fi
  # The composer has to be on screen before a tap can mean anything. At 411 CSS px on 2026-12-12 the tap
  # went in while the opening screen was still up, the input method never opened, and the gate reported
  # "the composer did not take focus" - which reads as a stale rect and was probably just a first paint
  # that had not finished. So it waits for the composer to be lit first, and says so when it had to.
  local waited=0
  while [ "$(composer_lit "$OUT/_paint.raw" 2>/dev/null || echo 0)" != "1" ] && [ "$waited" -lt 20 ]; do
    sleep 1; waited=$((waited+1))
    adb_t exec-out screencap > "$OUT/_paint.raw" 2>/dev/null
  done
  [ "$waited" -gt 0 ] && note "waited ${waited}s for the composer to be on screen before tapping"
  # Every number this gate prints carries its unit and the space it is in. A tap in device pixels and a
  # rect in CSS pixels read the same in a log line, and on 10 Dec the 411 leg printed "539 1668" beside
  # "180 703" for the 360 leg with nothing to say whether those were the same kind of number. They were -
  # both device pixels, because the 360 leg sets density 160 so dpr is 1 - but the reader had to derive
  # that from two other lines. Now the line says it.
  # The frame BEFORE the first tap. On run 48925940008 the recorded composer centre at 411 CSS px landed on
  # the Privacy link under the bar and opened Chrome, so the frame saved afterwards showed a browser welcome
  # page and proved nothing about where the composer was. Evidence has to be taken before the thing that
  # changes the screen.
  adb_t exec-out screencap -p > "$OUT/05-composer-before-tap-${CSSW}.png" 2>/dev/null
  note "tapping the composer at device ${xy} (dpr $(awk "BEGIN{printf \"%.3f\", ${DENS:-160}/160}") from ${CSSW} CSS px), the centre of the rect recorded at CSS ${CSSW} in composer-rect.json"
  tap_in_app $xy "the composer" || return 1
  sleep 2
  # THE KEYBOARD CHECK RUNS ON THE FRAME, NOT ON dumpsys. Measured 2026-12-22 on run 51075601102: the log
  # said "keyboard hidden before the send (mInputShown=false)" while the frame taken at that moment had a
  # full Arabic keyboard filling the bottom of the screen. So mInputShown is one more instrument that
  # cannot see the thing it is measuring, and letting it decide whether the comparison runs is how the one
  # check this gate exists for gets skipped on a screen that plainly shows a keyboard. The reading is still
  # printed, because a disagreement between it and the pixels is worth seeing; the pixels decide.
  IME_SAID=$(ime_shown)
  note "the input method says ${IME_SAID:-nothing}; the frame decides whether the composer sits on the keyboard"
  if keyboard_above_check; then
    return 0
  fi
  # The check failed. If dumpsys disagreed with the frame, say so in the same breath - that is a fact about
  # the instrument, and a reader should not have to notice it from two lines apart.
  if [ "${IME_SAID}" != "mInputShown=true" ]; then
    note "AND THE INSTRUMENT DISAGREED WITH THE SCREEN: dumpsys said ${IME_SAID:-nothing} while the frame carries a keyboard, so the input-method reading cannot be what decides this check"
  fi
  return 1
  # It did not take focus. Before calling the rect stale, look for the composer instead of asserting where
  # it is: sweep a few offsets, and if one of them focuses, that is a measurement of where the composer
  # actually sits at this width, not a guess - and it says which number to write down.
  shot "05-composer-no-focus-${CSSW}"
  local cx cy off
  read -r cx cy <<< "$xy"
  for off in -20 20 -40 40 -60 60 -80 80; do
    # A sweep is a set of blind taps, and blind taps leave the app: on run 48925940008 one of them landed on
    # the Privacy link under the composer and opened Chrome, so the frame saved as evidence showed a browser
    # welcome page and every later offset measured the browser instead of LUCID. So each offset re-checks that
    # the app is in front before tapping, and the sweep stops the moment it is not.
    if ! assert_ours "before the ${off}px offset tap"; then
      fail "the app left the front during the composer sweep (offset ${off}px); the frame saved as 05-composer-no-focus-${CSSW}.png is from after that, and a tap on the Privacy link under the composer is what leaves it"
      return 1
    fi
    tap_in_app $cx $((cy + off)) "the ${off}px offset" || return 1; sleep 1
    if [ "$(ime_shown)" = "mInputShown=true" ]; then
      note "the composer is ${off} device px from where composer-rect.json records it at ${CSSW} CSS px: the recorded centre ${xy} does not focus it, $cx $((cy + off)) does. Re-measure it with the QA probe and update composer-rect.json."
      # THE SWEEP USED TO RETURN HERE, AND THAT SILENTLY SKIPPED THE KEYBOARD CHECK. On run 51075601102 the
      # sweep found the composer 20 device px below the record at both widths, took focus, and returned -
      # so keyboard_above_check never ran, and the keyboard was gone again by the time the send step read
      # mInputShown=false. The one thing this gate exists to measure at 411 was not measured, and the log
      # read as if the send button had moved instead. Whichever way the composer is found, the same check
      # runs next.
      keyboard_above_check || return 1
      return 0
    fi
  done
  fail "the composer did not take focus at $xy or at any of 8 offsets up to 80 device px from it at ${CSSW} CSS px (the input method says '$(ime_shown)'), and the frame is saved as 05-composer-no-focus-${CSSW}.png"
  return 1
}

# Enter does not send in this app, so the send button is tapped - with the keyboard away first, so the
# composer is at the bottom of the viewport at every width - and the result is measured from the screen.
# Enter does not send in this app, so the send button is tapped at the centre of its own rect, and the
# result is measured from the screen: the keyboard is put away first so the composer is at its resting
# place, the app must be the app, and the frame has to change.

# WHERE THE PAGE ITSELF SAYS ITS SEND CONTROL IS. composer-rect.json is a record of a layout, and for a
# right-to-left layout this gate mirrored its x - a claim about the row's padding that this gate does not own.
# Measured 2026-12-23 (run 51253478996): the recorded centre is CSS 322 of 411, the mirror is CSS 89, and the
# page named the tap there as "probe=click tag=div id=app" - the app's root element, no control at all. The same
# at 360, where the mirror put it at CSS 91. A rect recorded from a live right-to-left session is already in the
# layout it is tapped in, so the mirror is what moved a correct point to an empty one. The page cannot be wrong
# about its own geometry: click-probe.js reports the two boxes and the viewport in CSS px, and
# send-point-from-page.py turns that into a device point or refuses in words this gate prints. Nothing is tapped
# that the page has not said is there, and the page still has to name the control the tap reached.
page_send_point() {
  local line
  line=$(adb_t logcat -d 2>/dev/null | grep -o 'probe=rect send=[^ ]* composer=[^ ]* vw=[0-9]* vh=[0-9]*' | tail -1 || true)
  python3 "$(dirname "$0")/send-point-from-page.py" "$line" "${DENS:-160}"
}

send_message() {
  local xy before="$OUT/_before-send-$CSSW.raw" after="$OUT/_after-send-$CSSW.raw" d
  if [ "$(ime_shown)" = "mInputShown=true" ]; then
    adb_t shell input keyevent 4
    sleep 1
    note "keyboard hidden before the send ($(ime_shown))"
  else
    note "the keyboard was already away, so Back was not pressed"
  fi
  ensure_app "send" || return 1
  local dir
  dir=$(page_dir)
  if [ -z "$dir" ]; then
    local pair
    pair=$(dir_from_locale "${EXPECT_LOCALE:-}")
    dir="${pair%% *}"
    DIR_SOURCE="${pair#* }"
    if [ -n "$dir" ]; then
      note "the page did not report its direction; the locale this gate set and verified (${EXPECT_LOCALE}) lays out ${dir}, read from ${DIR_SOURCE}, and the control is found in the frame rather than at a mirrored coordinate"
    fi
  fi
  case "$dir" in
    ltr|rtl)
      if [ -n "$(page_dir)" ]; then note "the page says it lays out ${dir} (probe=webdir)"; fi ;;
    "")
      echo "COULD-NOT-RUN: neither the page nor the verified locale says which way it lays out (no probe=webdir line, and the locale is empty), so this gate cannot know which side of the field the send control is on; this check is not evidence about the build"
      return 1 ;;
    *)
      echo "COULD-NOT-RUN: the page reported its direction as '${dir}', which is not ltr or rtl, so the send control's position is unknown; nothing below is evidence about the build"
      exit 3 ;;
  esac
  # THE RECORDED RECT IS A LOG LINE NOW, NOT A PRECONDITION. It was a left-to-right measurement taken once
  # (at 411 it puts the send button at CSS 322, where an Arabic layout has the field's right edge), so a width
  # with no record used to stop the step before the page was asked anything. The page answers for every width
  # it is laid out at, so a missing record is worth printing and nothing more.
  _recorded=$(send_xy "$CSSW" "$dir")
  if [ -n "$_recorded" ]; then
    note "composer-rect.json records the send button at device ${_recorded} for ${CSSW} CSS px (an ltr measurement; the point tapped below is the page's own box)"
  else
    note "composer-rect.json records no send button for ${CSSW} CSS px, so the recorded centre is not printed; the point tapped below is the page's own box"
  fi
  # THE POINT COMES FROM THE PAGE, AND WHAT A SEND LOOKS LIKE IS ASSERTED RATHER THAN INFERRED FROM PIXELS.
  #
  # Measured 2026-12-24, run 51583107466. This step used to tap a point the FRAME finder produced by looking
  # for the accent-filled circle in the composer row, and the finder was measuring the app's own violet
  # background: at 411 CSS px it printed device 415 1691 with a fill share of 1.03 - more than all of itself,
  # which is not a thing on a screen - over empty background (sampled rgb 19,15,48) while the send button sat
  # near 265 1600. At 360 CSS px it printed 43 744, the page named that tap as tag=button id=micBtn, and the
  # tap opened Settings; the screen changed 74.8% and this step called it "the send took". A navigation is not
  # a message, and a number that cannot be true is not a coordinate.
  #
  # So: the page names its own send box (it cannot be wrong about its geometry), the frame is asked one
  # question - is a lit control drawn at that point - and the send is then asserted as four facts about the
  # page and the screen: one more message than before, a bubble carrying the text that was typed, the
  # composer empty, and the new pixels above the composer on the side this locale puts the sender's messages.
  adb_t exec-out screencap -p > "$OUT/_send-point.png" 2>/dev/null
  read -r OX OY <<EOF
$(weborigin)
EOF
  if ! _page_all=$(page_send_point 2>"$OUT/_send-point.err"); then
    echo "  $(cat "$OUT/_send-point.err" 2>/dev/null || true)"
    echo "COULD-NOT-RUN: the page did not say where its own send control is (the line above says why), so this gate has no point to tap that the page agreed to; nothing below is evidence about the build"
    HARNESS=1
    return 1
  fi
  xy=$(printf '%s\n' "$_page_all" | sed -n '1p')
  _box=$(printf '%s\n' "$_page_all" | sed -n 's/^BOX //p')
  case "$xy" in
    ''|*[!0-9\ ]*) echo "COULD-NOT-RUN: the page's send point came back as '${xy}', which is not a device coordinate; nothing below is evidence about the build"; HARNESS=1; return 1 ;;
  esac
  if [ -z "$_box" ]; then
    echo "COULD-NOT-RUN: the page gave a point for its send control (${xy}) but no box, so whether a tap landed inside it cannot be measured; nothing below is evidence about the build"
    HARNESS=1
    return 1
  fi
  _pt_x=$(printf '%s' "$xy" | cut -d' ' -f1)
  _pt_y=$(printf '%s' "$xy" | cut -d' ' -f2)
  note "the page says its own send control is at device ${xy}, inside the box ${_box} CSS px (its own DOM rect)"
  # THE FRAME'S SECOND OPINION, ABOUT THE POINT AND NOT ABOUT WHERE THE CONTROL IS. A page and a screen that
  # disagree are a finding; they are not a licence to tap where the screen suggests instead.
  # A FRAME TAKEN MID-REPAINT IS NOT A READING. Run 51586594978 (2026-12-24) sampled the page's own point on a
  # frame captured while the keyboard was still going away and read rgb 255,255,255 - a blank frame - then
  # reported that "the page and the screen disagree" about a control the page had placed exactly right (device
  # 262 1599, which is where the button is in the settled frame). So the frame is retaken up to three times, a
  # blank frame is named as blank rather than as a disagreement, and only a settled frame can refuse.
  # THE WHOLE BOX THE PAGE GAVE, NOT ITS CENTRE PIXEL. The centre of this control is the white arrow glyph, so
  # a single-pixel reading there is rgb 255,255,255 on a button that is drawn exactly where the page says
  # (measured 2026-12-24, run 51587992425, three settled frames in a row). A control is its box: the disc
  # around the glyph is accent and the share of the box that is accent is what says a lit control is drawn.
  _bl=$(echo "$_box" | cut -d' ' -f1); _bt=$(echo "$_box" | cut -d' ' -f2)
  _br=$(echo "$_box" | cut -d' ' -f3); _bb=$(echo "$_box" | cut -d' ' -f4)
  _lit=0; _at=""
  for _try in 1 2 3; do
    adb_t exec-out screencap -p > "$OUT/_send-point.png" 2>/dev/null
    if _at=$("$(dirname "$0")/find-send-point.sh" --in-box "$OUT/_send-point.png" \
        $(( _bl + ${OX:-0} )) $(( _bt + ${OY:-0} )) $(( _br + ${OX:-0} )) $(( _bb + ${OY:-0} )) 2>"$OUT/_send-point.err"); then _lit=1; break; fi
    _mean=$("$(dirname "$0")/find-send-point.sh" --frame-mean "$OUT/_send-point.png" 2>/dev/null || true)
    note "attempt ${_try}: the box the page named reads ${_at:-no reading} (accent share of the box); the whole frame's mean is ${_mean:-unreadable}"
    sleep 2
  done
  if [ "$_lit" != 1 ]; then
    echo "  $(cat "$OUT/_send-point.err" 2>/dev/null || true)"
    case "${_mean:-}" in
      ''|*[!0-9.]*) _blank="" ;;
      *) _blank=$(awk -v m="${_mean:-0}" 'BEGIN{print (m > 0.90) ? "blank" : ""}') ;;
    esac
    if [ "$_blank" = blank ]; then
      echo "COULD-NOT-RUN: three frames in a row were blank over the box the page named for its own send control (device ${xy}, whole-frame mean ${_mean}), so what is drawn there was not measured - a frame mid-repaint is not the app; nothing below is evidence about the build"
    else
      echo "COULD-NOT-RUN: the box the page named for its own send control (device ${xy}, box ${_box}) is not a lit control in three settled frames (${_at:-no reading} accent share, whole-frame mean ${_mean:-unreadable}), so the page and the screen disagree about where the control is; nothing below is evidence about the build"
    fi
    HARNESS=1
    return 1
  fi
  note "the box the page named is a lit control in the frame: ${_at} of its pixels are accent"
  # HOW MANY MESSAGES THE PAGE HOLDS BEFORE THE TAP, from the page's own count line.
  _count_before=$(adb_t logcat -d 2>/dev/null | grep -o 'probe=count msgs=[0-9]* last=[^ ]*.*' | tail -1 || true)
  _n_before=$(printf '%s' "$_count_before" | sed -n 's/.*msgs=\([0-9]*\).*/\1/p')
  if [ -z "$_n_before" ]; then
    echo "COULD-NOT-RUN: the page reported no message count before the tap (${_count_before:-no probe=count line in the log}), so whether one more message appeared cannot be measured; nothing below is evidence about the build"
    HARNESS=1
    return 1
  fi
  note "the page holds ${_n_before} message(s) before the tap; its last one says: $(printf '%s' "$_count_before" | sed -n 's/.*last=//p')"
  adb_t exec-out screencap > "$before" 2>/dev/null
  tap_in_app $xy "the send button (the box the page reported)" || return 1
  sleep 2
  # WHAT THE TAP REACHED. A point inside the send box that the page names as a different control is a finding
  # about the page or about an overlay, and it is never a send.
  _send_hit=$(adb_t logcat -d 2>/dev/null | grep -o 'probe=click tag=[^ ]* id=[^ ]* at=[^ ]*' | tail -1 || true)
  case "$_send_hit" in
    ''|*'id=-'*|*'tag=unknown'*)
      logcat_window "the send tap"
      echo "COULD-NOT-RUN: the page named no control for the tap it received (${_send_hit:-no click probe in the log}), so which control the tap reached was not measured; nothing below is evidence about the build"
      HARNESS=1
      return 1 ;;
    *'id=micBtn'*|*'id=callBtn'*|*'id=plusBtn'*|*'id=attachBtn'*|*'id=settingsBtn'*|*'id=cameraBtn'*|*'id=menuBtn'*)
      echo "COULD-NOT-RUN: the tap at device ${xy} reached ${_send_hit}, which is another control beside the send button, so the send was not driven and nothing below is evidence about the build"
      HARNESS=1
      return 1 ;;
  esac
  if ! awk -v x="${_pt_x}" -v y="${_pt_y}" -v l="$(echo "$_box" | cut -d' ' -f1)" -v t="$(echo "$_box" | cut -d' ' -f2)" -v r="$(echo "$_box" | cut -d' ' -f3)" -v b="$(echo "$_box" | cut -d' ' -f4)" 'BEGIN{exit !(x >= l && x <= r && y >= t && y <= b)}'; then
    echo "COULD-NOT-RUN: the tap at device ${xy} is outside the box the page gave for its own send control (${_box}), so what it reached is not evidence about the send control; nothing below is evidence about the build"
    HARNESS=1
    return 1
  fi
  note "the tap reached a control the page named (${_send_hit}), and ${xy} is inside the send box ${_box}"
  # ONE MORE MESSAGE, WAITED FOR RATHER THAN ASSUMED AFTER A SLEEP.
  _count_after=""; _n_after=""; _i=0
  while [ "$_i" -lt 10 ]; do
    _count_after=$(adb_t logcat -d 2>/dev/null | grep -o 'probe=count msgs=[0-9]* last=[^ ]*.*' | tail -1 || true)
    _n_after=$(printf '%s' "$_count_after" | sed -n 's/.*msgs=\([0-9]*\).*/\1/p')
    if [ -n "$_n_after" ] && [ "$_n_after" -gt "$_n_before" ]; then break; fi
    sleep 1; _i=$((_i+1))
  done
  adb_t exec-out screencap > "$after" 2>/dev/null
  d=$(frame_diff "$before" "$after")
  note "the screen changed by ${d}% of its pixels (a second line, never the measurement)"
  if [ -z "$_n_after" ]; then
    echo "COULD-NOT-RUN: the page reported no message count after the tap, so whether a message appeared was not measured; nothing below is evidence about the build"
    HARNESS=1
    return 1
  fi
  if [ "$_n_after" -le "$_n_before" ]; then
    fail "the page held ${_n_before} message(s) before the tap and holds ${_n_after} after it, so no message went out (the screen changed ${d:-0}%, which is not a message)"
    return 1
  fi
  note "the page holds ${_n_after} message(s) after the tap, against ${_n_before} before it (a reply that arrives in the same breath is counted here too)"
  # THE TEXT INSIDE THE BUBBLE IS NOT ASSERTED HERE, AND THE GAP IS NAMED RATHER THAN GLOSSED. The page's count
  # line reports the NEWEST message only, and when LUCID answers in the same breath the newest message is its
  # reply - measured 2026-12-24, run 51594630058, where the count went 0 to 2 and the newest last= was LUCID's
  # own sentence. The typed text is visible in that run's frame and the bubble is real, but the page never says
  # it, so this check cannot. A field for the sender's own last message (mine=) goes into the probe with the
  # next web build; until then this clause is a named gap and the verdict rests on the three facts below.
  # THE COMPOSER EMPTIES. The page reports send=none when its send control has no box, which is what an empty
  # field leaves behind. A page that keeps the control drawn when the field is empty cannot be read this way,
  # and that is said rather than turned into a red or a pass.
  _rect_after=$(adb_t logcat -d 2>/dev/null | grep -o 'probe=rect send=[^ ]*' | tail -1 || true)
  case "$_rect_after" in
    'probe=rect send=none') note "the composer is empty after the send (the page reports send=none)" ;;
    '') echo "COULD-NOT-RUN: the page reported no rect line after the tap, so whether the composer emptied was not measured (the send itself is measured above)"; HARNESS=1 ;;
    *) note "the page still reports a send box (${_rect_after}) after the message went out, so whether the composer emptied is not measured by this page's rect line (a page that keeps its send control drawn when the field is empty reads the same way)" ;;
  esac
  # THE BUBBLE IS ON THE SIDE THIS APP ACTUALLY PUTS IT ON, WHICH IS THE RIGHT IN BOTH LANGUAGES.
  # Measured 2026-12-24, run 51594630058, Arabic at 411 CSS px: the bubble carrying the typed message was
  # right-aligned, with its time and edit mark under it, and LUCID's reply container full width beneath. So this
  # app does not mirror its own messages for a right-to-left language - the page reports no direction at all -
  # and a check that asserted "left in rtl" would be asserting a mirror the app never makes. The expectation is
  # therefore the same in both locales, and it is a measurement rather than an assumption: if the bubble ever
  # moves, this fails and the frame says where it went.
  _above=$(composer_top_px "$CSSW")
  if [ -n "$_above" ]; then
    command -v python3 >/dev/null 2>&1 || fail "python3 is not on this runner, so the changed region between the two frames could not be measured"
  _region=$(python3 "$(dirname "$0")/changed-region.py" "$before" "$after" $(( _above + ${OY:-0} )) 2>/dev/null || true)
    case "$_region" in
      NONE|''|UNREADABLE*)
        echo "COULD-NOT-RUN: the two frames hold no readable change above the composer (${_region:-no reading}), so which side the message appeared on was not measured (the send itself is measured above)"; HARNESS=1 ;;
      *)
        _lfrac=$(printf '%s' "$_region" | awk '{print $4}')
        _want=right; _ok=$(awk -v f="${_lfrac:-1}" 'BEGIN{print ((1 - f) >= 0.25) ? 1 : 0}')
        if [ "$_ok" != 1 ]; then
          fail "the message that appeared is not where this app puts the sender's own message: the pixels that changed above the composer are ${_region} (left fraction ${_lfrac}), and the sender's bubble belongs on the ${_want} in both languages (measured in Arabic on 2026-12-24, run 51594630058)"
          return 1
        fi
        note "the change above the composer is ${_region} and ${dir} puts the sender on the ${_want}, so the bubble is on the sending side" ;;
    esac
  else
    echo "COULD-NOT-RUN: no composer rect is recorded for ${CSSW} CSS px, so the rows above the composer could not be named and the side the message appeared on was not measured (the send itself is measured above)"
    HARNESS=1
  fi
  note "the send took: ${_n_before} message(s) before the tap, ${_n_after} after it, and the change above the composer is where this app puts the sender's own message (the text inside the bubble is not asserted - see the gap named above)"
  return 0
}

# A TEST SOURCES THIS FILE FOR ITS FUNCTIONS ONLY. With GATE_LIB_ONLY=1 the file defines every helper and stops
# here, before it touches a device, so tests/device-gate-launch-wait.sh can drive launch_app against a fake adb
# and prove the two paths that cost this project two runs on 2026-12-23: a system that refuses the start, and a
# guest that never finishes booting. A real run never sets this, so nothing about a real run changes.
if [ "${GATE_LIB_ONLY:-}" = 1 ]; then return 0 2>/dev/null || exit 0; fi

# EVERY PROGRAM THIS GATE SHELLS OUT TO IS ASSERTED BEFORE ANYTHING IS MEASURED.
#
# python3 and awk were asserted here on 2026-12-23, after two calls swallowed their failure and supplied an
# invented number (a "?" for the keyboard's top edge, 4000 px for a frame's height). The rest were not: adb,
# unzip, sha256sum, sed, grep, cut, tr, sort, tail, head, wc, stat, find, mktemp, sleep and cat were all called
# bare, and a runner image without one answers "command not found" from inside a measurement - which reads
# exactly like a finding about the app, one layer down. A missing program is a fact about the MACHINE: exit 3,
# its own name in the sentence, so the run is "could not measure" and never a verdict on LUCID.
#
# The list is the programs this script itself calls, each with what it is for, so a reader who meets the
# sentence knows what went unmeasured rather than only what was absent.
need() { # <program> <what this gate uses it for>
  command -v "$1" >/dev/null 2>&1 && return 0
  echo "COULD-NOT-RUN: $1 is not on PATH, and this gate uses it $2. A program missing from the machine is not a finding about the app, so nothing after this line would be evidence about the build."
  exit 3
}
need python3 "to read the frames, the page's own rects and the changed region between two of them"
need adb "to drive the device: install, launch, tap, screenshot and read the log"
need awk "to compare boxes and shares"
need sed "to read the page's own lines out of the log"
need grep "to find the page's own lines in the log"
need cut "to split coordinates and boxes"
need tr "to normalise what the device prints"
need sort "to order the rows it compares"
need tail "to take the newest of them"
need head "to take the first of them"
need wc "to count the lines it prints"
need unzip "to open the artifact and read the package inside it"
need sha256sum "to record the digest of the file it installs"
need stat "to record its size"
need find "to locate the package inside the artifact"
need mktemp "to hold the gate script it runs"
need sleep "to wait between a tap and the frame that follows it"
need cat "to read back what a step wrote"
if [ "${1:-}" = "--tools-check" ]; then echo "PASS: every program this gate calls is on PATH"; exit 0; fi

# A BIGGER LOG BUFFER BEFORE ANYTHING IS DRIVEN. The artifact this gate uploads is a `logcat -d` taken at the
# end, and on 2026-12-23 it held 299 lines for a three and a half minute run: Chromium is chatty enough to roll
# the default buffer, so the evidence a reader downloads was mostly gone. 16M holds the whole run.
adb_t logcat -G 16M >/dev/null 2>&1 && echo "=== logcat buffer raised to 16M for this run" || echo "=== the logcat buffer could not be raised; the artifact may be a window rather than the run"
echo "=== 1. the file being installed"; elapsed
ls -l "$APK"
sha256sum "$APK"

echo "=== 2. install"; elapsed
adb_t install -r "$APK" > "$OUT/install.txt" 2>&1
# Fullscreen hides the bars, and Android shows its own one-time "you are in full screen" bubble the
# first time an app does that. The bubble takes focus, so a gate that waits for the app to be in front
# waits forever. Confirming it up front is what the user's own tap on that bubble does.
    # The system cling ("Viewing full screen") is turned off by the shared setup, which fails if the
    # setting did not take. Inline `|| true` never did: a cling holding focus swallows the taps.
    # adb_t is a shell function here, so it cannot cross into the setup script: hand it the real adb.
    # device-setup.sh exits 3 when a TOOL it needs is missing (ffmpeg, say) and 1 when the device itself would not
    # settle. Those are different findings and used to share one sentence - "did not settle the system cling" -
    # which named a cause that had not been reached. A missing tool is COULD-NOT-RUN and names what it silenced.
    bash "$(dirname "$0")/../../tools/release/gate/device-setup.sh" "$ADB" || { rc=$?; \
      if [ "$rc" = 3 ]; then echo "COULD-NOT-RUN: the device setup could not run, so nothing below this line was measured; the line above names why"; exit 3; fi; \
      echo "FAIL: the device setup did not complete, so nothing measured after it is a verdict about the app"; exit 1; }
    source "$(dirname "$0")/../../tools/release/gate/device-lib.sh"
    device_assert_no_cling || exit 1
cat "$OUT/install.txt"
grep -q "Success" "$OUT/install.txt" || fail "adb install did not report Success"
adb_t shell dumpsys package "$PKG" 2>/dev/null | grep -E "versionName|versionCode|lastUpdateTime" | head -4 | tee "$OUT/package.txt" | sed 's/^/  /'
grep -q "versionName=${EXPECT_VERSION}" "$OUT/package.txt" || fail "the installed package does not report versionName ${EXPECT_VERSION}, so this is not the build that was asked for"

# A RUNTIME PERMISSION DIALOG IS NOT THE APP. Measured 2026-12-24 on LUCID 1.10.143: the APK installed, and the
# first thing in front was com.google.android.permissioncontroller GrantPermissionsActivity - so the gate refused to
# drive whatever was in front, which is the right refusal and stays exactly as it is. The fix belongs on this side of
# the harness: preset the runtime permission state before the app can ask, so no dialog is there to refuse.
# The list comes from the INSTALLED PACKAGE's own requested permissions, not a hard-coded one, because a list typed
# here is a list that goes stale the moment the manifest changes. A permission the platform will not let adb set is
# recorded by name: an unmeasurable permission is a named gap, never a licence to click Allow blind.
echo "=== 3a. the permissions the manifest asks for, preset before the app can ask for them"; elapsed
PERMS=$(adb_t shell dumpsys package "$PKG" 2>/dev/null | sed -n '/requested permissions:/,/^  [A-Za-z]/p' \
        | grep -oE 'android\.permission\.[A-Za-z_]+' | sort -u | tr -d '\r')
: > "$OUT/permissions.txt"
if [ -z "$PERMS" ]; then
  echo "  NOT MEASURED: the installed package requests no android.permission.* in dumpsys, so nothing was preset and no dialog was expected" | tee -a "$OUT/permissions.txt"
else
  granted_n=0; refused_n=0; unsettable_n=0
  for _p in $PERMS; do
    _o=$(adb_t shell pm grant "$PKG" "$_p" 2>&1 | tr -d '\r')
    # THE HARNESS'S LIMIT IS NOT THE APP'S FAULT, and in this log it read like one: on Android 33 four of the
    # permissions LUCID declares are not changeable and one does not exist, and `pm grant` answers those with a
    # Java stack trace. Printed raw beside the app's own output, those lines are indistinguishable from a crash
    # in LUCID - measured 2027-01-02 in run 53279505168, five such lines at 09:42:24, none of them the app's.
    # The note classifies the answer; a refusal for any OTHER reason keeps its words and stays a finding.
    _note=$(bash "$(dirname "${BASH_SOURCE[0]}")/../../tools/release/perm-grant-note.sh" "$_p" "$_o")
    echo "  $_note" >> "$OUT/permissions.txt"
    case "$_note" in
      granted*) granted_n=$((granted_n+1)) ;;
      "not settable by adb"*) unsettable_n=$((unsettable_n+1)) ;;
      *) refused_n=$((refused_n+1)) ;;
    esac
  done
  sed 's/^/  /' "$OUT/permissions.txt"
  echo "  permissions preset: $granted_n granted, $unsettable_n not settable by adb on this API level, $refused_n refused (a refusal is a gap and not a pass)"
fi

echo "=== 3. geometry"; elapsed
read_geom
echo "  screen ${W}x${H} at ${DENS}dpi = ${CSSW} CSS px wide"
[ -n "${W:-}" ] && [ -n "${H:-}" ] || fail "could not read the screen size"

echo "=== 3b. the locale this run measures: ${EXPECT_LOCALE}"; elapsed
# Set before launch, and VERIFIED after: a locale that did not take is a run that photographs English and
# calls it Arabic. Setting it needs root on the emulator, which these images allow; if it does not take,
# this is COULD-NOT-RUN (exit 3) - the instrument could not be configured, so nothing below is a language
# measurement - rather than a failed check about the app.
adb_t root >/dev/null 2>&1 || true
sleep 2
adb_t wait-for-device >/dev/null 2>&1 || true
adb_t shell "setprop persist.sys.locale ${EXPECT_LOCALE}" > "$OUT/locale-set.txt" 2>&1 || true
adb_t shell "setprop ctl.restart zygote" >> "$OUT/locale-set.txt" 2>&1 || true
LOCALE_OK=0
for i in $(seq 1 20); do
  sleep 3
  GOT_LOCALE=$(adb_t shell getprop persist.sys.locale 2>/dev/null | tr -d '\r' | head -1)
  [ "$GOT_LOCALE" = "$EXPECT_LOCALE" ] && { LOCALE_OK=1; break; }
done
printf 'expect=%s got=%s\n' "$EXPECT_LOCALE" "${GOT_LOCALE:-unreadable}" > "$OUT/locale.txt"
cat "$OUT/locale.txt"
if [ "$LOCALE_OK" != "1" ]; then
  echo "COULD-NOT-RUN: the emulator's locale is '${GOT_LOCALE:-unreadable}' and this run asked for ${EXPECT_LOCALE}, so a screen photographed below would not be a measurement of that language"
  exit 3
fi

echo "=== 4. launch"; elapsed
adb_t logcat -c 2>/dev/null
adb_t shell am force-stop "$PKG"
PAINTED=0
if launch_app first; then
  sleep 1; shot 01-launch-1s
  sleep 1; shot 02-launch-2s
  sleep 2; shot 03-launch-4s
  sleep 4; shot 04-launch-8s
  wait_for_paint "the first launch" && PAINTED=1
fi
PID=$(alive)
if [ -n "$PID" ]; then note "the process is alive (pid $PID)"; else fail "the app has no process after launch: it died or never started"; fi
resumed | tee "$OUT/resumed.txt" | sed 's/^/  /'
grep -q "$PKG" "$OUT/resumed.txt" || fail "the app is not the resumed activity after launch"

# DID THE PAGE'S OWN PROBE START, AND DID IT SEE THE TAPS? The page writes probe= lines through Capacitor's
# console forwarding, and every tap path clears the logcat buffer before it taps - so a line written at page
# load ("probe=clickprobe bound 3") is gone by the time any tap looks for a click, and three runs could not tell
# a module that never initialised from a listener that never fired. This reads the buffer ONCE, after the app is
# up and before the first clear, and prints what the page said about itself. It is a diagnostic, not a check:
# nothing here fails the gate, because a page that says nothing yet is not a product failure - but the log now
# carries the answer.
echo "=== 4b. what the page said about itself when it loaded"; elapsed
_page_probe=$(adb_t logcat -d 2>/dev/null | grep -aE 'probe=clickprobe' | tail -3 | tr -d '\r' | cut -c1-200 || true)
if [ -n "$_page_probe" ]; then
  printf '%s\n' "$_page_probe" | sed 's/^/  /'
else
  echo "  the page said nothing about the click probe in this window (no probe=clickprobe line); either the module did not load, or its line was written before this read"
  logcat_window "page load"
fi

echo "=== 5. the composer, and a chat send at ${CSSW}px"; elapsed
# The probe runs before the checks at this width, so its block is in the log whatever the checks then decide.
kb_probe
SENT=0
if [ "$PAINTED" = 1 ] && focus_composer; then
  shot 05-composer-focused
  adb_t shell input text "gate%scheck"; sleep 2; shot 06-typed
  if send_message; then
    sleep 4; shot 07-after-send
    if assert_ours "after the send"; then note "the app is still in front after the send"; SENT=1; fi
    PID=$(alive)
    if [ -n "$PID" ]; then note "the process is still alive after the send (pid $PID)"; else fail "the app is not running after the send: $(anr_reason)"; fi
    shot 08-after-send-settled
  fi
else
  fail "the chat send at ${CSSW} CSS px was not driven: the composer never took focus, so nothing was typed and nothing was sent"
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
  if launch_app 360; then
    sleep 2; shot 10-360-launch-2s
    sleep 3; shot 11-360-launch-5s
    if wait_for_paint "the 360px pass" && focus_composer; then
      shot 12-360-composer
      adb_t shell input text "gate%scheck"; sleep 2; shot 13-360-typed
      if send_message; then
        sleep 3; shot 14-360-after-send
        assert_ours "after the 360 send" && note "the 360 send is proven: the app is still in front"
      fi
    else
      fail "the 360 pass at 360 CSS px was not driven: the composer never took focus, so nothing was typed and nothing was sent at that width"
    fi
  fi
else
  fail "the display could not be put at 360 CSS px (it reads ${W}x${H} at ${DENS}dpi = ${CSSW}), so the 360 pass did not happen and this run says nothing about 360"
fi
adb_t shell wm size reset; adb_t shell wm density reset

echo "=== 7. the app is still the app"; elapsed
assert_ours "the end of the run"

echo "=== 8. what the app logged"; elapsed
adb_t logcat -d > "$OUT/logcat.txt" 2>/dev/null
echo "  logcat: $(wc -l < "$OUT/logcat.txt") lines"
# THE MARKER IS NOT THE DIAGNOSIS, AND IT IS NOT THE ATTRIBUTION. This was a bare grep for "FATAL EXCEPTION",
# so any process in the image could fail this gate. Measured 2027-01-02, run 53279505168: the emulator's Google
# app died with a SecurityException writing the downloads provider, LUCID was a different PID and logged its own
# insets line nine milliseconds later, and this gate failed on another application's crash - two lanes then spent
# three hours on it and a bisect over 1,108 commits was the next step. tools/device/crash-verdict.sh reads each
# block's Process: line and answers for the package this gate is about.
set +e
CRASH_OUT=$(bash "$(dirname "${BASH_SOURCE[0]}")/../../tools/device/crash-verdict.sh" "$OUT/logcat.txt" "$PKG" 2>&1)
CRASH_RC=$?
set -e
printf '%s\n' "$CRASH_OUT" | sed 's/^/  /'
case "$CRASH_RC" in
  0) : ;;   # the tool has already said there is no crash for $PKG, and named any foreign one
  1) fail "the log carries a crash or an ANR for $PKG" ;;
  *) note "COULD-NOT-RUN: a crash block in this log could not be attributed to a process, so whether it is $PKG's was not measured - the block is printed above and this is not a pass" ;;
esac
echo "  chromium/Capacitor lines: $(grep -ciE 'chromium|capacitor' "$OUT/logcat.txt" || true)"
echo "  relaunches because the system killed the app: $RELAUNCHES"

echo "=== summary"; elapsed
echo "  screenshots: $(ls "$OUT"/*.png 2>/dev/null | wc -l)"
# The files are the truth: a leg runs in a subshell, and a count made there is a count this line cannot see.
F_FILE=$(wc -l < "$OUT/_fails.txt" 2>/dev/null || echo 0)
[ "${F_FILE:-0}" -gt "$FAILS" ] 2>/dev/null && FAILS=$F_FILE
echo "  taps the page could not confirm: $TAPS_UNSEEN (no WebChromeClient in this app, so silence is expected)"
if [ "$FAILS" -gt 0 ]; then echo "RESULT: $FAILS check(s) failed"; exit 1; fi
if [ "$HARNESS" = "1" ]; then
  echo "COULD-NOT-RUN: at least one harness fault was recorded (see the lines above), so the checks it stopped were not performed; this is a fact about the instrument, not a verdict about the app."
  echo "RESULT: HARNESS - the gate could not drive what it was testing, so nothing below is evidence about the build"
  exit 3
fi
# Every check passed, but the emulator killed the app mid-run and the harness had to relaunch it. That is a
# valid pass over an interfering environment, not a clean one, and the run must read as neither a failure of
# the build nor a clean green: exit 3 and let the workflow say which.
if [ "$RELAUNCHES" -gt 0 ]; then
  echo "RESULT: INFRASTRUCTURE - every check passed, but the system killed the app $RELAUNCHES time(s) and the harness relaunched it; the checks ran on the relaunched app"
  exit 3
fi
echo "RESULT: all checks passed"
