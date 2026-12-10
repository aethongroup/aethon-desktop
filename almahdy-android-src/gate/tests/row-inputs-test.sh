#!/usr/bin/env bash
# Every row names the evidence it read, and a row without it is refused.
#
# The bracket in front of each row's sentence is the only place a reader can see, per row, which of
# the things that row depends on were actually read and which were refused. A row that quietly has
# none would look exactly like a row that read everything, which is the failure this test exists to
# make impossible to ship.
#
# It checks both directions, because a rule that can only ever refuse is worth nothing:
#   1. a row called with an inputs bracket prints it and is registered;
#   2. a row called without one prints no row, registers a red, and says so;
#   3. inp() refuses a state that is neither read nor refused;
#   4. every row call in run.sh passes a bracket - a static count, so a new row added without one
#      fails here rather than on the emulator.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
SRC=almahdy-android-src/gate/run.sh
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# Pull the two function definitions out of run.sh and run them against the real register file.
awk '/^inp\(\) \{/{f=1} f{print} f&&/^\}$/{exit}' "$SRC" > "$TMP/defs.sh"
awk '/^row\(\) \{/{f=1} f{print} f&&/^\}$/{exit}' "$SRC" >> "$TMP/defs.sh"
[ -s "$TMP/defs.sh" ] || { echo "FAIL: inp()/row() were not found in $SRC"; exit 1; }

run_case() {  # run_case <label> <shell body>
  ( ROWS="$TMP/rows.txt"; : > "$ROWS"; . "$TMP/defs.sh"; eval "$2" ) 2>"$TMP/err.txt"
}

fail=0
# 1. with a bracket: printed, and the bracket is in the register
run_case with 'row PASS "$(inp "launch log:read" "strip frames:refused")" the row sentence' >"$TMP/out1.txt"
grep -q '^PASS: \[launch log: read, strip frames: refused\] the row sentence$' "$TMP/out1.txt" \
  || { echo "FAIL: a row with an inputs bracket did not print it"; cat "$TMP/out1.txt"; fail=1; }
grep -q '^PASS|\[launch log: read, strip frames: refused\] the row sentence$' "$TMP/rows.txt" \
  || { echo "FAIL: the register did not carry the bracket"; cat "$TMP/rows.txt"; fail=1; }

# 2. without one: no row printed, a red registered, a message on stderr
run_case without 'row PASS the row sentence' >"$TMP/out2.txt" || true
grep -q '^PASS:' "$TMP/out2.txt" && { echo "FAIL: a row with no inputs bracket was still printed as a row"; fail=1; }
grep -q '^FAIL|the gate called row() without an inputs bracket' "$TMP/rows.txt" \
  || { echo "FAIL: a row with no inputs bracket was not registered as a red"; cat "$TMP/rows.txt"; fail=1; }
grep -q 'without an inputs bracket' "$TMP/err.txt" || { echo "FAIL: nothing said the row had no inputs"; fail=1; }

# 3. a state that is neither read nor refused is marked, not passed through as if it were one
run_case bogus 'row PASS "$(inp "launch log:maybe")" x' >"$TMP/out3.txt"
grep -q 'launch log: ?maybe? (a row must say read or refused)' "$TMP/out3.txt" \
  || { echo "FAIL: inp() passed a state that is neither read nor refused"; cat "$TMP/out3.txt"; fail=1; }

# 3b. the pairs may be written with commas between them, as a reader would: bash hands the first one
# over as "a:read," and run 48486379076 printed that as "?read,? (a row must say read or refused)"
run_case commas 'row PASS "$(inp "launch log:read", "shell marker:refused")" x' >"$TMP/out3b.txt"
grep -q '\[launch log: read, shell marker: refused\]' "$TMP/out3b.txt" \
  || { echo "FAIL: a comma between the pairs was read as part of the state"; cat "$TMP/out3b.txt"; fail=1; }

# 4. every call site in run.sh passes a bracket
TOTAL=$(grep -cE '(^|[[:space:]])row (PASS|FAIL|COULD-NOT-MEASURE|COULD-NOT-RUN|NOT-APPLICABLE|DECLARED|QUARANTINED) ' "$SRC" || true)
WITH=$(grep -cE '(^|[[:space:]])row (PASS|FAIL|COULD-NOT-MEASURE|COULD-NOT-RUN|NOT-APPLICABLE|DECLARED|QUARANTINED) "\$\(inp ' "$SRC" || true)
[ -n "$TOTAL" ] && [ "$TOTAL" -gt 0 ] || { echo "FAIL: no row calls were found in $SRC at all, so this test measured nothing"; exit 1; }
[ "$TOTAL" = "$WITH" ] \
  || { echo "FAIL: $TOTAL row calls in $SRC and only $WITH of them name their inputs"; grep -nE '(^|[[:space:]])row (PASS|FAIL|COULD-NOT-MEASURE|COULD-NOT-RUN|NOT-APPLICABLE|DECLARED|QUARANTINED) ' "$SRC" | grep -v 'inp ' | head -5; fail=1; }
echo "row calls: $TOTAL, of them naming their inputs: $WITH"

[ "$fail" = "0" ] && echo "PASS: every row names the evidence it read, and a row without one is refused"
exit "$fail"
