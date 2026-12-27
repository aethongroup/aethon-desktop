#!/usr/bin/env bash
# The count must be DERIVED from the rows, so each fixture changes a row and the sentence must change with it.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
C="$HERE/../rows-count.sh"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; ok(){ printf 'ok   %s\n' "$1"; }; no(){ printf 'FAIL %s\n' "$1"; bad=1; }
mk(){ local f="$T/$1"; shift; printf '%s\n' "$@" > "$f"; echo "$f"; }
a=$(mk a verdict=PASS passed=25 failed=0 could_not_run=0 could_not_measure=0 not_applicable=5 declared=3 quarantined=0)
out=$(bash "$C" "$a"); [ "$out" = "33 rows: 25 judged, 8 this device cannot judge" ] && ok "25 judged and 8 the device cannot judge, from the rows" || no "unexpected sentence: $out"
b=$(mk b verdict=PASS passed=26 failed=0 could_not_run=0 could_not_measure=0 not_applicable=4 declared=3 quarantined=0)
out=$(bash "$C" "$b"); [ "$out" = "33 rows: 26 judged, 7 this device cannot judge" ] && ok "moving one row from not-applicable to passed moves the sentence" || no "the count did not follow the rows: $out"
c=$(mk c verdict=FAILED passed=25 failed=1 could_not_run=0 could_not_measure=0 not_applicable=5 declared=3 quarantined=0)
out=$(bash "$C" "$c"); [ "$out" = "34 rows: 26 judged, 8 this device cannot judge" ] && ok "a failed row is judged, not hidden" || no "a failed row was not counted as judged: $out"
d=$(mk d verdict=COULD-NOT-MEASURE passed=25 failed=0 could_not_run=2 could_not_measure=1 not_applicable=5 declared=3 quarantined=0)
out=$(bash "$C" "$d"); case "$out" in *"2 this run could not run"*"1 this run did not measure"*) ok "a run's own gaps are named separately from the device's" ;; *) no "the run's gaps were not separated: $out" ;; esac
e=$(mk e verdict=PASS passed=xx failed=0 could_not_run=0 could_not_measure=0 not_applicable=5 declared=3 quarantined=0)
bash "$C" "$e" >/dev/null 2>&1; [ $? -eq 3 ] && ok "a count that is not a number is could-not-run, not a zero" || no "an unreadable count did not refuse"
if [ "$bad" -eq 0 ]; then echo "rows-count: the sentence is derived from the rows and moves when they move"; else echo "rows-count: FAIL"; fi
exit "$bad"
