#!/usr/bin/env bash
# The self-test: plant each state and check the verdict flips. A check that cannot go red is not a
# check, and this is the cheap way to know before an emulator is spent on it.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=prompt-check.sh
. "$HERE/prompt-check.sh"
FAILS=0
expect() { # label, expected prefix, actual line
  case "$3" in
    "$2"*) echo "  ok: $1 -> $3" ;;
    *) echo "  WRONG: $1 -> $3 (expected it to start with $2)"; FAILS=$((FAILS+1)) ;;
  esac
}
FRONT_APP='  topResumedActivity=ActivityRecord{a1 u0 com.datum.alhayat/.MainActivity}'
FRONT_DLG='  topResumedActivity=ActivityRecord{a2 u0 com.google.android.permissioncontroller/com.android.permissioncontroller.permission.ui.GrantPermissionsActivity}'
WIN_CLEAN='Window{1 u0 com.datum.alhayat/com.datum.alhayat.MainActivity}: mAttrs=fillxfill'
WIN_DLG='Window{2 u0 com.google.android.permissioncontroller/GrantPermissionsActivity}:'

echo "=== planting: no dialog while a room is created (this is the state the fix produces)"
expect "creation, clean" "PASS" "$(verdict_creation "$FRONT_APP" "$WIN_CLEAN")"
echo "=== planting: the dialog back at creation (the regression that must go red)"
expect "creation, dialog in front" "FAIL" "$(verdict_creation "$FRONT_DLG" "$WIN_CLEAN")"
expect "creation, dialog only in the window list" "FAIL" "$(verdict_creation "$FRONT_APP" "$WIN_DLG")"
echo "=== planting: the dialog at the join (where it belongs)"
expect "join, dialog" "PASS" "$(verdict_join "$FRONT_DLG" "$WIN_CLEAN")"
echo "=== planting: no dialog at the join (the other regression)"
expect "join, clean" "FAIL" "$(verdict_join "$FRONT_APP" "$WIN_CLEAN")"
echo "=== planting: nothing readable"
expect "unreadable" "COULD-NOT-RUN" "$(verdict_creation '' '')"

if [ "$FAILS" -eq 0 ]; then echo "PASS: both directions of the notification check go red when the state is planted the wrong way"; exit 0; fi
echo "FAIL: $FAILS planted case(s) did not produce the verdict they should"; exit 1
