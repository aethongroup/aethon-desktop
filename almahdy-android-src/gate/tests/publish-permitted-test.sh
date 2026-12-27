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

# Main's rule, 2026-12-27: unmeasured rows do not block, and the shape that carries them is a PASS with the
# rows named. A COULD-NOT-RUN verdict now refuses, because that is the gate never having looked.
mk verdict=PASS passed=17 failed=0 could_not_run=0 could_not_measure=3 not_applicable=0 strip_rate=2317 \
   'unmeasured_row=COULD-NOT-MEASURE [strip cadence: read] the opening'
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
want 1 "$(run)" "a quarantined verdict that names no ANR state refuses: nobody could tell a timing row from the app failing to respond"

# The quarantine rule as settled on 10 Dec: a timing row settled by one clean re-run may ship with the
# note; an ANR needs two consecutive clean re-runs, and anything short of that stays in the way.
mk verdict=QUARANTINED passed=17 failed=0 could_not_run=0 could_not_measure=0 not_applicable=0 anr=none \
   'quarantined_row=[strip cadence: read] the opening: the box sampled too coarsely, re-run clean on a comparable box'
want 0 "$(run)" "a quarantined timing row with no ANR ships, and the note names it"

mk verdict=QUARANTINED passed=17 failed=0 could_not_run=0 could_not_measure=0 not_applicable=0 anr=quarantined-2-clean-reruns \
   'quarantined_row=[event buffer:read] the app responsiveness: an ANR at 08:49:07.653, re-run twice, clean both times'
want 0 "$(run)" "an ANR quarantined on two consecutive clean re-runs ships, with the row named"

mk verdict=QUARANTINED passed=17 failed=0 could_not_run=0 could_not_measure=0 not_applicable=0 anr=quarantined-one-clean-rerun
want 1 "$(run)" "an ANR quarantined on a single clean re-run refuses: one sample is not evidence for that class"

mk verdict=QUARANTINED passed=17 failed=0 could_not_run=0 could_not_measure=0 not_applicable=0 anr=unmeasured
want 1 "$(run)" "an ANR nobody settled refuses: it does not become a pass by exhaustion"

mk verdict=PASS passed=21 failed=0 could_not_run=0 could_not_measure=0 not_applicable=0 anr=red
want 1 "$(run)" "an ANR that came back on its own re-run refuses even with no red rows counted"

mk verdict=PASS passed=17 failed=0 could_not_run=0 could_not_measure=0 not_applicable=0 anr=none
want 0 "$(run)" "an old verdict file without an anr line still ships when it is not quarantined: the ANR bar is on the quarantined path"

mk verdict= passed=0 failed=0
want 1 "$(run)" "an empty verdict refuses"

if bash "$P" "$T/nonexistent.txt" >/dev/null 2>&1; then
  echo "FAIL: a missing verdict file was permitted"; fails=$((fails+1))
else
  echo "PASS: a missing verdict file refuses"
fi

# The permitted case must actually name the unmeasured rows: a permission that hides them is the
# fault this whole change exists to stop.
mk verdict=PASS passed=17 failed=0 could_not_run=0 could_not_measure=1 not_applicable=0 \
   'unmeasured_row=COULD-NOT-MEASURE [strip cadence: read] the opening'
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

# The permission for a two-rerun ANR has to say so out loud: a permission that hides what it permitted
# is the fault this file exists to stop.
mk verdict=QUARANTINED passed=17 failed=0 could_not_run=0 could_not_measure=0 not_applicable=0 anr=quarantined-2-clean-reruns
if bash "$P" "$T/v.txt" 2>&1 | grep -q 're-run twice on comparable boxes'; then
  echo "PASS: the permission says the ANR was re-run twice"
else
  echo "FAIL: the permission did not say the ANR was re-run twice"; fails=$((fails+1))
fi

[ "$fails" -eq 0 ] || { echo "FAIL: $fails assertion(s)"; exit 1; }
echo "PASS: publish-permitted.sh permits only zero-red verdicts, refuses everything else, and names what it permits"
