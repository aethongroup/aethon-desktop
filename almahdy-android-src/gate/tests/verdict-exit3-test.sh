#!/usr/bin/env bash
# A could-not-measure exit must book a could-not-measure row, not a failure.
#
# Why (2026-12-27, main's instruction after run 52100244564): the strip's instrument would not settle on any
# of its three attempts, the strip row was booked DECLARED, nothing named a failure - and the verdict read
# verdict=FAILED passed=16 failed=1 could_not_measure=0. The counts are read from the row register, so the
# defect was one line: the summary reconciled a non-zero exit by writing a FAIL row, and exit 3 is this
# machine's blindness rather than the product's failure. A could-not-measure wearing a failure's clothes is
# the same defect as a null field reading as zero.
#
# This runs the summary function itself, taken out of run.sh, over a register in the shape that produced the
# bad verdict: one DECLARED row (the strip's refusal) and nothing red. It asserts three things about what
# the function then writes and counts.
#
# THE RULE MOVED ON 2026-12-27, ON MAIN'S INSTRUCTION, and this file moved with it in the same commit that moved
# the ladder: a could-not-measure no longer blocks the release, it is carried by name into the release body. So
# the same register now reads verdict=PASS with the unmeasured row still named - the defect this file was born
# to catch is a gap reading as a FAILURE, and that is still what the assertions below refuse. What it also
# refuses, now that PASS is reachable with an unmeasured row, is a blind run publishing: a register where
# nothing passed keeps COULD-NOT-MEASURE.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
SRC=almahdy-android-src/gate/run.sh
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
n=0; fail=0
ok() { n=$((n+1)); if eval "$2"; then echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi; }

# The summary function, out of the real file, so this test measures run.sh and not a copy of its words.
awk '/^verdict\(\) \{/{f=1} f{print} f&&/^\}$/{exit}' "$SRC" > "$TMP/verdict.sh"
ok 'the verdict summary was found in run.sh' '[ -s "$TMP/verdict.sh" ] && grep -q "could_not_measure=" "$TMP/verdict.sh"'

# run_summary <file-to-append-to> <rc>: calls the summary over a register and leaves ev/verdict.txt behind.
run_summary() {
  local reg="$1" rc="$2"
  rm -rf "$TMP/work"; mkdir -p "$TMP/work/ev"
  cp "$reg" "$TMP/work/rows.txt"
  ( cd "$TMP/work" || exit 2
    ROWS="$TMP/work/rows.txt" VERDICT_PRINTED=0 QUARANTINE=0 STRIP_RATE=279 ANR_STATE=unread \
    ALMAHDY_VERSION=1.0.50 ALMAHDY_VERSION_CODE=10050 SITE_HOST=almahdy-store-gate.pages.dev \
    STORE_KIND=gate GITHUB_SHA=deadbeef \
    bash -c ". '$TMP/verdict.sh'; verdict auto $rc" > "$TMP/work/out.txt" 2>&1 )
}

# The shape that produced the bad verdict: the strip's refusal booked as a declared gap, nothing red.
cat > "$TMP/declared-only.txt" <<'ROWS'
PASS|the page loaded
PASS|the app drew its mark
DECLARED|[strip frames: refused] the strip came back could-not-measure (frames.py exit 3) on all 3 attempt(s) of 3
ROWS

run_summary "$TMP/declared-only.txt" 3
V="$TMP/work/ev/verdict.txt"
ok 'exit 3 with nothing red books a COULD-NOT-MEASURE row' 'grep -q "^COULD-NOT-MEASURE|" "$TMP/work/rows.txt"'
ok 'and books no FAIL row' '! grep -q "^FAIL|" "$TMP/work/rows.txt"'
ok 'so the verdict file counts could_not_measure=1' 'grep -qx "could_not_measure=1" "$V"'
ok 'and counts failed=0' 'grep -qx "failed=0" "$V"'
ok 'and the verdict is PASS, because a could-not-measure does not block' 'grep -qx "verdict=PASS" "$V"'
ok 'the declared row is still named, not folded into the count' 'grep -q "^declared_row=\[strip frames: refused\]" "$V"'

# THE OTHER SIDE OF THE SAME LINE, and the reason this file still earns its place: main's rule is that an
# unmeasured row does not block, not that a run which measured nothing publishes. A register where nothing
# passed at all and the machine could not see keeps COULD-NOT-MEASURE, so the new arm cannot be read as a
# way to turn a blind run into a pass.
cat > "$TMP/nothing-passed.txt" <<'ROWS'
DECLARED|[strip frames: refused] the strip came back could-not-measure (frames.py exit 3) on all 3 attempt(s) of 3
ROWS
run_summary "$TMP/nothing-passed.txt" 3
ok 'a run where nothing passed keeps COULD-NOT-MEASURE' 'grep -qx "verdict=COULD-NOT-MEASURE" "$TMP/work/ev/verdict.txt"'

# The other half: a real failure must still be a failure, and an exit that named a failed row must not have a
# second row invented on top of it.
cat > "$TMP/red.txt" <<'ROWS'
PASS|the page loaded
FAIL|the app painted nothing
ROWS
run_summary "$TMP/red.txt" 1
ok 'a run with a named failed row keeps failed=1 and could_not_measure=0' \
   'grep -qx "failed=1" "$TMP/work/ev/verdict.txt" && grep -qx "could_not_measure=0" "$TMP/work/ev/verdict.txt"'
ok 'and is FAILED' 'grep -qx "verdict=FAILED" "$TMP/work/ev/verdict.txt"'

# A non-zero exit that is not 3 still has to be red: a suite that died for another reason is not a gap in an
# instrument, and this is what keeps the fix from becoming a way to launder a broken run.
run_summary "$TMP/declared-only.txt" 2
ok 'an exit that is not 3 and named no row is still a FAIL' 'grep -q "^FAIL|" "$TMP/work/rows.txt"'
ok 'and is FAILED' 'grep -qx "verdict=FAILED" "$TMP/work/ev/verdict.txt"'

echo "verdict-exit3: $((n-fail))/$n passed"
[ "$fail" = 0 ] || exit 1
