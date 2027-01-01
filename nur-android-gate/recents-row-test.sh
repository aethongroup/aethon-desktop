#!/usr/bin/env bash
# Planted cases for the recents row: closed, not closed, and nobody could name the task.
#
# The defect this exists for: the row answered "unmeasured" whenever the swipe could not be proved, so it
# could never say the app failed to close, and on run 53169526067 it said unmeasured about a device that
# plainly held the task. A row that cannot go red is a formality - the parent's words - so the middle case
# below is the one that matters: a task the device still names after the swipes must fail the row.
#
#   bash nur-android-gate/recents-row-test.sh      exit 0 all cases behave, 1 one did not
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FAILS=0; CASES=0
case_() { CASES=$((CASES+1)); }
ok()  { echo "PASS: $1"; }
bad() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }

# the three reporters device.sh uses, so the function under test runs unchanged
note() { NOTE="$1"; }
fail() { FAILED=1; NOTE="$1"; }
unmeasured() { UNMEASURED=1; NOTE="$1"; }

# pull the function out of device.sh rather than copying it: a copy would drift
eval "$(sed -n '/^recents_verdict() {/,/^}/p' "$HERE/device.sh")"

NOTE=""; RC=0; FAILED=0; UNMEASURED=0
run() { NOTE=""; FAILED=0; UNMEASURED=0; recents_verdict "$@"; RC=$?; }

case_
run "t9" "0" "2" "dumpsys activity activities (topResumedActivity)"
[ "$RC" = 0 ] && [ "$FAILED" = 0 ] && ok "a task both dumps have stopped naming passes" || bad "a closed app was not passed ($NOTE)"
echo "      -> $NOTE"

case_
run "t9" "3" "4" "dumpsys activity activities (topResumedActivity)"
[ "$RC" = 1 ] && [ "$FAILED" = 1 ] && ok "a task the device still names after four swipes FAILS the row" || bad "an app that was never closed passed ($NOTE)"
echo "      -> $NOTE"

case_
run "" "" "0" ""
[ "$RC" = 3 ] && [ "$UNMEASURED" = 1 ] && ok "no reader could name the task, so the row says unmeasured and not passed" || bad "a nameless run was not called unmeasured ($NOTE)"
echo "      -> $NOTE"

case_
run "t9" "1" "1" "dumpsys activity recents"
[ "$RC" = 1 ] && ok "one surviving line is enough to fail: the task is still there" || bad "one surviving line passed ($NOTE)"
echo "      -> $NOTE"

case_
run "t9" "unread" "4" "dumpsys activity activities (resumed record)"
[ "$RC" = 3 ] && [ "$UNMEASURED" = 1 ] && ok "dumps that could not be read are unmeasured, never a closed app" || bad "an unreadable dump passed as a closed app ($NOTE)"
echo "      -> $NOTE"

# ---- the identity and the count, on the shapes this image actually printed -------------------
# The lines below are copied from run 53170980446's own log: three fields inside ActivityRecord{...},
# and the overview having replaced the resumed record with the launcher.
TMP=$(mktemp -d)
printf '  Recent #0: ActivityRecord{8a4a1c8 u0 com.aethon.nur/.MainActivity t9}\n' > "$TMP/rec-ok.txt"
printf '  topResumedActivity=ActivityRecord{13cef10 u0 com.aethon.nur/.MainActivity} t9}\n' > "$TMP/act-ok.txt"
printf '  topResumedActivity=ActivityRecord{9b1c2d3 u0 com.android.launcher3/.Launcher} t3}\n' > "$TMP/act-launcher.txt"
printf 'ACTIVITY MANAGER RECENT TASKS (dumpsys activity recents)\n' > "$TMP/rec-silent.txt"
printf '  taskId=9 com.aethon.nur/.MainActivity\n' > "$TMP/after-present.txt"
: > "$TMP/empty.txt"
RID="$HERE/recents-id.sh"

case_
OUT=$(bash "$RID" id "$TMP/rec-ok.txt" "$TMP/act-ok.txt" 2>/dev/null || true)
[ "$(printf '%s' "$OUT" | cut -f1)" = "t9" ] && ok "the recents dump names the task" || bad "the recents reader found no task in a dump that names one ($OUT)"

case_
OUT=$(bash "$RID" id "$TMP/rec-silent.txt" "$TMP/act-ok.txt" 2>/dev/null || true)
[ "$(printf '%s' "$OUT" | cut -f1)" = "t9" ] && [ "$(printf '%s' "$OUT" | cut -f2)" = "dumpsys activity activities (resumed record)" ] \
  && ok "with the recents dump silent the resumed record names it, and the row says which reader answered" \
  || bad "the second reader did not answer over a silent recents dump ($OUT)"

case_
bash "$RID" id "$TMP/rec-silent.txt" "$TMP/act-launcher.txt" >/dev/null 2>&1 && bad "the readers named a task while the launcher was in front" || ok "with the overview up and the recents dump silent, no reader invents a task"

case_
[ "$(bash "$RID" hits t9 "$TMP/after-present.txt" 2>/dev/null)" != "0" ] && ok "the count sees a task that is still there" || bad "the count found nothing in a dump that names the task"

case_
[ "$(bash "$RID" hits t9 "$TMP/act-launcher.txt" 2>/dev/null)" = "0" ] && ok "the count reads a dump with no task as 0" || bad "the count did not read a clean dump as 0"

case_
# the shape run 53172367474 actually wrote
printf '  * Recent #0: Task{3b4b04d #11 type=standard A=10174:com.aethon.nur}\n' > "$TMP/rec-task.txt"
OUT=$(bash "$RID" id "$TMP/rec-task.txt" "$TMP/act-launcher.txt" 2>/dev/null || true)
[ "$(printf '%s' "$OUT" | cut -f1)" = "t11" ] && [ "$(printf '%s' "$OUT" | cut -f2)" = "dumpsys activity recents" ] \
  && ok "the recents dump's Task{#11 ...} shape names task t11" || bad "the Task{...} shape was not read ($OUT)"

case_
printf '    taskId=11 rootTaskId=11\n' > "$TMP/taskid11.txt"
[ "$(bash "$RID" hits t11 "$TMP/taskid11.txt" 2>/dev/null)" = "1" ] && ok "a taskId= line counts as the task still being there" || bad "a taskId= line was not counted"

case_
[ "$(bash "$RID" hits t9 "$TMP/empty.txt" 2>/dev/null)" = "unread" ] && ok "an empty dump is unread, not 0" || bad "an empty dump was counted as a closed app"

case_
printf '  ActivityRecord{aaaaaaa u0 com.aethon.nur/.MainActivity t90}\n' > "$TMP/t90.txt"
[ "$(bash "$RID" hits t9 "$TMP/t90.txt" 2>/dev/null)" = "0" ] && ok "t90 is not counted as t9" || bad "the count matched a longer task id"
rm -rf "$TMP"

# ---- where the card is, from the overview's own dump ----------------------------------------
CARD_PY="$HERE/recents-card.py"
if [ -f "$CARD_PY" ]; then
  OV=$(mktemp)
  printf '<?xml version="1.0"?><hierarchy rotation="0"><node class="android.widget.FrameLayout" bounds="[0,0][1080,1920]"><node text="Clear all" class="android.widget.Button" bounds="[60,900][250,1000]" /><node class="android.view.View" bounds="[470,270][1080,1590]" /></node></hierarchy>' > "$OV"
  case_
  OUT=$(python3 "$CARD_PY" "$OV" 1080 1920 2>/dev/null || true)
  [ "$(printf '%s' "$OUT" | cut -d' ' -f1)" = "775" ] && ok "the card's own box is what the swipe is aimed at" || bad "the card box was not read ($OUT)"

  case_
  printf '<?xml version="1.0"?><hierarchy rotation="0"><node class="android.widget.FrameLayout" bounds="[0,0][1080,1920]" /></hierarchy>' > "$OV"
  python3 "$CARD_PY" "$OV" 1080 1920 >/dev/null 2>&1 && bad "a dump with no card produced a card" || ok "a dump with no card produces nothing to swipe at"
  rm -f "$OV"
fi

echo
if [ "$FAILS" != 0 ]; then echo "FAIL: $FAILS case(s) did not behave as they say they do"; exit 1; fi
echo "PASS: $CASES planted case(s)"
