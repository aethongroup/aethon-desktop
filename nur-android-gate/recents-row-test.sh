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

echo
if [ "$FAILS" != 0 ]; then echo "FAIL: $FAILS case(s) did not behave as they say they do"; exit 1; fi
echo "PASS: $CASES planted case(s)"
