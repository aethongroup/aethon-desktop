#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install python3 \
  || { echo "FAIL: this gate cannot measure anything without python3"; exit 3; }
# The panel after a task, and an observation of it during one.
#
# What this proves, and nothing else:
#   - after a task the panel is in front again, and the window in front is the app's own package;
#   - that panel carries the task it just ran;
#   - the task that just ran reports success, quoted from the app's own log;
#   - the same three hold at 360dp wide;
#   - a task started from anywhere but the panel does NOT take the screen when it ends.
#
# History, so nobody reads the earlier reds as a regression: until 9 December this gate asserted the panel
# after the task and never passed, and the reason was not the app's panel but the app's design - the panel
# finishes itself before a task starts (an accessibility service cannot read its own package's windows, so a
# panel left in front makes the service blind), and nothing brought it back. The reds before that were real
# statements about a behaviour the app did not have; the app now returns to the panel, but only for a task the
# panel started, which is why the last check above exists. One earlier reading of the logs credited the app
# with a return at +2.7s that was in fact control-gate.sh calling open_panel before it read the panel.
#
# What it records and does NOT gate: what the panel looks like mid-task. While the panel is in front the
# accessibility service cannot see the Wi-Fi switch, so the task pulls Settings back over the panel to keep
# working - the mid-task panel is a window the app closes on itself, and a gate on it would be a gate on
# which window won a race. It was gated until 9 December, and it never once went green for the right reason.
#
# It is a separate script on purpose. Inserting a focus-stealing step into control-gate.sh's flow would
# risk the checks that already work, and a red would then say nothing about either thing.
#
# It turns phone control on itself, from the secure setting, because control-gate.sh ends by turning it
# off on purpose: the first version of this script assumed a bound service and reported NOT REACHED on
# its first run for that reason alone.
#
# It also checks that the read happened while the task was still in flight, from the app's own log
# ("step 1/4" started, no "task ended" yet). A read taken after the task finished is not a mid-task
# read, so it is not counted, and a run that counts none exits 3 - never a pass, because a check that
# never looked is not evidence. The codes are the repo's (tools/release/gate/README.md): 0 nothing failed,
# 1 a row failed, 3 nothing failed but something could not be measured. This gate used to say 2 for that
# last one; 3 is the single spelling now, so a reader never has to know which script produced the number.
#
# What it does NOT prove: any phone but this emulator, or any task other than the one it starts.
set -u
PKG=com.aethon.lucid
SVC="$PKG/com.aethon.lucid.control.LucidControlService"
PANEL="$PKG/.MainActivity"
# The inputs this gate uses, and the one it will not choose for itself.
#
# OUT and ADB keep a default because a default output directory and a default adb binary do not change
# what is measured. The device does: with two emulators attached, bare `adb` answers for whichever the
# daemon picks, and a green would then be a statement about a phone nobody named. So the device is
# resolved from the instrument's own list, named on the row, and refused rather than defaulted. Every
# default this gate does use is printed on the row, so a green says what it measured with.
OUT="${OUT:-/tmp/lucid-panel-midtask}"
ADB="${ADB:-adb}"
# The boot wait and the launch live in one place for the whole fleet: see gate-common/launch-app.sh.
_gate_dir=$(cd "$(dirname "$0")" && pwd)
. "$_gate_dir/../../gate-common/launch-app.sh" 2>/dev/null || true
command -v aethon_wait_for_boot >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gate-common/launch-app.sh could not be sourced from $_gate_dir/../../gate-common, so the panel start cannot wait for a booted system and nothing was measured about this build."; exit 3; }
DEVICE="${DEVICE:-}"
ADB_TIMEOUT="${ADB_TIMEOUT:-90}"
TASK_WAIT="${TASK_WAIT:-90}"
PANEL_SETTLE="${PANEL_SETTLE:-1}"
FAILS=0
OBSERVED=0
AFTER=0
LONE=0
HARNESS=0
END_BASE=0
mkdir -p "$OUT"

# The bound-service reader is one file that this gate and control-gate.sh both read, so the two copies
# can no longer disagree about what "bound" looks like. It is missing beside this gate in a copy that was
# taken without it, and that is a harness fault: without it this gate cannot tell a bound service from an
# unbound one, and a check that cannot recognise what it is looking for reads zero.
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ ! -f "$HERE/a11y-bound.sh" ]; then
  echo "HARNESS: FAIL - a11y-bound.sh is missing beside this gate, so it cannot tell a bound service from an unbound one."
  echo "NOT REACHED"
  exit 3
fi
. "$HERE/a11y-bound.sh"

adb_t() {
  if [ -n "$DEVICE" ]; then timeout "$ADB_TIMEOUT" "$ADB" -s "$DEVICE" "$@"
  else timeout "$ADB_TIMEOUT" "$ADB" "$@"; fi
}
# Which device this run measures. Takes the instrument's own list, so the rule can be proven without an
# emulator: one device is named on the row, none or several is a gate that could not look.
resolve_device() { # "adb devices" output
  local out="$1" serials n
  serials=$(printf '%s\n' "$out" | awk 'NR>1 && $2=="device" {print $1}')
  n=$(printf '%s\n' "$serials" | grep -c .)
  case "$n" in
    1) printf '%s\n' "$serials" ;;
    0) echo "COULD-NOT-RUN: no device is attached (adb devices lists none in state 'device'), so there is nothing to measure. Attach one, or set DEVICE=<serial> to name it."; return 1 ;;
    *) echo "COULD-NOT-RUN: $n devices are attached ($(printf '%s' "$serials" | tr '\n' ' ' | sed 's/ $//')) and this gate will not pick one for you. Set DEVICE=<serial> to name the device this run is about."; return 1 ;;
  esac
}
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
# A command whose refusal changes what this gate measured. Its output is kept, never thrown away: the
# sentence a tool prints when it refuses is the only thing that separates "the app was never asked" from
# "the app was asked and did nothing". The third leg reported "the app was never driven" for two runs while
# its own start request went to /dev/null - the cause was on the line and the line had been deleted.
must() { # what command...
  local what="$1"; shift
  local out rc
  out=$("$@" 2>&1); rc=$?
  out=$(printf '%s' "$out" | tr -d '\r' | tr '\n' ' ' | cut -c1-300)
  if [ "$rc" -ne 0 ]; then
    # defaulted-input-ok: this default only chooses the wording of a failure that has already happened -
    # the row fails on the exit code above, and "no output" is the true description of a command that
    # printed nothing. It decides no comparison and cannot make a failing row pass.
    harness_fail "$what was refused (exit $rc): ${out:-no output}"
    return 1
  fi
  [ -n "$out" ] && note "$what said: $out"
  return 0
}

# The 360 leg is only 360 if the override took, and a set command exiting 0 is not that fact. Read it back.
width_is() { # wanted actual "wm size" output
  local want="$1" out="$2" got
  got=$(printf '%s\n' "$out" | sed -n 's/^Override size: \([0-9]*x[0-9]*\).*/\1/p' | tail -1)
  [ "$got" = "$want" ]
}
# The instrument, not the app: the screen could not be read, or the task never said it finished. Kept apart
# from fail() so a red can say which it is - "the panel did not come back" is a defect, "the ending line never
# came" is a gate that could not look.
# When it gives up, it says what it was looking at. "Was never taken" with no state attached is a shrug
# with a timestamp on it: it cannot tell a panel that never came back from a gate reading the wrong
# screen, and on 9 December two runs in four ended that way with nothing to read afterwards.
# A count of the app's own log lines, or a non-zero exit when the log could not be read at all. The two are
# not the same fact: a count defaulted to 0 and then compared against turns any earlier task in the same run
# into "this one ended", which is a check deciding itself on a number nobody measured. adb's own exit status
# is the first test, because `adb ... | grep -c` answers 0 for a failed adb and for a log with no match alike.
log_count() {
  local log n
  log=$(adb_t logcat -d 2>/dev/null) || return 1
  n=$(printf '%s\n' "$log" | grep -c "LUCID-Control: $1")
  case "$n" in ''|*[!0-9]*) return 1 ;; esac
  printf '%s' "$n"
}

state_now() { # label
  local label="$1" f a t n
  f=$(adb_t shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
  note "state when it gave up ($label): window in front: ${f:-no focus line}"
  a=$(adb_t shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'mResumedActivity|ResumedActivity' | tr -d '\r')
  note "state when it gave up ($label): resumed activity: ${a:-none read}"
  if n=$(log_count "task ended"); then
    note "state when it gave up ($label): the app's log holds $n ending line(s), base was $END_BASE; waited ${TASK_WAIT}s"
  else
    note "state when it gave up ($label): the app's log could not be read at all; waited ${TASK_WAIT}s"
  fi
  if [ -n "${START_SAID:-}" ]; then
    note "state when it gave up ($label): the start request said: $START_SAID"
  fi
  if dump_ui "$OUT/ui-gaveup.xml"; then
    note "state when it gave up ($label): last screen read: $(panel_text "$OUT/ui-gaveup.xml" | cut -c1-240)"
  else
    note "state when it gave up ($label): the screen could not be read at all"
  fi
  adb_t logcat -d 2>/dev/null | grep "LUCID-Control:" | tail -3 | sed 's/^/    /'
}
harness_fail() { echo "HARNESS: $*"; HARNESS=$((HARNESS+1)); state_now "${STATE_LABEL:-before any section}"; }
note() { echo "  $*"; }
# An absent input is not a value. A name defaulted to 'unknown' or a duration defaulted to 0 and then
# printed beside a comparison turns "nobody gave it" into a fact, and the sentence that follows reads
# as a measurement. Absence is a harness fault with its own reason, so the run reports NOT REACHED
# instead of inventing a plausible answer.
need() { # name value what-it-was-for
  [ -n "${2:-}" ] && return 0
  harness_fail "$1 was not given, so $3 was not measured - an absent value is not a value"
  return 1
}

# A dump that produced nothing says why, once, on the run's own page: uiautomator's refusal is the
# difference between a screen that cannot be read and a dump that was never written.
DUMP_SAID=""
dump_ui() {
  local out
  out=$(adb_t shell uiautomator dump /sdcard/ui.xml 2>&1 | tr -d '\r' | tr '\n' ' ' | cut -c1-200)
  adb_t shell cat /sdcard/ui.xml > "$1" 2>/dev/null
  if [ -s "$1" ]; then return 0; fi
  DUMP_SAID="$out"
  [ -n "$out" ] && note "the screen dump said: $out"
  return 1
}
# Which app the dump is a picture of. The root of a uiautomator dump carries package="...", and this is what
# tells a read of the panel from a read of whatever else is in front: on 9 December the mid-task read came
# back as com.android.settings, and the "no setup block" check passed on it because a Settings screen has no
# setup block either. Judging the panel's text without knowing whose text it is is how that happened.
dump_package() { sed -n 's/.*package="\([^"]*\)".*/\1/p' "$1" | head -1; }

# Wait, bounded, for the app's own window to be the one in front, dumping into $2 on every read.
# Returns 0 when it is, 1 when the last read was some other package, 2 when the screen could not be read.
# LAST_PKG carries out the package of the last read, so a red can name what was actually in front.
#
# This is a wait for a state, not a sleep for a duration, and the difference is the whole point: run
# 48336633878 read the screen 2.55s after the app's own ending line and found com.android.settings, and
# the same build in the same run had the panel back 2.70s after its ending. A sleep tuned to 2.7s would
# have passed that night and gone red on the first slower phone, which is a gate that measures the machine.
LAST_PKG=""
wait_for_panel() { # label file [tries]
  local label="$1" file="$2" tries="${3:-5}" i
  LAST_PKG=""
  for i in $(seq 1 "$tries"); do
    if ! dump_ui "$file"; then LAST_PKG="unreadable"; return 2; fi
    LAST_PKG=$(dump_package "$file")
    [ -n "$LAST_PKG" ] || LAST_PKG="unreadable"
    [ "$LAST_PKG" = "$PKG" ] && return 0
    [ "$i" -lt "$tries" ] || break
    note "the window in front is $LAST_PKG, not the panel yet ($label); waiting for the app (read $i of $tries)"
    sleep "$PANEL_SETTLE"
  done
  return 1
}

panel_text() {
  python3 - "$1" <<'PY'
import sys, xml.etree.ElementTree as ET
try:
    t = ET.parse(sys.argv[1])
except Exception:
    print("")
    raise SystemExit(0)
print(" | ".join((n.get("text") or "") for n in t.iter("node") if (n.get("text") or "").strip()))
PY
}
shot() { adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; local s; s=$(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0); [ "$s" -gt 1000 ] || fail "the screenshot $1 came back empty ($s bytes)"; }

# How many return-or-leave lines the app has printed so far, so a leg can print only its own decision and
# not the one the leg before it made. Same shape as log_count: a failed adb is not a log with no matches.
decision_count() {
  local log n
  log=$(adb_t logcat -d 2>/dev/null) || return 1
  n=$(printf '%s\n' "$log" | grep -cE "LUCID-Control: (returned to the panel|left the screen alone)")
  case "$n" in ''|*[!0-9]*) return 1 ;; esac
  printf '%s' "$n"
}

open_panel() {
  # A START THE SYSTEM REFUSED IS NOT THE PANEL FAILING TO OPEN. The output used to go through must(), which
  # reads the exit code - and am start exits 0 having printed "Too early to start activity" while the guest
  # was still booting its activity manager, so the gate then measured whatever was on screen as the panel.
  aethon_wait_for_boot 120 || true
  adb_t shell am start -n "$PANEL" --ez aethon_control_panel true > "$OUT/panel-launch.txt" 2>&1
  if grep -q 'Too early to start activity' "$OUT/panel-launch.txt" 2>/dev/null; then
    echo "COULD-NOT-RUN: the system refused the panel start with \"Too early to start activity\" while it was still booting, so the panel was never opened and nothing below is evidence about the app. This is the emulator, not the build."
    exit 3
  fi
  sleep "${1:-3}"
}

# Phone control on, from the secure setting, the same way control-gate.sh does it. A line in the setting
# is not a bound service, so this waits for dumpsys to name it before saying yes - and it asks the shared
# reader, so it accepts both spellings the image has used instead of only the package name. On 9 December
# this function matched the package only, the image printed the label, and it reported its own success as
# "the system did not bind the service" while printing the bound service as the proof.
enable_phone_control() {
  must "the restricted-settings grant" adb_t shell appops set "$PKG" ACCESS_RESTRICTED_SETTINGS allow
  must "enabling the service" adb_t shell settings put secure enabled_accessibility_services "$SVC"
  must "the accessibility switch" adb_t shell settings put secure accessibility_enabled 1
  local i d
  for i in $(seq 1 20); do
    d=$(adb_t shell dumpsys accessibility 2>/dev/null)
    if a11y_bound_ok "$d"; then
      echo "  the system has the service bound: $(a11y_bound_segment "$d")"
      return 0
    fi
    sleep 1
  done
  # Name the shape it saw, so a log can tell "unbound" apart from "bound in a spelling the reader does not know".
  echo "  the system did not bind the service in 20s."
  echo "  bound services read: $(a11y_bound_segment "$d")"
  echo "  enabled settings line: $(printf '%s' "$d" | tr '\n' ' ' | grep -o 'enabled_accessibility_services=[^ ]*' | head -1)"
  echo "  dumpsys accessibility, first 300 chars: $(printf '%s' "$d" | tr '\n' ' ' | cut -c1-300)"
  return 1
}

# The panel is taller than the screen. At 412 and at 360 the Start button sits below the fold, so the
# first dump does not carry it - and on 9 December this gate read one dump, found no Start, and failed with
# "the panel does not offer Start" about a panel that offers it. control-gate.sh already scrolls for the
# same button; this does the same, and taps as soon as it is on screen. A control below the fold is not a
# control that is missing, and a gate that cannot tell the two apart is judging the viewport.
# The app can leave the front on its own while this gate scrolls. On 48437032142 the launcher took the
# screen at 360dp between two dumps and the leg reported "the panel never showed Start" about a screen
# that was not the panel. Worse, the tap itself is blind: whatever is in front receives it. So the app is
# put back, and no tap is sent unless the window in front is the app at that moment.
bring_panel_back() { # label
  local label="$1" i front
  for i in 1 2 3; do
    front=$(adb_t shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
    case "$front" in
      *"$PKG"*) return 0 ;;
    esac
    note "the window in front is not the app ($label): $(printf '%s' "$front" | cut -c1-160) - putting the app back"
    must "the panel start (bringing it back)" adb_t shell am start -n "$PANEL" --ez aethon_control_panel true
    sleep "$PANEL_SETTLE"
  done
  return 1
}

front_pkg() { # the package of the focused window, or empty when the system named none
  adb_t shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r' | sed -n 's/.* u0 \([^ /}]*\).*/\1/p'
}

# Where the swipe left the phone decides whose fault a missing Start is. The same app before and after is
# a panel that did not scroll; a different app after the swipe is this gate's own gesture leaving the app,
# which is what run 48489518552 did four times and then reported as the panel never showing Start; an
# unreadable window is named as unreadable rather than counted as either. Both directions are planted in
# the self-test, because a fault sentence nobody can provoke is a sentence nobody can trust.
scroll_fault() { # before_pkg after_pkg pkg
  local before="$1" after="$2" want="$3"
  [ "${before:-}" = "$want" ] || { echo before; return 0; }
  [ "${after:-}" = "$want" ] || { echo after; return 0; }
  echo none
}

tap_start() { # label
  local label="$1" i w h xy="" size here
  # The dump's bounds and adb's input coordinates are the same space, and `wm size` names it: the Override
  # line when one is set, the Physical line otherwise. Run 48333306370 read the Physical line while the
  # display was overridden to 360x800, so every swipe started at x=540 on a 360-wide screen and did nothing:
  # four scrolls, and the panel never moved (ui-before-360.xml in that run's artifact is 360x800, ScrollView
  # and all). Override first, then Physical.
  size=$(adb_t shell wm size 2>/dev/null | sed -n 's/^Override size: \([0-9]*\)x\([0-9]*\).*/\1 \2/p' | tail -1)
  [ -n "$size" ] || size=$(adb_t shell wm size 2>/dev/null | sed -n 's/^Physical size: \([0-9]*\)x\([0-9]*\).*/\1 \2/p' | tail -1)
  w=${size%% *}; h=${size##* }
  case "$w" in ''|*[!0-9]*) w=1080 ;; esac
  case "$h" in ''|*[!0-9]*) h=2280 ;; esac
  # Whose window is in front before Start is looked for at all. On 9 December this loop read four dumps
  # at 360dp without asking, and they were com.android.settings: the verdict "the panel never showed
  # Start" was a verdict about a screen nobody had identified. A dump of another app is not the panel
  # missing a control, it is this gate reading the wrong screen, so it is a harness fault.
  wait_for_panel "$label" "$OUT/ui-before-$label.xml" 4
  case $? in
    0) ;;
    2) fail "could not read the panel before starting a task ($label), so nothing was measured"; return 1 ;;
    *) harness_fail "the window in front is $LAST_PKG, not the panel ($label), so this was not a read of the panel and Start was not looked for"; return 1 ;;
  esac
  # Which screen the panel is on, named before Start is looked for. After a task the panel carries its
  # result line ("Wi-Fi is on.") above the step list, and Start sits below both - so a read that stops at
  # the result line and calls Start missing is judging the viewport, not the app. This step says which
  # screen was read, so "no Start control" and "not on the start screen" never share a sentence.
  if dump_ui "$OUT/ui-state-$label.xml"; then
    STATE_TEXT=$(panel_text "$OUT/ui-state-$label.xml")
    case "$STATE_TEXT" in
      *"Start the task"*) note "the panel is on its start screen, with Start visible ($label)" ;;
      *"Wi-Fi is on."*|*"task ended"*) note "the panel is showing the result of the task that just ran ($label): $(printf '%s' "$STATE_TEXT" | cut -c1-120) - Start sits below that, so this leg scrolls to it" ;;
      *) note "the panel's state before Start ($label): $(printf '%s' "$STATE_TEXT" | cut -c1-160)" ;;
    esac
  fi
  for i in 1 2 3 4; do
    if [ "$i" -gt 1 ]; then
      if ! dump_ui "$OUT/ui-before-$label.xml"; then
        fail "could not read the panel before starting a task ($label), so nothing was measured"
        return 1
      fi
      here=$(dump_package "$OUT/ui-before-$label.xml")
      [ -n "$here" ] || here="unreadable"
      if [ "$here" != "$PKG" ]; then
        harness_fail "the window in front became $here while scrolling for Start ($label), so this was not a read of the panel"
        return 1
      fi
    fi
    case "$(panel_text "$OUT/ui-before-$label.xml")" in
      *"Start the task"*)
        note "the panel offers Start ($label)"
        xy=$(python3 lucid-android-src/gate/panel-tap.py "$OUT/ui-before-$label.xml" "Start the task" 2>/dev/null)
        break ;;
    esac
    note "'Start the task' is not on screen yet ($label); scrolling and reading again (attempt $i of 4)"
    # The swipe has to stay inside the content. It used to start at 9/10 of the height, which on this
    # image is the system's own gesture area: every scroll was a swipe up from the bottom edge, so it went
    # home instead of scrolling. Run 48489518552 then read the launcher after each attempt, brought the
    # panel back, and after four tries blamed the panel for never showing Start - a gesture this gate sent
    # reported as an app fault. From two thirds of the height to three tenths is inside the list on every
    # layout, and where the swipe left the phone is read rather than assumed.
    BEFORE_PKG=$(front_pkg)
    adb_t shell input swipe $((w/2)) $((h*2/3)) $((w/2)) $((h*3/10)) 300 >/dev/null 2>&1
    sleep 1
    AFTER_PKG=$(front_pkg)
    case "$(scroll_fault "$BEFORE_PKG" "$AFTER_PKG" "$PKG")" in
      before)
        harness_fail "the window in front before scrolling is ${BEFORE_PKG:-NOT READ}, not the panel ($label), so this was not a read of the panel and Start was not looked for"
        return 1 ;;
      after)
        harness_fail "the scroll gesture itself left the app ($label): the window in front after the swipe is ${AFTER_PKG:-NOT READ}, so the panel was not scrolled and Start was not looked for"
        return 1 ;;
    esac
    if ! bring_panel_back "$label"; then
      harness_fail "the app could not be brought back to the front after scrolling for Start ($label), so Start was not tapped and nothing was measured"
      return 1
    fi
  done
  if [ -z "${xy:-}" ]; then
    case "$(panel_text "$OUT/ui-before-$label.xml")" in
      *"Start the task"*) fail "Start was in the dump but its rect could not be read ($label)" ;;
      *) fail "the panel never showed 'Start the task' in 4 reads with scrolling ($label), so no task could be put in flight (last read: $(panel_text "$OUT/ui-before-$label.xml" | cut -c1-200))" ;;
    esac
    return 1
  fi
  if ! bring_panel_back "$label"; then
    harness_fail "the window in front is not the app at the moment of the tap ($label), so Start was not tapped - a tap here would land on whatever took the screen"
    return 1
  fi
  adb_t shell input tap $xy
  note "tapped Start ($label)"
  return 0
}

# Read the panel while a task runs and judge it. $1 is a label used for the files.
# Returns 0 when the read happened mid-task, 3 when the task had already ended by the time the panel
# was read (that read is discarded, not judged).
read_midtask() {
  local label="$1" step_before ended_before step_after ended_after txt
  if ! step_before=$(log_count "step 1/4") || ! ended_before=$(log_count "task ended"); then
    harness_fail "could not read the app's own log before the tap ($label), so a read here could not be timed and is not judged"
    return 1
  fi
  END_BASE=$ended_before
  tap_start "$label" || return 1
  # Read the panel while the task runs, and prove the dump is the panel before judging a word of it.
  # The task pushes Settings in front a moment after the tap, so wait for that push to land before asking
  # for the panel - asking first lets Settings win the front. Then the dump has to say LUCID. Run
  # 48333306370 read the Settings Wi-Fi screen here and passed the "no setup block" check on it, because a
  # Settings screen has no setup block either: a check that cannot tell whose screen it is reading will
  # always find nothing wrong with it.
  sleep 1
  local i pkg=""
  for i in 1 2 3; do
    open_panel 0
    if ! dump_ui "$OUT/ui-$label.xml"; then fail "could not read the screen while a task ran ($label), so nothing was measured"; return 1; fi
    pkg=$(dump_package "$OUT/ui-$label.xml")
    [ -n "$pkg" ] || pkg="unreadable"   # the dump carried no package line at all, which is its own answer
    case "$pkg" in
      "$PKG") note "the window in the dump is the panel ($label)"; break ;;
      *) note "the window in the dump is $pkg, not the panel ($label); asking for the panel again" ;;
    esac
    sleep 1
  done
  if [ "$pkg" != "$PKG" ]; then
    note "OBSERVATION ($label): the panel never came in front of the running task - the dump carried $pkg instead. That is the task keeping Settings in front to do its job, not a defect, and it is not judged here."
    return 3
  fi
  txt=$(panel_text "$OUT/ui-$label.xml")
  shot "panel-midtask-$label"
  if ! step_after=$(log_count "step 1/4") || ! ended_after=$(log_count "task ended"); then
    harness_fail "could not read the app's own log after the read ($label), so whether a task was in flight could not be told"
    return 1
  fi
  if [ "$ended_after" -gt "$ended_before" ]; then
    note "OBSERVATION ($label): the task had already ended when the panel was read - step 1/4 ${step_before} -> ${step_after}, task ended ${ended_before} -> ${ended_after}. Nothing is judged on this read."
    return 3
  fi
  if [ "$step_after" -le "$step_before" ]; then
    fail "the tap started nothing, so there was no task in flight to read ($label): step 1/4 ${step_before} -> ${step_after}"
    return 1
  fi
  note "the app's own log says the task was still in flight for this read ($label): step 1/4 ${step_before} -> ${step_after}, task ended ${ended_before} -> ${ended_after}"
  # Recorded, not judged. The panel mid-task is a window the app closes on itself: while the panel is in front
  # the accessibility service cannot see the Wi-Fi switch, so the task pulls Settings back over it ("no switch
  # yet; other windows were [...]; bringing Settings back and looking again" in ControlEngine). A gate on this
  # read would be gating on which window won a race. What is asserted is the panel after the task, below.
  # Each of these four lines carries its own reason for not being a check. A row that records an observation
  # and asserts nothing on it is decoration, and a count in the summary ("N recorded and not gated") tells a
  # reader that something was recorded without telling them why it was not judged.
  local why="recorded, not judged: which window is in front mid-task is a race the app closes on itself, and the assertion this row makes is the read after the task, below"
  case "$txt" in
    *"Turn it on"*|*"Allow restricted settings"*|*"two screens"*)
      note "OBSERVATION ($label): the setup block was on the panel while a task ran - $why" ;;
    *) note "OBSERVATION ($label): no setup block on the panel while a task ran - $why" ;;
  esac
  case "$txt" in
    *"The task:"*|*"step 1"*|*"Running"*)
      note "OBSERVATION ($label): the panel carried the task while it ran - $why" ;;
    *) note "OBSERVATION ($label): the panel did not carry the task while it ran - $why (read: $(echo "$txt" | cut -c1-160))" ;;
  esac
  OBSERVED=$((OBSERVED+1))
  return 0
}

# Waits for the app's own ending line, so "the task finished" is the app's statement and not a sleep.
# Whether the app started a task since a mark. This is the fact that separates the instrument from the
# build: no step line means the app was never driven, and a step line with no ending line means the app
# started a task and never finished it. Runs 48428063751 and 48429872812 both ended with the app silent for
# 103 seconds while this leg reported a harness fault, which filed a product defect as a broken instrument.
task_started_since() { # base
  local now
  now=$(log_count "step " 2>/dev/null) || return 2
  case "$now" in ''|*[!0-9]*) return 2 ;; esac
  [ "$now" -gt "$1" ]
}

# The ending line, or the reason there is none, named as the build or as the instrument. A task that
# started and never ended is a failure of the build and is counted as one - it must never land in the
# harness count, because then the total says "could not look" about a task the app had in flight.
await_task_end_named() { # label base
  local label="$1" base="$2" started laststep
  if await_task_end "$label"; then return 0; fi
  task_started_since "$base"
  started=$?
  case "$started" in
    0)
      laststep=$(adb_t logcat -d 2>/dev/null | grep "LUCID-Control: step " | tail -1 | tr -d '\r')
      fail "task_never_ended ($label): the app's own log shows a task in flight and no ending line within ${TASK_WAIT}s. Last step it reached: ${laststep#*LUCID-Control: }"
      state_now "$label"
      return 1
      ;;
    1)
      harness_fail "no task started on this leg ($label): the app's log shows no step line within ${TASK_WAIT}s, so the app was never driven and nothing about the panel could be measured${START_SAID:+; the start request said: $START_SAID}"
      return 1
      ;;
    *)
      harness_fail "the app's log could not be read on this leg ($label), so whether a task started or ended is unknown"
      return 1
      ;;
  esac
}

await_task_end() { # label
  local label="$1" i now
  local blind=0
  for i in $(seq 1 "$TASK_WAIT"); do
    if now=$(log_count "task ended"); then
      if [ "$now" -gt "$END_BASE" ]; then
        # This is a poll counter from the moment this function began, not time since Start.
        note "the app's log contains a new task ending ($label), found on poll ${i}"
        return 0
      fi
    else
      blind=$((blind+1))
    fi
    sleep 1
  done
  [ "$blind" -gt 0 ] && note "the app's log could not be read on ${blind} of $TASK_WAIT attempt(s) while waiting ($label)"
  return 1
}

# The app and system write to the same device log. Require a fresh Start, then an observed
# Home resume (or a successful, observed launch), then the task ending. A command sent is
# not a screen taken, and poll counts after a UI dump cannot tell which happened first.
# Print linkable line numbers so a missed measurement names what was and was not seen.
stall_order() { # marker, takeover mode, expected Home package; logcat on stdin
  awk -v mark="$1" -v mode="$2" -v home="$3" '
    index($0,"LucidGate: " mark " armed") { armed=NR; started=begun=taken=ended=0; next }
    !armed || ended { next }
    /LUCID-Control: step 1\/4:/ && !started { started=NR; next }
    !started { next }
    index($0,"LucidGate: " mark " " mode " begin") { begun=NR; taken=0; next }
    /LUCID-Control: task ended/ { ended=NR; next }
    begun && !taken && home!="" {
      if (index($0,"LucidGate: " mark " " mode " confirmed")) taken=NR
      else if ($0 ~ /wm_on_(top_resumed_gained|resume)_called:/ &&
               (index($0,home ".") || index($0,home "/"))) taken=NR
    }
    END {
      printf "armed=%d start=%d takeover_requested=%d takeover_observed=%d task_ended=%d\n", armed,started,begun,taken,ended
      exit !(armed && started && begun && taken && ended && armed<started && started<begun && begun<taken && taken<ended)
    }'
}

# Does this screen carry a task? One function, so the answer can be tested without an emulator and a
# planted fault can prove the assertion is capable of saying no.
# "Carries the task" means the panel's own task title, not any screen that happens to use one of the words
# this used to accept. The setup block says "Allow notifications - so Stop works from other apps", so a
# matcher that accepted "Stop" accepted the setup block - and a check that can be satisfied by the screen it
# is meant to tell itself apart from is not a check.
panel_carries_task() {
  case "$1" in
    *"The task:"*) return 0 ;;
    *) return 1 ;;
  esac
}

# A planted fault, runnable without an emulator: the assertion has to say yes to a screen that carries a
# task and no to a screen that does not. Break the matcher and one of these two lines flips - which is the
# only way to know the green means "measured" rather than "did not object".

# The panel after the task. This is the assertion, and it is the moment the state can be true: after a task
# the app is back on its panel, showing the task it just ran and how it ended. Three things have to hold, and
# each is named so a red says which one broke:
#   1. the window in front is the app's own package - read from the dump, not from a window title;
#   2. the panel carries the task it just ran;
#   3. the task that just ran reports success, quoted from the app's own log.
# The decision itself, over the three facts it is made of: the app's own ending line, which window is in front,
# and what the panel says. Kept apart from the device reads so a recorded screen can be judged by the same code
# the gate runs - which is what gives this assertion a positive control that is not a LUCID release.
# Prints the reason it decided; 0 pass, 1 fail.
judge_panel_after() { # ending_line front_pkg xml
  local ending="$1" front="$2" xml="$3" txt
  case "$ending" in
    *"task ended done:"*) ;;
    "") echo "the app wrote no ending line, so nothing says the task finished"; return 1 ;;
    *) echo "the task that just ran did not report success: ${ending#*LUCID-Control: }"; return 1 ;;
  esac
  if [ "$front" != "$PKG" ]; then
    echo "after the task the window in front is $front, not the panel"
    return 1
  fi
  txt=$(panel_text "$xml")
  if panel_carries_task "$txt"; then
    echo "the panel came back and carries the task it just ran"
    return 0
  fi
  echo "the panel came back but does not carry the task it just ran: $(printf '%s' "$txt" | cut -c1-200)"
  return 1
}

assert_panel_after_task() { # label
  local label="$1" line focus txt rc
  line=$(adb_t logcat -d 2>/dev/null | grep "LUCID-Control: task ended" | tail -1 | tr -d '\r')
  # The ending line is judged once, in judge_panel_after, together with the screen. Judging it here as
  # well made one fact count as two failures, which is a red leg that overstates what went wrong.
  note "the app's own ending line ($label): ${line#*LUCID-Control: }"
  # A panel that did not come back is either a decision the app made or a decision it never made, and those
  # are different findings: the first is a product defect, the second is a task that never reached its own
  # ending. This row printed neither until run 48504788833, where the panel stayed on Settings in both legs
  # of both builds and its own log could not say which of the two it was.
  app_return_line "$label" "${DEC_BASE:-}"
  keep_leg_log "$label"
  # The app brings the panel back itself, about 2.7s after its ending line on this image, so the read
  # waits for that state instead of sampling once at a moment the app has not reached yet.
  wait_for_panel "$label" "$OUT/ui-after-$label.xml" 6
  rc=$?
  shot "panel-after-$label"
  focus=$(adb_t shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')
  [ -n "$focus" ] || focus="no focus line"
  case "$rc" in
    0) ;;
    2) harness_fail "could not read the screen after the task ($label), so its state was not measured"; return 1 ;;
    *) fail "after the task the window in front is $LAST_PKG, not the panel ($label) - focus: $focus. The panel did not come back within the wait."; return 1 ;;
  esac
  note "after the task the window in front is the app's own package ($label): $LAST_PKG"
  if reason=$(judge_panel_after "$line" "$LAST_PKG" "$OUT/ui-after-$label.xml"); then
    note "$reason ($label)"
  else
    fail "$reason ($label) - focus: $focus"
  fi
  AFTER=$((AFTER+1))
}

# The other half of the same behaviour, and the half that keeps the fix from becoming a screen grab: a task
# that was NOT started from the panel must leave the screen where the person left it. The service carries
# that fact from the panel's Start, so a task started any other way passes nothing, and the panel must not
# appear when it ends. Without this row, making the return unconditional would look like a pass.
# The app decides whether to bring its panel back, and it says why in its own log: "returned to the panel: this
# task was started from it", or "left the screen alone: ... and the window in front is X rather than the screen
# it was working on (Y)". A verdict that infers the reason from the screen cannot tell a wrong decision from a
# right one that read the screen wrongly, so the app's own line is printed beside the read.
# The dumps and screenshots are kept for every leg; the app's own log was not, and that is what turned a
# question this gate did not anticipate into another run. A leg now keeps its whole logcat beside its
# evidence, so the next question can be asked of the artifact instead of the device.
keep_leg_log() { # label
  local label="$1" f="$OUT/leg-$1-logcat.txt"
  if adb_t logcat -d > "$f" 2>/dev/null && [ -s "$f" ]; then
    note "the whole logcat for this leg is kept at $(basename "$f") ($(wc -l < "$f") lines)"
  else
    note "the logcat for this leg could not be kept ($label), so this leg cannot be asked anything later that it did not print"
  fi
}

app_return_line() { # label [base]
  local label="$1" base="${2:-}" said log
  case "$base" in ''|*[!0-9]*) base="" ;; esac
  log=$(adb_t logcat -d 2>/dev/null) || { note "the app's log could not be read ($label), so whether it decided to come back is not known for this leg"; return 0; }
  if [ -n "$base" ]; then
    # Only this leg's decisions: a line from the leg before it is not this leg's answer.
    said=$(printf '%s\n' "$log" | grep -E "LUCID-Control: (returned to the panel|left the screen alone)" | tail -n +"$((base + 1))" | tr -d '\r')
  else
    said=$(printf '%s\n' "$log" | grep -E "LUCID-Control: (returned to the panel|left the screen alone)" | tail -2 | tr -d '\r')
  fi
  if [ -n "$said" ]; then
    printf '%s\n' "$said" | while IFS= read -r l; do note "the app's own line ($label): ${l#*LUCID-Control: }"; done
  else
    note "the app printed no return-or-leave line ($label), so whether it decided to come back is not in its log for this leg"
  fi
}

# Home is a request, not a fact. Run 48465220182's stall leg pressed Home one second after Start and the task
# still ended "done: Wi-Fi is on." four seconds later - it had its screen, so nothing was stalled and the panel
# that came back was the product working, not a takeover. The premise of this leg is a fact about where the
# screen is after Home, so it is read rather than assumed. Both directions are planted in the self-test.
# Home is a request the launcher may ignore, decline, or satisfy after the read. So the screen is taken by
# starting another package, and the leg requires that package to be the one in front before it judges anything -
# a fact it read, not a hope it pressed. This is the same rule as screen_was_taken: the premise of an assertion
# is read, and a premise that was not read makes the row not measured rather than red.
home_reached() { # foreground_package wanted_package
  local here="$1" want="$2"
  [ -n "$here" ] || return 1
  [ -n "$want" ] || return 1
  [ "$here" = "$want" ]
}

screen_was_taken() { # foreground_package task_screen_package
  local here="$1" task="$2"
  [ -n "$here" ] || return 1
  [ -n "$task" ] || return 1
  [ "$here" = "$task" ] && return 1
  return 0
}

# Which of the two faults a panel in front after a stalled task is. The app's own line decides it: a
# return line means it came back for a task the person had left, and anything else means the panel took a
# screen nothing asked it for. Kept as a function so both directions can be planted in the self-test.
return_fault() { # the app's last return-or-leave line
  case "${1:-}" in
    *"returned to the panel"*) echo left ;;
    *) echo unasked ;;
  esac
}

assert_screen_left_alone() { # label
  local label="$1" spkg
  if ! dump_ui "$OUT/ui-after-$label.xml"; then
    harness_fail "could not read the screen after the task ($label), so whether the panel took it was not measured"
    return 1
  fi
  spkg=$(dump_package "$OUT/ui-after-$label.xml")
  [ -n "$spkg" ] || spkg="unreadable"
  if [ "$spkg" = "$PKG" ]; then
    # Two different faults end with the panel in front, and they must not share a sentence. The app's own
    # line says which one this is: "returned to the panel: this task was started from it" means the panel
    # came back for a task the person had already left - the case the product's own rule is about, where
    # the answer is to leave the screen alone - and no return line at all means the panel took a screen
    # nothing asked it for. Run 48499495561 was the first, and the row called it the second.
    case "$(return_fault "$(adb_t logcat -d 2>/dev/null | grep -E "LUCID-Control: (returned to the panel|left the screen alone)" | tail -1)")" in
      left)
        fail "the panel came back for a task the person had left ($label): the window in front is $spkg, and the app's own line says it returned because the panel started the task - the person was not on the task's screen any more, so this screen should have been left alone"
        return 1 ;;
      *)
        fail "the panel took the screen for a task it did not start ($label): the window in front is $spkg, and nothing asked for it"
        return 1 ;;
    esac
  fi
  note "the screen was left alone ($label): the window in front is $spkg"
  LONE=$((LONE+1))
}

if [ "${1:-}" = "--selftest" ]; then
  rc=0
  # The swipe's own fault, both ways: a scroll that stayed in the app is not a fault, a swipe that left the
  # app is this gate's gesture and not a missing control, and a read taken on another app before scrolling
  # is named before the swipe rather than blamed on the panel after it.
  [ "$(scroll_fault com.aethon.lucid com.aethon.lucid com.aethon.lucid)" = none ] \
    || { echo "SELFTEST FAIL: a scroll that stayed inside the app was called a fault"; rc=1; }
  [ "$(scroll_fault com.aethon.lucid com.google.android.apps.nexuslauncher com.aethon.lucid)" = after ] \
    || { echo "SELFTEST FAIL: a swipe that left the app was not named as the gesture's own fault"; rc=1; }
  [ "$(scroll_fault com.google.android.apps.nexuslauncher com.aethon.lucid com.aethon.lucid)" = before ] \
    || { echo "SELFTEST FAIL: a read taken on another app before scrolling was not named"; rc=1; }
  [ "$(scroll_fault "" "" com.aethon.lucid)" = before ] \
    || { echo "SELFTEST FAIL: an unreadable window before scrolling was counted as the panel"; rc=1; }
  [ "$(scroll_fault com.aethon.lucid "" com.aethon.lucid)" = after ] \
    || { echo "SELFTEST FAIL: a window that became unreadable after the swipe was counted as the panel"; rc=1; }
  # Two faults, two sentences: the panel in front after a task the person left is not the same fault as
  # the panel taking a screen nothing asked it for, and the app's own line is what tells them apart.
  [ "$(return_fault "returned to the panel: this task was started from it")" = left ] \
    || { echo "SELFTEST FAIL: a return after a task the person left was not named as that fault"; rc=1; }
  [ "$(return_fault "")" = unasked ] \
    || { echo "SELFTEST FAIL: a panel in front with no return line was not named as taking a screen nothing asked for"; rc=1; }
  [ "$(return_fault "left the screen alone: this task was not started from the panel")" = unasked ] \
    || { echo "SELFTEST FAIL: a leave line was read as a return"; rc=1; }
  # The after-task row now prints the app's own decision, and it must print this leg's, not the last leg's.
  # Plant both: a log with two decisions and a base of 1 prints the second and never the first.
  arl=$( ( note() { printf 'NOTE %s\n' "$*"; }; adb_t() { printf '12-10 08:00:00 I LUCID-Control: returned to the panel: this task was started from it\n12-10 08:05:00 I LUCID-Control: left the screen alone: this task was not started from the panel\n'; }; app_return_line leg 1 ) 2>&1 )
  case "$arl" in
    *"08:00:00"*) echo "SELFTEST FAIL: a decision from before this leg was printed as this leg's own"; rc=1 ;;
    *"not started from the panel"*) ;;
    *) echo "SELFTEST FAIL: this leg's own decision did not reach the row: $arl"; rc=1 ;;
  esac
  panel_carries_task "The task: turn the Wi-Fi on | 1.  Open Settings | Stop" \
    || { echo "SELFTEST FAIL: a screen that carries a task was read as carrying none"; rc=1; }
  panel_carries_task "Phone control is on. | Turn it on - two screens | 1. Settings > Apps > LUCID > the three dots" \
    && { echo "SELFTEST FAIL: a setup screen with no task on it was read as carrying one"; rc=1; }
  panel_carries_task "Phone control is on. | Allow notifications - so Stop works from other apps | Open Accessibility settings" \
    && { echo "SELFTEST FAIL: the setup block was read as carrying a task because it contains the word Stop"; rc=1; }
  # The leg classifier: three facts, three different answers. A build that started a task and never
  # finished it is a failure of the build, not a harness fault - runs 48428063751 and 48429872812 both
  # filed 103 seconds of app silence as a broken instrument, which is a product defect wearing the
  # instrument's name. Break the classifier and one of these three lines flips.
  # The stall leg's premise, both ways: Home is a request and the screen is a fact. A leg that assumed the
  # screen was taken judged run 48465220182's panel return as a takeover when the task had kept its screen and
  # finished its work. Plant the fault - make this always answer "taken" - and the first line goes red.
  screen_was_taken "com.android.settings" "com.android.settings" \
    && { echo "SELFTEST FAIL: a screen still in front was read as taken away"; rc=1; }
  screen_was_taken "" "com.android.settings" \
    && { echo "SELFTEST FAIL: an unreadable screen was read as taken away"; rc=1; }
  screen_was_taken "com.android.launcher3" "" \
    && { echo "SELFTEST FAIL: a screen with no known task screen was read as taken away"; rc=1; }
  screen_was_taken "com.android.launcher3" "com.android.settings" \
    || { echo "SELFTEST FAIL: a screen that really was taken away was read as still there"; rc=1; }
  # And the package the leg asked for has to be the one it got, or the taking was not observed either.
  home_reached "com.android.launcher3" "com.android.launcher3" \
    || { echo "SELFTEST FAIL: the package the leg started was not read as in front"; rc=1; }
  home_reached "com.android.settings" "com.android.launcher3" \
    && { echo "SELFTEST FAIL: a different package in front was read as the one the leg started"; rc=1; }
  home_reached "" "com.android.launcher3" \
    && { echo "SELFTEST FAIL: an unreadable screen was read as the package the leg started"; rc=1; }
  cls() { # want_build_failures want_harness_faults steps_in_log log_broken
    FAILS=0; HARNESS=0
    local want_f="$1" want_h="$2" steps="$3" broken="$4"
    log_count() { [ "$broken" = "yes" ] && return 1; printf '%s' "$steps"; }
    await_task_end() { return 1; }
    adb_t() { printf '12-09 23:20:26 I LUCID-Control: step 2/4: Looking for the Wi-Fi switch\n'; }
    state_now() { :; }
    await_task_end_named leg 5 >/dev/null 2>&1
    [ "$FAILS" -eq "$want_f" ] || { echo "SELFTEST FAIL: steps=$steps log_broken=$broken gave $FAILS build failure(s), wanted $want_f"; rc=1; }
    [ "$HARNESS" -eq "$want_h" ] || { echo "SELFTEST FAIL: steps=$steps log_broken=$broken gave $HARNESS harness fault(s), wanted $want_h"; rc=1; }
  }
  cls 1 0 9 no
  cls 0 1 5 no
  cls 0 1 5 yes
  # and the named reason has to reach the line, or the page shows a count with no name on it
  clsout=$( ( log_count() { printf '9'; }; await_task_end() { return 1; }; adb_t() { printf ''; }; state_now() { :; }; await_task_end_named svc 5 ) 2>&1 )
  case "$clsout" in
    *task_never_ended*) ;;
    *) echo "SELFTEST FAIL: the fail line does not name task_never_ended: $clsout"; rc=1 ;;
  esac
  # The start request's own sentence has to reach the line, or the leg says "never driven" with no cause.
  clsout=$( ( START_SAID="Error: not allowed to start service Intent"; log_count() { printf '0'; }; await_task_end() { return 1; }; adb_t() { printf ''; }; state_now() { :; }; await_task_end_named svc 0 ) 2>&1 )
  case "$clsout" in
    *"the start request said: Error: not allowed to start service Intent"*) ;;
    *) echo "SELFTEST FAIL: the harness line does not carry what the start request said: $clsout"; rc=1 ;;
  esac
  # A command the gate depends on, refusing, is the instrument's fault and it is named with its sentence.
  ref=$( ( FAILS=0; HARNESS=0; note() { :; }; must "the start request" false ) 2>&1 )
  case "$ref" in
    *"the start request was refused (exit 1)"*) ;;
    *) echo "SELFTEST FAIL: a refused command was not named: $ref"; rc=1 ;;
  esac
  # The 360 leg is only 360 if the override took; a set command exiting 0 is not that fact.
  width_is 360x800 "Physical size: 1080x2400
Override size: 360x800" || { echo "SELFTEST FAIL: width_is rejected an applied 360x800 override"; rc=1; }
  width_is 360x800 "Physical size: 1080x2400" && { echo "SELFTEST FAIL: width_is accepted no override at all"; rc=1; }
  width_is 360x800 "Override size: 1080x2400" && { echo "SELFTEST FAIL: width_is accepted the wrong override"; rc=1; }
  # The device is an input, not a default. One attached device is named; none or several is a refusal
  # that names DEVICE, because a gate that picks a phone for you can go green on a phone nobody chose.
  d1=$(resolve_device "List of devices attached
emulator-5554	device
")
  [ "$d1" = "emulator-5554" ] || { echo "SELFTEST FAIL: resolve_device did not name the one attached device (got '$d1')"; rc=1; }
  d0=$(resolve_device "List of devices attached

" 2>&1)
  case "$d0" in
    "COULD-NOT-RUN: no device"*"DEVICE="*) ;;
    *) echo "SELFTEST FAIL: no attached device was not refused naming DEVICE: $d0"; rc=1 ;;
  esac
  d2=$(resolve_device "List of devices attached
emulator-5554	device
emulator-5556	device
" 2>&1)
  case "$d2" in
    "COULD-NOT-RUN: 2 devices are attached"*"DEVICE="*) ;;
    *) echo "SELFTEST FAIL: two attached devices were not refused naming DEVICE: $d2"; rc=1 ;;
  esac
  # Same log order, with both endings and a missing witness planted. No wall-clock guess.
  fx_arm='I LucidGate: proof armed'; fx_start='I LUCID-Control: step 1/4: Opening Settings'
  fx_begin='I LucidGate: proof home begin'; fx_resume='I wm_on_resume_called: [0,com.example.home.Launcher,resume]'
  fx_end='I LUCID-Control: task ended done: Wi-Fi is on.'
  if ! printf '%s\n' "$fx_arm" "$fx_start" "$fx_begin" "$fx_resume" "$fx_end" | stall_order proof home com.example.home; then
    echo 'SELFTEST FAIL: Home resumed before task end but the gate could not read the order'; rc=1
  fi
  if printf '%s\n' "$fx_arm" "$fx_start" "$fx_begin" "$fx_end" "$fx_resume" | stall_order proof home com.example.home; then
    echo 'SELFTEST FAIL: Home resumed after task end but counted as mid-task'; rc=1
  fi
  if printf '%s\n' "$fx_resume" "$fx_arm" "$fx_start" "$fx_begin" "$fx_end" | stall_order proof home com.example.home; then
    echo 'SELFTEST FAIL: a stale resume before this leg counted as a takeover'; rc=1
  fi
  if printf '%s\n' "$fx_arm" "$fx_start" "$fx_begin" "$fx_resume" "$fx_end" | stall_order proof home com.example.other; then
    echo 'SELFTEST FAIL: a different app resume counted as Home'; rc=1
  fi
  # The assertion's own positive and negative controls, replayed from the screens run 48461507111 recorded.
  # The positive is the part that matters: without a screen that passes, "this assertion can say yes" rests
  # on a release - and a release is what the assertion is judging. A fixture is not a release.
  FX="$(dirname "$0")/fixtures/panel-after"
  if [ ! -f "$FX/cases.txt" ]; then
    echo "SELFTEST FAIL: $FX/cases.txt is missing, so the panel-after assertion has no positive control"
    rc=1
  else
    fx_n=0; fx_bad=0
    while IFS='|' read -r fx_want fx_front fx_ending fx_file fx_why; do
      case "$fx_want" in ''|'#'*) continue ;; esac
      fx_n=$((fx_n+1))
      case "$fx_why" in
        start:*)
          # The Start row: the same question tap_start asks - does this screen offer "Start the task".
          if panel_text "$FX/$fx_file" | grep -q "Start the task"; then fx_got=pass; else fx_got=fail; fi
          fx_reason="the Start row read $( [ "$fx_got" = pass ] && echo 'Start on the screen' || echo 'no Start on the screen' )" ;;
        *)
          if fx_reason=$(judge_panel_after "$fx_ending" "$fx_front" "$FX/$fx_file"); then fx_got=pass; else fx_got=fail; fi ;;
      esac
      if [ "$fx_got" = "$fx_want" ]; then
        echo "  fixture $fx_got as recorded: $fx_file - $fx_why"
      else
        echo "SELFTEST FAIL: fixture $fx_file judged $fx_got, wanted $fx_want ($fx_reason)"
        fx_bad=$((fx_bad+1)); rc=1
      fi
    done < "$FX/cases.txt"
    [ "$fx_n" -ge 3 ] || { echo "SELFTEST FAIL: only $fx_n fixture(s) read from $FX/cases.txt, so the positive control may be missing"; rc=1; }
    [ "$fx_bad" -eq 0 ] && echo "  $fx_n recorded screen(s) judged as recorded, including one that passes"
  fi
  [ "$rc" -eq 0 ] && echo "SELFTEST PASS: yes to a task screen, no to a setup screen, a task that never ended is the build's failure, a refused command and the start request's own sentence reach the line, the 360 override is read back, a device is named or refused rather than guessed, a task still running when Home landed is measured while one that ended first is not, and the recorded screens from run 48461507111 judge as they did on the device - including one that passes, so the positive control is not a release"
  exit "$rc"
fi

# The inputs this run is using, printed once so a green names them, and the device resolved or refused
# before any row is measured on it.
if [ -n "$DEVICE" ]; then
  note "inputs: device=$DEVICE (named by DEVICE), adb=$ADB, adb_timeout=${ADB_TIMEOUT}s, task_wait=${TASK_WAIT}s, panel_settle=${PANEL_SETTLE}s, out=$OUT"
else
  if ! resolved=$(resolve_device "$("$ADB" devices 2>&1)"); then
    echo "$resolved"
    echo "COULD-NOT-RUN: the gate never got the device it measures, so nothing was measured on anything."
    exit 3
  fi
  DEVICE="$resolved"
  note "inputs: device=$DEVICE (the only one attached), adb=$ADB, adb_timeout=${ADB_TIMEOUT}s, task_wait=${TASK_WAIT}s, panel_settle=${PANEL_SETTLE}s, out=$OUT"
fi

echo "== the panel mid-task (observation only): 412dp"
STATE_LABEL="412"
adb_t shell wm size reset >/dev/null 2>&1
adb_t shell wm density reset >/dev/null 2>&1
if ! enable_phone_control; then
  fail "phone control could not be turned on for this run, so no task could be put in flight"
  echo "NOT REACHED"
  exit 3
fi
open_panel 3
STEP_BASE=$(log_count "step " 2>/dev/null) || STEP_BASE=0
case "$STEP_BASE" in ''|*[!0-9]*) STEP_BASE=0 ;; esac
DEC_BASE=$(decision_count) || DEC_BASE=""
read_midtask 412 || true
if await_task_end_named 412 "$STEP_BASE"; then assert_panel_after_task 412 || true; fi

echo "== the same at 360dp"
STATE_LABEL="360"
adb_t shell wm size 360x800 >/dev/null 2>&1
adb_t shell wm density 160 >/dev/null 2>&1
wm_now=$(adb_t shell wm size 2>/dev/null)
width_is 360x800 "$wm_now" || harness_fail "the 360 leg is not 360: the override did not take (wm size says: $(printf '%s' "$wm_now" | tr '\n' ' ' | tr -d '\r'))"
sleep 2
open_panel 3
STEP_BASE=$(log_count "step " 2>/dev/null) || STEP_BASE=0
case "$STEP_BASE" in ''|*[!0-9]*) STEP_BASE=0 ;; esac
DEC_BASE=$(decision_count) || DEC_BASE=""
read_midtask 360 || true
if await_task_end_named 360 "$STEP_BASE"; then assert_panel_after_task 360 || true; fi
adb_t shell wm size reset >/dev/null 2>&1
adb_t shell wm density reset >/dev/null 2>&1

echo "== a task that loses its screen ends with a sentence, not silence"
STATE_LABEL="stall"
# This leg used to start the service from adb, and 48437032142's own log says why that can never work:
#   "Error: Requires permission not exported from uid 10174"
# ControlTaskService is not exported, and it should not be: an exported control service is a hole in the
# product so that a test can drive it. So the leg does what a person does - starts the task from the
# panel - and then takes away the screen the task needs. What it measures is the watchdog: with its
# source gone, the app must end the task with a sentence of its own rather than go silent.
END_BASE=$(log_count "task ended" 2>/dev/null) || END_BASE=0
case "$END_BASE" in ''|*[!0-9]*) END_BASE=0 ;; esac
STEP_BASE=$(log_count "step " 2>/dev/null) || STEP_BASE=0
case "$STEP_BASE" in ''|*[!0-9]*) STEP_BASE=0 ;; esac
# The stall leg needs a task that is still running when Home lands, and a task that is already satisfied is
# over in about a second. Run 48457803021 measured the other way twice: the emulator's Wi-Fi was already on
# from the leg before, "turn the Wi-Fi on" finished before Home arrived, and the half this gate exists for
# came back NOT MEASURED both times. So the task is given the work it exists to do - the Wi-Fi is turned off
# first and read back - and the leg says plainly when it could not do that.
STALL_WHY="the stall leg never saw a task end, so nothing about a taken screen was judged"
adb_t shell svc wifi disable >/dev/null 2>&1
WIFI_OFF=no
for i in $(seq 1 10); do
  if [ "$(adb_t shell settings get global wifi_on 2>/dev/null | tr -d '\r')" = "0" ]; then WIFI_OFF=yes; break; fi
  sleep 1
done
if [ "$WIFI_OFF" = yes ]; then
  note "Wi-Fi is off before the stall leg starts, so the task has its work to do (read back: wifi_on=$(adb_t shell settings get global wifi_on 2>/dev/null | tr -d '\r'))"
else
  note "Wi-Fi did not read off within ten seconds, so the task may be satisfied before it starts and the stall half may come back NOT MEASURED"
  STALL_WHY="the Wi-Fi could not be turned off first, so the task had nothing to do and finished before Home landed"
fi
# The screen is taken away by a watcher started BEFORE the tap, not after it: 1.10.3 finishes this task in
# 4.1 s, and every read between the tap and Home spends part of that. Run 48497192226 sent Home after the
# task had already ended and read the app's own panel, which is the return and not a takeover. The watcher
# fires on the app's first look at its source screen - the app's own "kept source <pkg>" line - and sends
# Home in the same breath, so the screen is gone while the task is still reading it.
#
# Whether Home actually landed BEFORE the task ended is read from the device log, not from a clock this
# script keeps. The old rule compared a poll counter taken after a UI dump against a fixed "Home lands at
# 1s", and on 1.10.52 it reported "the task ended within 1s of Start" for a task whose own log ran 4.07s
# and whose app decided, at its end, that the window in front was the launcher rather than the screen it
# had been working on. A poll count is not an event, so the leg now arms a fresh marker before the tap,
# records when the takeover was asked for and when it was seen, and requires the device's own line order:
# Start, then takeover, then the ending. Anything short of that full order is exit 3 - not a pass, and
# not a verdict against the build.
STALL_STEPS_BASE=$(adb_t logcat -d 2>/dev/null | grep -c "step 2/4" || true)
case "$STALL_STEPS_BASE" in
  ''|*[!0-9]*)
    # An unreadable baseline used to become 0, and 0 makes every stale "step 2/4" line still in the log
    # look like a new one: the watcher would send Home before the tap and the leg would measure the wrong
    # moment. A count nobody can read is not a zero, and the watcher cannot be started without it.
    echo "COULD-NOT-RUN: the log's step 2/4 count is '$STALL_STEPS_BASE', so a new step cannot be told from an old one and Home would fire at the wrong moment"
    exit 3 ;;
esac
TASK_SCREEN_FILE="$OUT/task-screen.txt"; : > "$TASK_SCREEN_FILE"
STALL_MARK="stall-$$-$(date +%s)"
STALL_MODE=home
STALL_DEC_BASE=$(decision_count) || STALL_DEC_BASE=""
if ! adb_t shell "log -t LucidGate '$STALL_MARK armed'"; then
  echo "COULD-NOT-RUN: could not arm a fresh device-log marker for the stall leg ($STALL_MARK)"; exit 3
fi
(
  for _w in $(seq 1 150); do
    now=$(adb_t logcat -d 2>/dev/null | grep -c "step 2/4" || true)
    # defaulted-input-ok: this is the loop's poll, and 0 means "no new step line yet" - the loop waits
    # again, and the comparison it feeds cannot pass on a count it never read
    case "${now:-}" in ''|*[!0-9]*) now=0 ;; esac
    if [ "$now" -gt "$STALL_STEPS_BASE" ]; then
      src=$(adb_t logcat -d 2>/dev/null | grep -o "LUCID-Control: kept source [a-zA-Z0-9._]*" | tail -1 | awk '{print $NF}')
      if [ -n "${src:-}" ]; then
        printf '%s' "$src" > "$TASK_SCREEN_FILE"
        # -W waits for completion instead of merely queuing Home. The event buffer can name
        # the actual resume earlier, where the task ends while this wait returns.
        adb_t shell "log -t LucidGate '$STALL_MARK home begin'; am start -W -a android.intent.action.MAIN -c android.intent.category.HOME" > "$OUT/home-launch.txt" 2>&1
        if grep -q '^Status: ok' "$OUT/home-launch.txt"; then
          adb_t shell "log -t LucidGate '$STALL_MARK home confirmed'" || true
        fi
        exit 0
      fi
    fi
    sleep 0.2
  done
) &
STALL_WATCH=$!
if tap_start stall; then
  wait "$STALL_WATCH" 2>/dev/null || true
  # What the task put in front is the screen this leg takes away, and it is read before Home rather than
  # named by the gate. The app names the window it reads ("kept source com.android.settings"), and the
  # watcher wrote that down at the moment the screen was taken; a uiautomator dump during a task often
  # comes back empty because the dump suppresses the accessibility service it is asking about, so a dump
  # is only the fallback, and the row says which of the two answered.
  TASK_SCREEN=$(cat "$TASK_SCREEN_FILE" 2>/dev/null)
  TASK_SCREEN_HOW="the app's own log (kept source), read when the screen was taken"
  case "${TASK_SCREEN:-}" in
    ''|"$PKG")
      TASK_SCREEN=""
      for i in $(seq 1 6); do
        if dump_ui "$OUT/ui-task-screen.xml"; then
          TASK_SCREEN=$(dump_package "$OUT/ui-task-screen.xml")
          if [ -n "$TASK_SCREEN" ] && [ "$TASK_SCREEN" != "$PKG" ]; then TASK_SCREEN_HOW="a uiautomator dump"; break; fi
        fi
        TASK_SCREEN=""
        sleep 1
      done ;;
  esac
  # Which package is Home is asked of the system, not parsed out of an `am start` echo: run 48492928952
  # printed no cmp= line and the leg reported that it "asked for an unknown package".
  HOME_WANT=$(adb_t shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null | tr -d '\r' | tail -1 | sed -n 's#^\([^/]*\)/.*#\1#p')
  sleep 2
  if dump_ui "$OUT/ui-after-home.xml"; then HOME_PKG=$(dump_package "$OUT/ui-after-home.xml"); else HOME_PKG=""; fi
  # NO `|| true` HERE. It read as a discarded check, and a check whose failure looks discarded is one
  # somebody deletes while tidying up. need() already records a harness fault and this gate exits 3 on any
  # harness fault, so the run cannot pass on an absent HOME_WANT either way; what the `|| true` bought was a
  # line that looked like it did nothing. This script has no `set -e`, so nothing aborts here - the leg
  # simply says what it cannot do next.
  if ! need HOME_WANT "${HOME_WANT:-}" "which package was meant to take the screen away"; then
    note "the stall leg cannot say which package took the screen away, so whether the screen was left alone is NOT MEASURED this run (a harness fault, which ends this gate as NOT REACHED)"
  fi
  SCREEN_TAKEN_BY="Home (${HOME_WANT:-NOT GIVEN})"
  # The app brings its own screen back when it notices the person is elsewhere: run 48495056300's log has
  # "no switch yet; other windows were [com.android.systemui,]; bringing Settings back and looking again",
  # and the window in front after Home was com.android.settings again. Home is therefore not a way to hold
  # the screen away from this build, so when the app has recovered its screen the package it reads is
  # stopped instead - the case a person causes by closing Settings - and the row says which one it used.
  if [ -n "${TASK_SCREEN:-}" ] && [ "${HOME_PKG:-}" = "${TASK_SCREEN:-}" ]; then
    note "the app brought its own screen back after Home (the window in front is ${HOME_PKG} again), so the screen is taken away by stopping that package instead"
    STALL_MODE=force
    # The stop's own return is the only takeover witness a force-stop leaves: the package it
    # stops has no resume to record. Written after the command returns, so it cannot be read
    # as having happened before the command was even sent.
    adb_t shell "log -t LucidGate '$STALL_MARK force begin'; am force-stop '$TASK_SCREEN'" >/dev/null 2>&1 \
      && adb_t shell "log -t LucidGate '$STALL_MARK force confirmed'" || true
    sleep 2
    if dump_ui "$OUT/ui-after-home.xml"; then HOME_PKG=$(dump_package "$OUT/ui-after-home.xml"); else HOME_PKG=""; fi
    SCREEN_TAKEN_BY="force-stop $TASK_SCREEN"
  fi
  if home_reached "$HOME_PKG" "$HOME_WANT" && screen_was_taken "$HOME_PKG" "$TASK_SCREEN"; then
    STALL_PREMISE=yes
    note "the screen changed (${SCREEN_TAKEN_BY:-NOT GIVEN}): the window in front is now ${HOME_PKG}, and the task's screen was ${TASK_SCREEN:-NOT READ} (read from ${TASK_SCREEN_HOW:-NOT READ})"
  else
    STALL_PREMISE=no
    # defaulted-input-ok: HOME_PKG and TASK_SCREEN appear only inside STALL_WHY, which is printed as the
    # reason the half was not measured - neither is compared to anything
    STALL_WHY="the screen could not be taken away - ${SCREEN_TAKEN_BY:-the leg asked for an unknown package} left the window in front as ${HOME_PKG:-NOT READ}, with the task's own screen ${TASK_SCREEN:-NOT READ} (read from ${TASK_SCREEN_HOW:-NOT READ}), so nothing was stalled and the panel returning is not a takeover"
    note "the screen-left-alone half is NOT MEASURED for this leg: ${STALL_WHY}"
  fi
  if await_task_end_named stall "$STEP_BASE"; then
    sleep 1
    keep_leg_log stall
    timeline="$OUT/stall-device-order.txt"
    if adb_t logcat -b main -b events -d -v epoch > "$timeline" 2>/dev/null; then
      if order=$(stall_order "$STALL_MARK" "$STALL_MODE" "${HOME_WANT:-}" < "$timeline"); then
        note "device log order (line numbers): $order"
        if [ "$STALL_PREMISE" = yes ]; then
          app_return_line stall "$STALL_DEC_BASE"
          assert_screen_left_alone stall || true
        fi
      else
        STALL_WHY="device log did not prove takeover before task end ($order)"
        note "$STALL_WHY"
      fi
    else
      STALL_WHY="the main and events device log could not be read"
      note "$STALL_WHY"
    fi
  fi
fi

echo
# A defect outranks a gate that could not look: "the panel did not come back" is a real red even though it
# also means nothing was counted, and reporting it as NOT REACHED would file a product defect as an instrument.
if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS check(s) do not hold ($AFTER panel(s) read after a task; $OBSERVED mid-task observation(s) recorded and not gated, each saying why in its own line above)"; exit 1; fi
if [ "$HARNESS" -gt 0 ]; then echo "NOT REACHED: the gate could not look - $HARNESS harness fault(s), so the panel after the task was not measured. This is the instrument, not the panel."; exit 3; fi
if [ "$AFTER" -eq 0 ]; then echo "NOT REACHED: the panel was never read after a task, so nothing about it was asserted"; exit 3; fi
# The other half has its own sentence and its own code, because a run that measured the panel after the task
# and never saw a stalled task has measured half of what this gate is for, and calling that a pass is how a
# green starts meaning less than its name.
if [ "$LONE" -eq 0 ]; then
  echo "NOT MEASURED: the panel after the task was measured and holds ($AFTER read(s), nothing failed), but the stall leg never observed a stalled task - $STALL_WHY - so 'a task whose screen was taken away leaves the screen alone' was not measured this run. Exit 3."
  exit 3
fi
echo "PASS: after the task the panel was in front, it was the app's own window, it carried the task it just ran, and that task reported success - at 412 and 360 ($AFTER reads; $OBSERVED mid-task observation(s) recorded, not gated, each saying why in its own line above); and a task whose screen was taken away ended with its own sentence and left the screen alone ($LONE)"
exit 0
