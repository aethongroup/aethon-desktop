#!/usr/bin/env bash
# The cases for not-measured-streak.sh: a declared miss is allowed, counted, and stops being allowed.
#
# The failure this proves against is the quiet green: a comparison that says "could not measure" on every run
# and is never the reason a run goes red. So every case asserts the exit code AND the sentence, and the two
# that matter most are the third consecutive miss (exit 1) and a corrupt counter (exit 3, never a pass).
#
# usage: bash tools/release/not-measured-streak.test.sh
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
S="$T/streak.json"
FAILS=0
case_pass() { echo "PASS: $*"; }
case_fail() { echo "FAIL: $*"; FAILS=$((FAILS + 1)); }

run() { bash "$HERE/not-measured-streak.sh" "$@" > "$T/out" 2>&1; echo $?; }

rc=$(run --state "$S" --key mirror --limit 2 miss --why "every row was refused with 429")
[ "$rc" = 4 ] && case_pass "the first declared miss is 4, not a red" || case_fail "the first miss exited $rc, wanted 4: $(cat "$T/out")"
grep -q 'NOT MEASURED (declared): mirror was not compared: every row was refused with 429. This is run 1 of an allowed 2 in a row.' "$T/out" \
  && case_pass "the declared line names what was not compared and where the count stands" || case_fail "the declared line is not the one the run page needs: $(cat "$T/out")"

rc=$(run --state "$S" --key mirror --limit 2 miss --why "every row was refused with 429")
[ "$rc" = 4 ] && grep -q 'run 2 of an allowed 2' "$T/out" && case_pass "the second consecutive miss is still declared" || case_fail "the second miss exited $rc: $(cat "$T/out")"

rc=$(run --state "$S" --key mirror --limit 2 miss --why "every row was refused with 429")
[ "$rc" = 1 ] && grep -q 'has not been compared for 3 consecutive runs, which is itself the defect' "$T/out" \
  && case_pass "the third consecutive miss is the defect and the run goes red" || case_fail "the third miss exited $rc: $(cat "$T/out")"

rc=$(run --state "$S" --key mirror --limit 2 hit)
[ "$rc" = 0 ] && grep -q 'streak reset from 3' "$T/out" && case_pass "a comparison that ran resets the streak and says what it reset" || case_fail "a hit exited $rc: $(cat "$T/out")"

rc=$(run --state "$S" --key mirror --limit 2 miss --why "quota again")
[ "$rc" = 4 ] && grep -q 'run 1 of an allowed 2' "$T/out" && case_pass "after a reset the count starts again" || case_fail "the post-reset miss exited $rc: $(cat "$T/out")"

rc=$(run --state "$S" --key other --limit 1 miss --why "a different comparison")
[ "$rc" = 4 ] && case_pass "a second comparison keeps its own count" || case_fail "a second key exited $rc: $(cat "$T/out")"
rc=$(run --state "$S" --key other --limit 1 miss --why "a different comparison")
[ "$rc" = 1 ] && case_pass "and exceeds its own limit independently" || case_fail "the second key's second miss exited $rc: $(cat "$T/out")"

printf 'not json at all\n' > "$T/bad.json"
rc=$(run --state "$T/bad.json" --key mirror --limit 2 miss --why "x")
[ "$rc" = 3 ] && case_pass "a counter that cannot be read is 3, never a pass" || case_fail "a corrupt counter exited $rc: $(cat "$T/out")"

rc=$(run --state "$S" --key mirror miss --why "x")
[ "$rc" = 3 ] && case_pass "a miss with no limit is refused, because it would be allowed forever" || case_fail "a miss with no limit exited $rc: $(cat "$T/out")"

rc=$(run --state "$S" --key mirror --limit 2 miss)
[ "$rc" = 3 ] && case_pass "a miss that does not say what was not compared is refused" || case_fail "a miss with no reason exited $rc: $(cat "$T/out")"

if [ "$FAILS" = 0 ]; then echo "not-measured-streak test: 11 cases, none of them needing the network"; exit 0; fi
echo "not-measured-streak test: $FAILS case(s) wrong"
exit 1
