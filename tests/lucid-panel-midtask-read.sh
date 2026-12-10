#!/usr/bin/env bash
# The panel gate's two reads, driven with fake screens and a fake log. Run from the repo root:
#   bash tests/lucid-panel-midtask-read.sh
#
# The fault this is built around is from run 48333306370: the mid-task read at 412 came back as
# com.android.settings - the Wi-Fi screen the task itself had pushed in front - and the "no setup block"
# check passed on it, because a Settings screen has no setup block either. A green from a screen nobody
# identified. So the mid-task read is now an observation that never gates, and the assertion moved to the
# panel after the task, where the state can actually be true.
# The gate declares its inputs once and uses them by name. This harness sources its functions without that
# block, so it declares the two they need - if the gate stops using one by name, these rows are the alarm.
TASK_WAIT="${TASK_WAIT:-90}"
PANEL_SETTLE="${PANEL_SETTLE:-1}"
set -u
PG=lucid-android-src/gate/panel-midtask-gate.sh
[ -f "$PG" ] || { echo "FAIL: $PG not found (run from the repo root)"; exit 1; }

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
OUT="$TMP/out"
mkdir -p "$OUT"

extract() { # function-name file: from its definition to the line its braces close, so a one-line
  # function comes out as one line and a multi-line one is not cut at the first line that starts with a brace.
  awk -v n="$1" '
    $0 ~ "^"n"\\(\\) \\{" {p=1}
    p {print; d += gsub(/\{/,"{"); d -= gsub(/\}/,"}"); if (d <= 0) exit}
  ' "$2"; }
# judge_panel_after is where the after-task verdict is actually made. It was missing from this list, so the
# assertion called an undefined function, got an empty reason and reported a red with no message - a test
# that had stopped measuring the thing it names.
for f in read_midtask assert_panel_after_task assert_screen_left_alone await_task_end panel_text dump_package log_count wait_for_panel tap_start panel_carries_task bring_panel_back judge_panel_after; do
  extract "$f" "$PG" > "$TMP/$f.sh"
  [ -s "$TMP/$f.sh" ] || { echo "FAIL: could not extract $f from the gate"; exit 1; }
done

# --- the app, faked ------------------------------------------------------------------------------------
PKG=com.aethon.lucid
STEP=0
ENDED=0
END_ON_DUMP=0
END_BASE=0
DUMP_N=0
QUEUE=()
LOGCAT=""
FOCUS="  mCurrentFocus=Window{1 u0 com.aethon.lucid/com.aethon.lucid.control.ControlPanelActivity}"
FAILS=0
OBSERVED=0
AFTER=0
ROWFAIL=0
# A row that prints FAIL has to reach the exit code. Every row resets FAILS and then returns on a mismatch,
# so a run could print FAIL lines and still end PASS - the same "a check that cannot fail" defect this file
# exists to catch, one level up.
FAILROW() { echo "$*"; ROWFAIL=$((ROWFAIL+1)); }
fail() { FAILS=$((FAILS+1)); FAIL_MSG="$*"; }
harness_fail() { HARNESS=$((HARNESS+1)); HARNESS_MSG="$*"; }
note() { :; }
sleep() { :; }
shot() { :; }
open_panel() { :; }
log_count() { case "$1" in "step 1/4") echo "$STEP" ;; "task ended") echo "$ENDED" ;; *) echo 0 ;; esac; }
tap_start() { STEP=$((STEP+1)); return 0; }
adb_t() {
  case "$*" in
    *"logcat"*) printf '%s\n' "$LOGCAT" ;;
    *"dumpsys window"*) printf '%s\n' "$FOCUS" ;;
    *) : ;;
  esac
}
dump_ui() {
  local src
  DUMP_N=$((DUMP_N+1))
  if [ "$END_ON_DUMP" -gt 0 ] && [ "$DUMP_N" -ge "$END_ON_DUMP" ]; then ENDED=$((ENDED+1)); END_ON_DUMP=0; fi
  if [ "${#QUEUE[@]}" -eq 0 ]; then return 1; fi
  if [ "$DUMP_N" -le "${#QUEUE[@]}" ]; then src="${QUEUE[$((DUMP_N-1))]}"; else src="${QUEUE[$((${#QUEUE[@]}-1))]}"; fi
  cp "$src" "$1"
}
extract log_count "$PG" | sed 's/^log_count()/gate_log_count()/' > "$TMP/gate_log_count.sh"
[ -s "$TMP/gate_log_count.sh" ] || { echo "FAIL: could not extract log_count from the gate"; exit 1; }
. "$TMP/gate_log_count.sh"
. "$TMP/panel_text.sh"
. "$TMP/dump_package.sh"
. "$TMP/wait_for_panel.sh"
. "$TMP/read_midtask.sh"
. "$TMP/panel_carries_task.sh"
. "$TMP/bring_panel_back.sh"
. "$TMP/judge_panel_after.sh"
. "$TMP/assert_panel_after_task.sh"
. "$TMP/assert_screen_left_alone.sh"
. "$TMP/await_task_end.sh"
# The real tap_start, under its own name, so the rows about whose window Start is looked for in run the gate's
# function, while the rows above keep the stub that just counts a task as started.
sed 's/^tap_start()/gate_tap_start()/' "$TMP/tap_start.sh" > "$TMP/gate_tap_start.sh"
[ -s "$TMP/gate_tap_start.sh" ] || { echo "FAIL: could not extract tap_start from the gate"; exit 1; }
. "$TMP/gate_tap_start.sh"

# --- screens -------------------------------------------------------------------------------------------
panel() { # name with_setup with_steps -> path
  local file="$TMP/panel-$1.xml"
  {
    echo "<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>"
    echo "<hierarchy rotation=\"0\">"
    echo "  <node package=\"com.aethon.lucid\" text=\"Phone control is on.\" bounds=\"[16,168][344,209]\" />"
    if [ "$2" = 1 ]; then
      echo "  <node package=\"com.aethon.lucid\" text=\"Turn it on - two screens\" bounds=\"[28,282][332,303]\" />"
      echo "  <node package=\"com.aethon.lucid\" text=\"1. Settings > Apps > LUCID > the three dots > Allow restricted settings\" bounds=\"[28,303][332,433]\" />"
    fi
    if [ "$3" = 1 ]; then
      echo "  <node package=\"com.aethon.lucid\" text=\"The task: turn the Wi-Fi on\" bounds=\"[16,625][344,672]\" />"
      echo "  <node package=\"com.aethon.lucid\" text=\"1.  Open Settings\" bounds=\"[16,678][344,717]\" />"
      echo "  <node package=\"com.aethon.lucid\" text=\"Running: step 1 of 4\" bounds=\"[16,730][344,760]\" />"
      echo "  <node package=\"com.aethon.lucid\" text=\"Stop\" bounds=\"[16,770][344,800]\" />"
    fi
    echo "</hierarchy>"
  } > "$file"
  echo "$file"
}
settings() {
  local file="$TMP/settings.xml"
  {
    echo "<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>"
    echo "<hierarchy rotation=\"0\">"
    echo "  <node package=\"com.android.settings\" text=\"Wi-Fi\" bounds=\"[0,0][1080,120]\" />"
    echo "  <node package=\"com.android.settings\" text=\"Add network\" bounds=\"[0,300][1080,360]\" />"
    echo "</hierarchy>"
  } > "$file"
  echo "$file"
}
panel_with_start() {
  local file="$TMP/panel-start.xml"
  {
    echo "<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>"
    echo "<hierarchy rotation=\"0\">"
    echo "  <node package=\"com.aethon.lucid\" text=\"Phone control is on.\" bounds=\"[16,168][344,209]\" />"
    echo "  <node package=\"com.aethon.lucid\" text=\"Start the task\" clickable=\"true\" bounds=\"[16,2400][344,2500]\" />"
    echo "</hierarchy>"
  } > "$file"
  echo "$file"
}
P_START=$(panel_with_start)
P_OK=$(panel ok 0 1)
P_SETUP=$(panel setup 1 1)
P_NO_STEPS=$(panel nosteps 0 0)
S=$(settings)
DONE_LINE="12-09 15:20:52.298  9322  9686 I LUCID-Control: task ended done: Wi-Fi is on."

obs() { # label want_rc want_observed queue...
  local label="$1" want_rc="$2" want_obs="$3"
  shift 3
  FAILS=0; FAIL_MSG=""; STEP=0; ENDED=0; END_ON_DUMP=0; DUMP_N=0; OBSERVED=0; AFTER=0; QUEUE=("$@")
  read_midtask 412 >"$TMP/out.txt" 2>&1
  local rc=$?
  [ "$rc" -ne "$want_rc" ] && { FAILROW "FAIL $label -> exit $rc, expected $want_rc"; return; }
  [ "$OBSERVED" -ne "$want_obs" ] && { FAILROW "FAIL $label -> OBSERVED=$OBSERVED, expected $want_obs"; return; }
  [ "$FAILS" -ne 0 ] && { FAILROW "FAIL $label -> the observation gated something: $FAIL_MSG"; return; }
  echo "ok   $label -> exit $rc, OBSERVED=$OBSERVED, nothing gated"
}

echo "-- the mid-task read records, it never gates"
obs "the panel mid-task"                        0 1 "$P_OK"
# The two rows that used to be reds, and should never have been: a mid-task panel is whatever won the race.
obs "the setup block on a running panel"        0 1 "$P_SETUP"
obs "no step list on a running panel"           0 1 "$P_NO_STEPS"
obs "the panel never came in front"             3 0 "$S" "$S" "$S"
obs "Settings then the panel"                   0 1 "$S" "$P_OK"

FAILS=0; FAIL_MSG=""; STEP=0; ENDED=0; END_ON_DUMP=1; DUMP_N=0; OBSERVED=0; AFTER=0; QUEUE=("$P_OK")
read_midtask 412 >"$TMP/out.txt" 2>&1; rc=$?
if [ "$rc" -eq 3 ] && [ "$OBSERVED" -eq 0 ]; then echo "ok   the task ended before the read -> exit 3, not counted"
else FAILROW "FAIL the task ended before the read -> exit $rc, OBSERVED=$OBSERVED"; FAILS=$((FAILS+1)); fi

echo
echo "-- the panel after the task: this is the assertion"
after() { # label want_fails want_after want_msg dump logcat
  local label="$1" want_fails="$2" want_after="$3" want_msg="$4" dump="$5" logcat="$6"
  FAILS=0; FAIL_MSG=""; AFTER=0; DUMP_N=0; QUEUE=("$dump"); LOGCAT="$logcat"
  assert_panel_after_task 412 >"$TMP/out.txt" 2>&1
  [ "$FAILS" -ne "$want_fails" ] && { FAILROW "FAIL $label -> $FAILS failure(s), expected $want_fails: $FAIL_MSG"; return; }
  [ "$AFTER" -ne "$want_after" ] && { FAILROW "FAIL $label -> AFTER=$AFTER, expected $want_after"; return; }
  if [ -n "$want_msg" ]; then
    case "$FAIL_MSG" in *"$want_msg"*) ;; *) FAILROW "FAIL $label -> message was '$FAIL_MSG', expected it to carry '$want_msg'"; return ;; esac
  fi
  echo "ok   $label -> $FAILS failure(s), AFTER=$AFTER"
}
after "panel in front, task done: passes"          0 1 ""                        "$P_OK"      "$DONE_LINE"
after "the task did not report success: red"       1 1 "did not report success"  "$P_OK"      "12-09 15:20:52 I LUCID-Control: task ended failed: Wi-Fi is still off after the press."
after "no ending line at all: red"                 1 1 "no ending line"          "$P_OK"      ""
after "the panel did not come back: red"           1 0 "did not come back"       "$S"         "$DONE_LINE"
after "the panel lost the task it ran: red"        1 1 "does not carry the task"  "$P_NO_STEPS" "$DONE_LINE"

# The wait, not a longer sleep. Run 48336633878 sampled the screen 2.55s after the ending line and found
# com.android.settings; the same build had the panel back at 2.70s. A sleep tuned to that number would pass
# here and go red on a slower phone, so the gate waits for the panel's own package and the rows below are
# what make that a wait: one that has to change its answer, and one that has to give up.
afterq() { # label want_fails want_after want_msg logcat dumps...
  local label="$1" want_fails="$2" want_after="$3" want_msg="$4" logcat="$5"
  shift 5
  FAILS=0; FAIL_MSG=""; AFTER=0; DUMP_N=0; QUEUE=("$@"); LOGCAT="$logcat"
  assert_panel_after_task 412 >"$TMP/out.txt" 2>&1
  [ "$FAILS" -ne "$want_fails" ] && { FAILROW "FAIL $label -> $FAILS failure(s), expected $want_fails: $FAIL_MSG"; return; }
  [ "$AFTER" -ne "$want_after" ] && { FAILROW "FAIL $label -> AFTER=$AFTER, expected $want_after"; return; }
  if [ -n "$want_msg" ]; then
    case "$FAIL_MSG" in *"$want_msg"*) ;; *) FAILROW "FAIL $label -> message was '$FAIL_MSG', expected it to carry '$want_msg'"; return ;; esac
  fi
  echo "ok   $label -> $FAILS failure(s), AFTER=$AFTER"
}
afterq "Settings once, then the panel: the wait pays off" 0 1 "" "$DONE_LINE" "$S" "$P_OK"
afterq "Settings on every read: red, and it names what it saw" 1 0 "com.android.settings" "$DONE_LINE" "$S"
afterq "Settings, then the panel, but the panel lost the task: red" 1 1 "does not carry the task" "$DONE_LINE" "$S" "$P_NO_STEPS"

echo
echo "-- whose window Start is looked for in"
# Run 48336633878's 360dp leg searched four dumps for Start and reported "the panel never showed 'Start the
# task'". The dumps were com.android.settings. A verdict about a screen nobody identified is not a verdict
# about the panel, so a dump of another app is a harness fault here, not a missing control.
taps() { # label want_rc want_fails want_harness want_msg dumps...
  local label="$1" want_rc="$2" want_fails="$3" want_harness="$4" want_msg="$5"
  shift 5
  FAILS=0; FAIL_MSG=""; HARNESS=0; HARNESS_MSG=""; DUMP_N=0; QUEUE=("$@")
  gate_tap_start 412 >"$TMP/out.txt" 2>&1
  local rc=$?
  [ "$rc" -ne "$want_rc" ] && { FAILROW "FAIL $label -> exit $rc, expected $want_rc"; return; }
  [ "$FAILS" -ne "$want_fails" ] && { FAILROW "FAIL $label -> $FAILS failure(s), expected $want_fails: $FAIL_MSG"; return; }
  [ "$HARNESS" -ne "$want_harness" ] && { FAILROW "FAIL $label -> HARNESS=$HARNESS, expected $want_harness: $HARNESS_MSG"; return; }
  if [ -n "$want_msg" ]; then
    case "$FAIL_MSG$HARNESS_MSG" in *"$want_msg"*) ;; *) FAILROW "FAIL $label -> message was '$FAIL_MSG$HARNESS_MSG', expected it to carry '$want_msg'"; return ;; esac
  fi
  echo "ok   $label -> exit $rc, $FAILS failure(s), HARNESS=$HARNESS"
}
taps "the panel offers Start: taps it"                    0 0 0 ""                    "$P_START"
taps "Settings in front: harness fault, not a missing Start" 1 0 1 "not the panel"       "$S"
taps "Settings, then the panel: the wait pays off"         0 0 0 ""                    "$S" "$P_START"
taps "the panel, then Settings mid-scroll: harness fault"  1 0 1 "not a read of the panel" "$P_OK" "$S"

echo
echo "-- a task the panel did not start leaves the screen alone"
# The other half of the same behaviour: the panel comes back for a task it started, and must not appear for
# one it did not. Without these rows, making the return unconditional would look like a pass.
lone() { # label want_rc want_fails want_harness want_msg dumps...
  local label="$1" want_rc="$2" want_fails="$3" want_harness="$4" want_msg="$5"
  shift 5
  FAILS=0; FAIL_MSG=""; HARNESS=0; HARNESS_MSG=""; DUMP_N=0; LONE=0; QUEUE=("$@")
  assert_screen_left_alone service >"$TMP/out.txt" 2>&1
  local rc=$?
  [ "$rc" -ne "$want_rc" ] && { FAILROW "FAIL $label -> exit $rc, expected $want_rc"; return; }
  [ "$FAILS" -ne "$want_fails" ] && { FAILROW "FAIL $label -> $FAILS failure(s), expected $want_fails: $FAIL_MSG"; return; }
  [ "$HARNESS" -ne "$want_harness" ] && { FAILROW "FAIL $label -> HARNESS=$HARNESS, expected $want_harness: $HARNESS_MSG"; return; }
  if [ -n "$want_msg" ]; then
    case "$FAIL_MSG$HARNESS_MSG" in *"$want_msg"*) ;; *) FAILROW "FAIL $label -> message was '$FAIL_MSG$HARNESS_MSG', expected it to carry '$want_msg'"; return ;; esac
  fi
  echo "ok   $label -> exit $rc, $FAILS failure(s), LONE=$LONE"
}
lone "the task pushed Settings and nothing else: the screen is left alone" 0 0 0 "" "$S"
lone "the panel took the screen: red"                        1 1 0 "did not start" "$P_OK"
lone "the screen could not be read: harness fault"             1 0 1 "not measured" "$TMP/nonexistent.xml"

echo
echo "-- the wait for the task's own ending line"
FAILS=0; ENDED=0; END_BASE=0; TASK_WAIT=3
await_task_end 412 >/dev/null 2>&1; rc=$?
[ "$rc" -eq 1 ] && echo "ok   no ending line appears -> the wait gives up rather than assuming" || { FAILROW "FAIL the wait returned $rc without an ending line"; FAILS=$((FAILS+1)); }
ENDED=1
await_task_end 412 >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && echo "ok   an ending line appears -> the wait returns" || { FAILROW "FAIL the wait returned $rc with an ending line"; FAILS=$((FAILS+1)); }

echo
echo "-- a count that could not be read is not zero"
# The defect this replaced: log_count defaulted to 0 on a failed read, and a defaulted count feeding a
# comparison turns any earlier task in the same run into "this one ended". So the read has to fail loudly.
LOG_STUB_MODE=fail
adb_t() {
  case "$*" in
    *"logcat"*) [ "$LOG_STUB_MODE" = fail ] && return 1; printf '%s\n' "$LOG_STUB_BODY" ;;
    *) : ;;
  esac
}
# shellcheck disable=SC2317
LOG_STUB_BODY=""
n=$(gate_log_count "task ended" 2>/dev/null); rc=$?
[ "$rc" -ne 0 ] && echo "ok   a failed logcat read exits non-zero instead of answering 0" || { FAILROW "FAIL a failed logcat read answered '$n' with exit 0"; FAILS=$((FAILS+1)); }
LOG_STUB_MODE=ok
LOG_STUB_BODY="12-09 15:20:52 I LUCID-Control: task ended done: Wi-Fi is on.
12-09 15:22:01 I LUCID-Control: task ended done: Wi-Fi is on.
12-09 15:22:02 I LUCID-Control: step 1/4: Opening Settings"
n=$(gate_log_count "task ended"); rc=$?
[ "$rc" -eq 0 ] && [ "$n" = "2" ] && echo "ok   a readable log is counted exactly (2 ending lines)" || { FAILROW "FAIL counted '$n' (exit $rc), expected 2"; FAILS=$((FAILS+1)); }
LOG_STUB_BODY="12-09 15:22:02 I LUCID-Control: step 1/4: Opening Settings"
n=$(gate_log_count "task ended"); rc=$?
[ "$rc" -eq 0 ] && [ "$n" = "0" ] && echo "ok   a readable log with no ending line answers a real 0" || { FAILROW "FAIL answered '$n' (exit $rc), expected a real 0"; FAILS=$((FAILS+1)); }

# And the read that uses it: a log that cannot be read must be a harness fault, never a judged read.
FAILS=0; FAIL_MSG=""; HARNESS=0; HARNESS_MSG=""; STEP=0; ENDED=0; END_ON_DUMP=0; DUMP_N=0; OBSERVED=0; AFTER=0; QUEUE=("$P_OK")
log_count() { return 1; }
read_midtask 412 >"$TMP/out.txt" 2>&1; rc=$?
if [ "$rc" -eq 1 ] && [ "$HARNESS" -eq 1 ] && [ "$OBSERVED" -eq 0 ] && [ "$FAILS" -eq 0 ]; then
  echo "ok   an unreadable log is a harness fault and nothing is judged on it"
else
  FAILROW "FAIL an unreadable log gave exit $rc, HARNESS=$HARNESS, OBSERVED=$OBSERVED, FAILS=$FAILS (${HARNESS_MSG:-no harness message})"; FAILS=$((FAILS+1))
fi

echo
if [ "$FAILS" -gt 0 ] || [ "$ROWFAIL" -gt 0 ]; then echo "FAIL: $((FAILS+ROWFAIL)) row(s) wrong"; exit 1; fi
echo "PASS: the mid-task read records and never gates, and the panel after the task is asserted on three named things"
