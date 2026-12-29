#!/usr/bin/env bash
# A GATE THAT CANNOT MEASURE MUST ANNOTATE THE SENTENCE IT EXITED WITH.
#
# Measured 2026-12-29, run 52588725585: the share gate exited 3 after printing "still on the entry screen after
# typing ... either the sign-in did not take (a wrong account or PIN), or the entry screen did not submit", and the
# annotation a reader saw was the runner's "The process '/usr/bin/sh' failed with exit code 3". The branch was named
# in the log and nowhere a person looks.
#
# This fixture extracts each gate line from the action itself - not a copy of it - points GITHUB_ACTION_PATH at a
# stub run-gate.sh, and asserts the ::error:: carries the last row that stub printed. Both copies are tested, because
# the same behaviour written twice is how a fix lands in one place only.
#
# IT RUNS EACH LINE UNDER /usr/bin/sh, because that is what runs it in production: these lines are the emulator
# runner's `script` input, one line at a time, not a run: step with a declared shell. A bashism in one of them fails
# here rather than in a green run that never measured anything.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
ACTION="$ROOT/.github/actions/android-emu/action.yml"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

mkdir -p "$TMP/action"
cat > "$TMP/action/run-gate.sh" <<'EOF'
#!/bin/sh
# replaced per case
EOF
chmod +x "$TMP/action/run-gate.sh"

# $1 = which copy (1 or 2). Writes $TMP/line$1.sh, the action's own gate line with the GitHub expressions resolved.
extract() {
  python3 - "$ACTION" "$1" <<'PY' > "$TMP/line$1.sh"
import sys
path, want = sys.argv[1], int(sys.argv[2])
hits = [l for l in open(path, encoding='utf-8').read().split('\n') if 'run-gate.sh' in l and 'GATE_SH' in l]
if len(hits) < want:
    sys.exit(0)
line = hits[want - 1]
line = line[10:] if line.startswith(' ' * 10) else line.lstrip()
print(line.replace('${{ inputs.gate-timeout-minutes }}', '5').replace('${{ inputs.silence-timeout-seconds }}', '0'))
PY
}

run_line() {  # $1 = copy number, $2 = rc the stub runner exits, $3 = the row the stub prints
  cat > "$TMP/action/run-gate.sh" <<EOF
#!/bin/sh
echo "=== gate row one"
echo "$3"
exit $2
EOF
  chmod +x "$TMP/action/run-gate.sh"
  ( cd "$TMP" && GITHUB_ACTION_PATH="$TMP/action" AETHON_EMU_GATE_SCRIPT="#!/bin/sh
echo stub" GITHUB_STEP_SUMMARY="$TMP/summary$1.md" sh -c "$(cat "$TMP/line$1.sh")" 2>&1 )
}

ROW='COULD-NOT-RUN: still on the entry screen after typing - an editable box is still on it. Nothing after this point was measured'
for n in 1 2; do
  extract "$n"
  if [ ! -s "$TMP/line$n.sh" ]; then bad "copy $n of the gate block was not found in the action"; continue; fi
  if grep -q 'PIPESTATUS' "$TMP/line$n.sh"; then
    bad "copy $n uses PIPESTATUS, a bashism, and these lines run under /usr/bin/sh"
  else
    ok "copy $n holds no bashism"
  fi
  out=$(run_line "$n" 3 "$ROW")
  case "$out" in
    *"::error title=gate exit 3 - COULD NOT MEASURE::COULD-NOT-RUN: still on the entry screen after typing"*)
      ok "copy $n annotates the gate's own last row on exit 3";;
    *) bad "copy $n did not put the gate's row in the annotation; last lines were: $(printf '%s' "$out" | tail -2 | tr '\n' '|')";;
  esac
  case "$out" in
    *"::warning title=gate exit 3"*) ok "copy $n keeps the warning for the step summary";;
    *) bad "copy $n lost the warning";;
  esac
done

# The gate's own code must reach the step: 4 is not applicable, and 1 must stay 1 rather than becoming a 3.
out=$(run_line 1 4 "=== the panel is not in this build")
case "$out" in
  *"::error title=gate exit 4 - NOT APPLICABLE::"*) ok "exit 4 annotates as NOT APPLICABLE";;
  *) bad "exit 4 did not annotate as NOT APPLICABLE: $(printf '%s' "$out" | tail -2 | tr '\n' '|')";;
esac
out=$(run_line 1 1 "=== a row says the app is wrong")
case "$out" in
  *"::error"*|*"::warning"*) bad "a plain failure (exit 1) produced an annotation";;
  *) ok "a plain failure produces no annotation";;
esac

# A gate that exits 0 must stay silent.
out=$(run_line 1 0 "=== gate row two")
case "$out" in
  *"::error"*|*"::warning"*) bad "a passing gate produced an annotation: $(printf '%s' "$out" | tail -1)";;
  *) ok "a passing gate produces no annotation";;
esac

# The timeout branch must name itself rather than annotate the last row it managed: 124 becomes 3 and the sentence
# says the gate was stopped, so a reader is not told the gate's last row was its verdict.
out=$(run_line 1 124 "=== gate row one")
case "$out" in
  *"::error title=gate exit 3 - COULD NOT MEASURE::the gate did not finish within 5 minutes and was stopped"*)
    ok "a stopped gate annotates that it was stopped, not its last row";;
  *) bad "the timeout branch did not annotate its own sentence: $(printf '%s' "$out" | tail -2 | tr '\n' '|')";;
esac

if [ "$fails" -gt 0 ]; then echo "FAIL: $fails case(s) did not hold"; exit 1; fi
echo "fixture passed: both copies annotate the gate's own row on 3, name 4 and a stopped gate as themselves, say nothing on 0 or 1, and hold no bashism"
