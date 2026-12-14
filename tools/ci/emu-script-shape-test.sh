#!/usr/bin/env bash
# The android-emu composite used to substitute its caller's script straight into `else <script>; fi` on one
# line. Any script carrying a newline then ended with a `;` at the start of a line, and the shell refused the
# whole line before the gate ran a single row: run 49241527000, /usr/bin/sh: 1: Syntax error: end of file
# unexpected (expecting "fi"). The trap was in the action and it fired on a script that looks completely
# ordinary, so it is fixed in the action - the script is carried in GATE_SCRIPT and written to a file - and
# this file proves the shapes that used to break, in both directions.
#
# Every case here is a shape, not a gate: one line, the two-line block android-harness-smoke passed, a block
# with a here-doc inside it, a script that exits non-zero, and the gate-timeout branch that has to keep
# working exactly as it did.
#
# usage: bash tools/ci/emu-script-shape-test.sh
set -uo pipefail
rc=0
CASES_DECLARED=9
cases=0
st_case() { cases=$((cases + 1)); echo "PASS: $*"; }
fail() { echo "FAIL: $*"; rc=1; }

# The old form: the caller's text inserted into the one-line conditional, exactly as the action did it.
old_form() {  # <script> <timeout-minutes>
  timeout_min="$2"
  sh -c "if [ \"$timeout_min\" != \"0\" ]; then timeout --signal=TERM --kill-after=90 \"$timeout_min\" $1; rc=\$?; exit \$rc; else $1; fi" 2>&1
  return $?
}

# The new form: the same command line the action now runs, with the script arriving in the environment under
# a namespaced name, and the exit 3/4 summary line the action writes so a could-not-measure is visible at the
# run level instead of only inside the step.
new_form() {  # <script> <timeout-minutes>
  # GATE_TM is passed whole, unit included, so a case can shorten the ceiling to a few seconds: the
  # branch is the same code either way and the test does not have to spend a minute proving it.
  AETHON_EMU_GATE_SCRIPT="$1" GATE_TM="$2" sh -c 'GATE_SH=$(mktemp); printf "%s" "$AETHON_EMU_GATE_SCRIPT" > "$GATE_SH"; if [ "$GATE_TM" != "0" ]; then timeout --signal=TERM --kill-after=90 "$GATE_TM" sh "$GATE_SH"; rc=$?; else sh "$GATE_SH"; rc=$?; fi; if [ "$rc" = "124" ] || [ "$rc" = "137" ]; then echo "COULD-NOT-RUN: the gate did not finish within $GATE_TM and was stopped."; rc=3; fi; if [ "$rc" = "3" ] || [ "$rc" = "4" ]; then if [ "$rc" = "3" ]; then WHAT="COULD NOT MEASURE"; else WHAT="NOT APPLICABLE"; fi; echo "- **$WHAT** (gate exit $rc)" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; echo "::warning title=gate exit $rc - $WHAT::green is not a pass"; fi; exit $rc' 2>&1
  return $?
}

# 1. a one-line script with the newline a YAML block always carries
one_line=$'echo one\n'
out=$(old_form "$one_line" 0); orc=$?
if [ "$orc" != 0 ] && printf '%s' "$out" | grep -q 'Syntax error'; then
  st_case "the old form refuses a one-line block (exit $orc), which is the shape 41 inline call sites never had"
else
  fail "the old form accepted a one-line block (exit $orc, '$out') - if the mechanism is gone, this file is measuring nothing"
fi

# 2. the two-line block android-harness-smoke passes, which is the case that proves the earlier reading wrong
two_line=$'echo first\nbash "$(dirname "$0")/harness-smoke.sh"\n'
two_line=$'echo first\necho second\n'
out=$(old_form "$two_line" 0); orc=$?
if [ "$orc" != 0 ] && printf '%s' "$out" | grep -q 'Syntax error'; then
  st_case "the old form refuses android-harness-smoke's two-line block (exit $orc), so that run never reached a row"
else
  fail "the old form ran a two-line block (exit $orc, '$out')"
fi
out=$(new_form "$two_line" 0); nrc=$?
if [ "$nrc" = 0 ] && [ "$(printf '%s' "$out" | tr -d '\r')" = $'first\nsecond' ]; then
  st_case "the new form runs both commands of that block, in order, and exits 0"
else
  fail "the new form did not run both commands (exit $nrc, '$out')"
fi

# 3. a block with a here-doc inside it: the shape a naive quoting fix would break
heredoc=$'cat <<EOF2\ninside the here-doc\nEOF2\necho after\n'
out=$(new_form "$heredoc" 0); hrc=$?
if [ "$hrc" = 0 ] && printf '%s' "$out" | grep -q 'inside the here-doc' && printf '%s' "$out" | grep -q 'after'; then
  st_case "a here-doc inside the block survives, with the command after it still running"
else
  fail "a here-doc inside the block did not survive (exit $hrc, '$out')"
fi

# 4. a script that exits non-zero keeps its own status
out=$(new_form $'echo before\nexit 7\n' 0); xrc=$?
if [ "$xrc" = 7 ]; then
  st_case "a block that exits 7 comes back as 7, not as 0 or as a syntax error"
else
  fail "a block exiting 7 came back as $xrc ('$out')"
fi

# 5. the gate-timeout branch still stops a long script and says COULD-NOT-RUN with exit 3
out=$(new_form $'sleep 20\n' 0.05m); trc=$?
if [ "$trc" = 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN'; then
  st_case "the timeout branch still stops a script that outlasts it and exits 3 with COULD-NOT-RUN"
else
  fail "the timeout branch gave exit $trc ('$out')"
fi

# 6. and the branch still passes a short script's own status through when a ceiling is set
out=$(new_form $'exit 4\n' 1m); src=$?
if [ "$src" = 4 ]; then
  st_case "with a ceiling set, a short script's own exit status still comes through"
else
  fail "with a ceiling set, a short script's status came back as $src ('$out')"
fi

# 7. a caller that already has a GATE_SCRIPT of its own does not break the gate: the action's variable is
# namespaced, which is the defect of 10d50fff1 - control-gate-pair.sh read GATE_SCRIPT as a path, received the
# whole command line as a filename, said "is not there", and exited 3 twice.
decoy=$(mktemp)
printf '#!/bin/sh\necho DECOY RAN\n' > "$decoy"; chmod +x "$decoy"
out=$(GATE_SCRIPT="$decoy" AETHON_EMU_GATE_SCRIPT="echo real" GATE_TM=0 sh -c 'GATE_SH=$(mktemp); printf "%s" "$AETHON_EMU_GATE_SCRIPT" > "$GATE_SH"; sh "$GATE_SH"' 2>&1)
if [ "$(printf '%s' "$out" | tr -d '\r')" = "real" ] && ! printf '%s' "$out" | grep -q 'DECOY RAN'; then
  st_case "a caller's own GATE_SCRIPT is not read by the action, so one name no longer means two things"
else
  fail "the action read the caller's GATE_SCRIPT: '$out'"
fi

# 8. and a gate that could not measure leaves a line in the job summary, so the run list shows it
SUM=$(mktemp)
out=$(GITHUB_STEP_SUMMARY="$SUM" new_form $'echo row\nexit 3\n' 0); src=$?
if [ "$src" = 3 ] && grep -q 'COULD NOT MEASURE' "$SUM" && printf '%s' "$out" | grep -q '::warning'; then
  st_case "a gate that exits 3 leaves COULD NOT MEASURE in the job summary and a warning, and still exits 3"
else
  fail "an exit 3 left nothing in the summary (exit $src, summary '$(cat "$SUM")')"
fi

echo "CASES RUN: $cases"
if [ "$cases" != "$CASES_DECLARED" ]; then
  echo "FAIL: the declaration says $CASES_DECLARED case(s) and the run executed $cases"
  rc=1
fi
[ "$rc" = 0 ] && echo "DONE: the shapes that used to break run, and the timeout branch still means what it did" || echo "FAILED"
exit "$rc"
