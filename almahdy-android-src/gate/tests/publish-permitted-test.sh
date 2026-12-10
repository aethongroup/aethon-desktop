#!/usr/bin/env bash
# publish-permitted.sh, proved both ways. A rule that only ever says yes is not a rule.
set -u
cd "$(git rev-parse --show-toplevel 2>/dev/null || echo ../../..)" || exit 1
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
P=tools/release/publish-permitted.sh
fails=0

mk() { printf '%s\n' "$@" > "$T/v.txt"; }
run() { bash "$P" "$T/v.txt" >/dev/null 2>&1; echo $?; }
want() { # want <expected exit> <label>
  if [ "$1" = "$2" ]; then echo "PASS: $3"; else echo "FAIL: $3 (wanted exit $1, got $2)"; fails=$((fails+1)); fi
}

mk verdict=COULD-NOT-RUN passed=17 failed=0 could_not_run=3 could_not_measure=0 not_applicable=0 strip_rate=2317 \
   'unmeasured_row=COULD-NOT-RUN [strip cadence: read] the opening'
want 0 "$(run)" "zero red rows with three unmeasured rows: a release is permitted, and the rows are named"

mk verdict=PASS passed=20 failed=0 could_not_run=0 could_not_measure=0 not_applicable=0
want 0 "$(run)" "a clean pass permits a release"

mk verdict=FAILED passed=16 failed=1 could_not_run=3 could_not_measure=0 not_applicable=0
want 1 "$(run)" "one red row refuses the release"

mk verdict=COULD-NOT-RUN passed=17 failed=2 could_not_run=3 could_not_measure=0 not_applicable=0
want 1 "$(run)" "a could-not-run verdict does not launder the red rows inside it"

mk verdict=COULD-NOT-RUN passed=17 failed= could_not_run=3 could_not_measure=0 not_applicable=0
want 1 "$(run)" "an unreadable failed count refuses: not a number is not a zero"

mk verdict=QUARANTINED passed=17 failed=0 could_not_run=0 could_not_measure=0 not_applicable=0
want 1 "$(run)" "a quarantined verdict is not on the list of verdicts that ship"

mk verdict= passed=0 failed=0
want 1 "$(run)" "an empty verdict refuses"

if bash "$P" "$T/nonexistent.txt" >/dev/null 2>&1; then
  echo "FAIL: a missing verdict file was permitted"; fails=$((fails+1))
else
  echo "PASS: a missing verdict file refuses"
fi

# The permitted case must actually name the unmeasured rows: a permission that hides them is the
# fault this whole change exists to stop.
mk verdict=COULD-NOT-RUN passed=17 failed=0 could_not_run=1 could_not_measure=0 not_applicable=0 \
   'unmeasured_row=COULD-NOT-RUN [strip cadence: read] the opening'
if bash "$P" "$T/v.txt" 2>&1 | grep -q 'strip cadence: read'; then
  echo "PASS: the permission prints the rows the note must name"
else
  echo "FAIL: the permission did not name the unmeasured row"; fails=$((fails+1))
fi

# A run whose only gap is a declared device-only row: permitted, and the row is named under the
# declared heading rather than the run's, because a reader has to be able to tell whose gap it is.
mk verdict=PASS passed=21 failed=0 could_not_run=0 could_not_measure=0 not_applicable=2 declared=3 strip_rate=1357 \
   'declared_row=[strip cadence: read] the opening: requires a real device'
out=$(bash "$P" "$T/v.txt" 2>&1); rc=$?
want 0 "$rc" "a declared device-only gap does not stop a release"
if printf '%s' "$out" | sed -n '/declared gaps/,$p' | grep -q 'requires a real device'; then
  echo "PASS: the declared gap is printed under its own heading"
else
  echo "FAIL: the declared gap was not printed under its own heading"; fails=$((fails+1))
fi
if printf '%s' "$out" | sed -n "/this run's gaps/,\$p" | grep -q 'requires a real device'; then
  echo "FAIL: a declared gap was printed as this run's gap"; fails=$((fails+1))
else
  echo "PASS: a declared gap is not printed as this run's gap"
fi

[ "$fails" -eq 0 ] || { echo "FAIL: $fails assertion(s)"; exit 1; }
echo "PASS: publish-permitted.sh permits only zero-red verdicts, refuses everything else, and names what it permits"
