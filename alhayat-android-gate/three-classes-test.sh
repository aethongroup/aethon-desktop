#!/usr/bin/env bash
# The gate has three classes, not two, and the third may not be claimed by the row that wants it. This test
# lifts the real note()/na() text out of device.sh and proves both directions: a row asking to be out of
# scope when the run declared that scope becomes N/A and is counted, and the same row when the run declared
# nothing becomes COULD-NOT-RUN - so an undeclared excuse can never quietly leave the count.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
TMP=$(mktemp)
sed -n '/^unmeasured() {/,/^}$/p' "$HERE/device.sh" > "$TMP"
grep -q '^na()' "$TMP" || { echo "FAIL: the na() function is not in device.sh"; exit 1; }
FAILS=0; UNMEASURED=0; NA=0; PASSED=0
. "$TMP"

check() { [ "$1" = "$2" ] || { echo "FAIL: expected $2, got $1 ($3)"; exit 1; }; }

SCOPE=single-device
na single-device "a second physical device was not part of this run" > "$TMP.out" 2>&1
OUT=$(cat "$TMP.out")
check "$NA" 1 "declared scope should count one N/A"
check "$UNMEASURED" 0 "declared scope must not count as could-not-run"
case "$OUT" in N/A\ \(single-device\)*) ;; *) echo "FAIL: the N/A line does not name the scope it was excused for: $OUT"; exit 1 ;; esac

NA=0; UNMEASURED=0; SCOPE=""
na single-device "a second physical device was not part of this run" > "$TMP.out" 2>&1
OUT=$(cat "$TMP.out")
check "$NA" 0 "an undeclared excuse must not be N/A"
check "$UNMEASURED" 1 "an undeclared excuse counts as could not run"
case "$OUT" in COULD-NOT-RUN*) ;; *) echo "FAIL: an undeclared excuse did not print COULD-NOT-RUN: $OUT"; exit 1 ;; esac

note "PASS: a probe line"
check "$PASSED" 1 "a PASS line is counted as passed"

echo "PASS: three classes, the third only on a declared scope, all four numbers counted"
rm -f "$TMP" "$TMP.out"
