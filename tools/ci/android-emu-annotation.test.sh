#!/usr/bin/env bash
# A GATE THAT CANNOT MEASURE MUST ANNOTATE THE GATE'S OWN ROW, NOT THE WRAPPER'S SUMMARY.
#
# Measured 2026-12-29 twice. Run 52588725585: the share gate exited 3 after printing "still on the entry screen after
# typing ... either the sign-in did not take (a wrong account or PIN), or the entry screen did not submit", and the
# annotation a reader saw was the runner's "The process '/usr/bin/sh' failed with exit code 3". Then run 52593520292,
# after the annotation landed: run-gate.sh prints its own summary after the gate's rows, so the annotation read
# "gate ran 316s with no ceiling declared, and answered 3" - a measurement, but not the row that says what could not
# be measured. The row now travels in the file the action names, and this fixture holds that in place.
#
# Every case extracts each gate line from the action itself - not a copy of it - and runs it under `sh -c`, because
# that is what runs it in production: these lines are the emulator runner's `script` input, one line at a time, not a
# `run:` step with a declared shell.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
ACTION="$ROOT/.github/actions/android-emu/action.yml"
RUNNER="$ROOT/.github/actions/android-emu/run-gate.sh"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

mkdir -p "$TMP/action"

# $1 = which copy (1 or 2). Writes $TMP/line$1.sh: the action's own gate line, expressions resolved.
extract() {
  python3 - "$ACTION" "$1" <<'PY' > "$TMP/line$1.sh"
import sys
path, want = sys.argv[1], int(sys.argv[2])
hits = [l for l in open(path, encoding='utf-8').read().split('\n') if 'run-gate.sh' in l and 'GATE_SH' in l]
if len(hits) < want:
    sys.exit(0)
line = hits[want - 1]
line = line[10:] if line.startswith(' ' * 10) else line.lstrip()
line = line.replace('${{ inputs.gate-timeout-minutes }}', '5').replace('${{ inputs.silence-timeout-seconds }}', '0')
line = line.replace('${{ github.job }}', 'fixture')
print(line)
PY
}

# $1 copy, $2 rc, $3 the gate's row, $4 "write" or "skip" - whether the stub wrapper writes GATE_LAST_ROW_FILE.
run_line() {
  cat > "$TMP/action/run-gate.sh" <<EOF
#!/bin/sh
echo "=== gate row one"
echo "$3"
if [ "$4" = "write" ] && [ -n "\${GATE_LAST_ROW_FILE:-}" ]; then echo "$3" > "\$GATE_LAST_ROW_FILE"; fi
echo "gate ran 316s with no ceiling declared, and answered $2"
exit $2
EOF
  chmod +x "$TMP/action/run-gate.sh"
  ( cd "$TMP" && GITHUB_ACTION_PATH="$TMP/action" AETHON_EMU_GATE_SCRIPT="#!/bin/sh
echo stub" GITHUB_STEP_SUMMARY="$TMP/summary$1.md" sh -c "$(cat "$TMP/line$1.sh")" 2>&1 )
}

ROW='COULD-NOT-RUN: still on the entry screen after typing - an editable box is still on it. Nothing after this point was measured'
SUMMARY='gate ran 316s with no ceiling declared, and answered 3'

for n in 1 2; do
  extract "$n"
  if [ ! -s "$TMP/line$n.sh" ]; then bad "copy $n of the gate block was not found in the action"; continue; fi
  if grep -q 'PIPESTATUS' "$TMP/line$n.sh"; then
    bad "copy $n uses PIPESTATUS, a bashism, and these lines run under /usr/bin/sh"
  else
    ok "copy $n holds no bashism"
  fi
  out=$(run_line "$n" 3 "$ROW" write)
  case "$out" in
    *"::error title=gate exit 3 - COULD NOT MEASURE::$ROW"*)
      ok "copy $n annotates the gate's own row although the wrapper printed after it";;
    *"::error title=gate exit 3 - COULD NOT MEASURE::$SUMMARY"*)
      bad "copy $n: the annotation carried the wrapper's summary";;
    *) bad "copy $n did not annotate the gate's row; last lines: $(printf '%s' "$out" | tail -2 | tr '\n' '|')";;
  esac
  case "$out" in
    *"::warning title=gate exit 3"*) ok "copy $n keeps the warning for the step summary";;
    *) bad "copy $n lost the warning";;
  esac
done

# The fallback is deliberate and is asserted rather than left to chance: a wrapper that does not write the file still
# gets the tail of the stream, which is better than an empty annotation.
out=$(run_line 1 3 "$ROW" skip)
case "$out" in
  *"::error title=gate exit 3 - COULD NOT MEASURE::$SUMMARY"*)
    ok "a wrapper that writes no file falls back to the tail, and that is what it gets";;
  *) bad "the fallback did not read the tail: $(printf '%s' "$out" | tail -2 | tr '\n' '|')";;
esac

out=$(run_line 1 4 "=== the panel is not in this build" write)
case "$out" in
  *"::error title=gate exit 4 - NOT APPLICABLE::"*) ok "exit 4 annotates as NOT APPLICABLE";;
  *) bad "exit 4 did not annotate as NOT APPLICABLE";;
esac
# A plain failure is annotated too, since 2026-12-30: run 52623306778 exited 1 and the only annotation was the
# runner's, so every non-zero exit now carries the gate's own last row rather than only 3, 4 and 79.
out=$(run_line 1 1 "=== a row says the app is wrong" write)
case "$out" in
  *"::error title=gate exit 1 - the gate's own last row::=== a row says the app is wrong"*)
    ok "a plain failure annotates the gate's own last row";;
  *) bad "a plain failure did not annotate its own row: $(printf '%s' "$out" | tail -2 | tr '\n' '|')";;
esac
out=$(run_line 1 0 "=== gate row two" write)
case "$out" in
  *"::error"*|*"::warning"*) bad "a passing gate produced an annotation";;
  *) ok "a passing gate produces no annotation";;
esac
out=$(run_line 1 124 "=== gate row one" write)
case "$out" in
  *"::error title=gate exit 3 - COULD NOT MEASURE::the gate did not finish within 5 minutes and was stopped"*)
    ok "a stopped gate annotates that it was stopped, not its last row";;
  *) bad "the timeout branch did not annotate its own sentence";;
esac

# And the wrapper itself: the real run-gate.sh must write the gate's last row into the file the caller names.
cat > "$TMP/gate.sh" <<'EOF'
#!/bin/sh
echo "=== gate row one"
echo "COULD-NOT-RUN: the panel never appeared, so nothing about the layout was measured"
exit 3
EOF
: > "$TMP/last-row.txt"
( cd "$TMP" && GATE_LAST_ROW_FILE="$TMP/last-row.txt" sh "$RUNNER" "$TMP/gate.sh" 0 0 > "$TMP/runner.log" 2>&1 )
rc=$?
got=$(cat "$TMP/last-row.txt" 2>/dev/null)
case "$rc:$got" in
  3:*"COULD-NOT-RUN: the panel never appeared"*) ok "run-gate.sh writes the gate's last row into GATE_LAST_ROW_FILE and still returns 3";;
  *) bad "run-gate.sh did not write the gate's last row (rc=$rc, file=[$got])";;
esac

if [ "$fails" -gt 0 ]; then echo "FAIL: $fails case(s) did not hold"; exit 1; fi
echo "fixture passed: the annotation carries the gate's own row even when the wrapper prints after it, the tail is only a fallback, and run-gate.sh writes the file"
