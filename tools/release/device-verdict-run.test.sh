#!/usr/bin/env bash
# device-verdict-run.test.sh - the recorder writes a row for every outcome, and the flag that changes the
# caller's exit code does not change the two callers that do not ask for it.
#
# WHY. Run 52587165304 (2026-12-29) ran the stash gate, printed eight PASS rows, and recorded none of them:
# the workflow called stash-android-gate/run.sh directly and nothing wrote a row, so the decide step read a
# missing file and answered COULD-NOT-RUN - a complete measurement read as no measurement. The fix is to call
# this helper, which is the one file for every lane. These cases are the proof that the helper writes a row on
# the happy path, on the failing path and on the unable path, and that "nothing recorded" still reads as
# COULD-NOT-RUN rather than as a pass.
#
# THE FLAG IS THE RISK. --exit-with-gate must not move majlis or alhayat, whose steps depend on the helper
# exiting 0; and with the flag the action's own 79 (SYSTEM KILL) must still reach it.
#
# usage: bash tools/release/device-verdict-run.test.sh
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
HELPER="$HERE/device-verdict-run.sh"
VERDICT="$ROOT/tools/ci/verdict.sh"
T=$(mktemp -d)
ok=0; bad=0
say(){ if [ "$1" = ok ]; then ok=$((ok+1)); echo "PASS: $2"; else bad=$((bad+1)); echo "FAIL: $2"; fi; }

gate(){ # gate <exit code> <last line>
  printf '#!/bin/sh\necho "row one passed"\necho "%s"\nexit %s\n' "$2" "$1" > "$T/gate.sh"
  chmod +x "$T/gate.sh"
}

run(){ # run <outdir> [extra args...] -> echoes the helper's exit code
  out="$1"; shift
  bash "$HELPER" "$T/gate.sh" "$T/$out" "$@" > "$T/$out.log" 2>&1
  echo $?
}

# 1. a gate that passes records rc=0, and decide says PASS
gate 0 "all rows passed"
rc=$(run pass)
[ "$rc" = "0" ] && say ok "a passing gate exits 0" || say bad "a passing gate exits 0 (got $rc)"
grep -q "rc=0" "$T/pass/verdict.txt" 2>/dev/null && say ok "a passing gate RECORDS a row - the case run 52587165304 was missing" \
  || say bad "a passing gate records a row (no rc=0 in $T/pass/verdict.txt)"
out=$(bash "$VERDICT" decide "$T/pass/verdict.txt" 2>&1); rc=$?
case "$out" in *"PASS: every row measured and held"*) [ "$rc" = "0" ] && say ok "decide passes on that row" || say bad "decide passes on that row (exit $rc)";; *) say bad "decide passes on that row (said: $out)";; esac

# 2. a gate that refuses records rc=1, and decide FAILS naming the row
gate 1 "the download row refused: no file was written"
rc=$(run refuse)
[ "$rc" = "0" ] && say ok "without the flag a refusing gate still exits 0, so the existing callers do not move" \
  || say bad "without the flag a refusing gate still exits 0 (got $rc)"
grep -q "rc=1" "$T/refuse/verdict.txt" 2>/dev/null && say ok "a refusing gate records rc=1" || say bad "a refusing gate records rc=1"
out=$(bash "$VERDICT" decide "$T/refuse/verdict.txt" 2>&1); rc=$?
case "$out" in *"no file was written"*) [ "$rc" = "1" ] && say ok "decide fails on it and carries the gate's own sentence" || say bad "decide fails on it (exit $rc)";; *) say bad "decide fails on it (said: $out)";; esac

# 3. a gate that cannot measure records rc=3, and decide warns without failing
gate 3 "the device did not answer within 90s, so nothing was measured"
rc=$(run unable)
grep -q "rc=3" "$T/unable/verdict.txt" 2>/dev/null && say ok "a gate that cannot measure records rc=3" || say bad "a gate that cannot measure records rc=3"
out=$(bash "$VERDICT" decide "$T/unable/verdict.txt" 2>&1); rc=$?
case "$out" in *"could not measure"*) [ "$rc" = "0" ] && say ok "decide warns and does not fail on it" || say bad "decide warns and does not fail on it (exit $rc)";; *) say bad "decide warns on it (said: $out)";; esac

# 4. NOTHING RECORDED IS STILL COULD-NOT-RUN - the case that proves the fix did not turn no-record into a pass
out=$(bash "$VERDICT" decide "$T/never-written.txt" 2>&1); rc=$?
case "$out" in *"no row recorded a verdict"*) say ok "nothing recorded still reads as COULD-NOT-RUN" ;; *) say bad "nothing recorded still reads as COULD-NOT-RUN (said: $out)";; esac

# 5. the flag hands the gate's code back to the caller
gate 3 "the device did not answer within 90s"
rc=$(run flagged --exit-with-gate)
[ "$rc" = "3" ] && say ok "--exit-with-gate hands back the gate's own 3" || say bad "--exit-with-gate hands back the gate's own 3 (got $rc)"
grep -q "rc=3" "$T/flagged/verdict.txt" 2>/dev/null && say ok "and it still records the row" || say bad "and it still records the row"

# 6. SYSTEM KILL: the action's 79 must still reach it, and the row must say what happened
gate 79 "the system killed the app"
rc=$(run killed --exit-with-gate)
[ "$rc" = "79" ] && say ok "--exit-with-gate hands back 79, so the SYSTEM KILL branch still fires" || say bad "--exit-with-gate hands back 79 (got $rc)"
grep -q "the system killed the gate (exit 79)" "$T/killed/verdict.txt" 2>/dev/null && say ok "and its row says the gate was killed rather than leaving a bare 3" \
  || say bad "and its row says the gate was killed"

# 7. THE SEAM WITH THE ANNOTATION. The action tees this script's output and annotates the LAST non-empty line as
# "the gate's own sentence". A recorder that prints a confirmation becomes that line, so the annotation carries a
# paraphrase instead of the row - tonight's fix undone by adopting it. The last line this script prints must be
# the gate's own.
gate 3 "the device did not answer within 90s"
bash "$HELPER" "$T/gate.sh" "$T/seam" --exit-with-gate > "$T/seam.log" 2>&1
last=$(grep -v '^[[:space:]]*$' "$T/seam.log" | tail -1)
[ "$last" = "the device did not answer within 90s" ] && say ok "the last line it prints is the GATE's own, so the annotation still carries the gate's sentence" \
  || say bad "the last line it prints is the gate's own (got: $last)"

echo "$bad failure(s)"
rm -rf "$T"
[ "$bad" = "0" ] && exit 0 || exit 1
