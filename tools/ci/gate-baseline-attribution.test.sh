#!/usr/bin/env bash
# The attribution fixture: the same failing rule must refuse when the finding is in a file this change touched,
# and pass as INHERITED when every file it names is one this change does not touch.
#
# WHY BOTH WAYS. Measured 2026-12-24 14:41: this lane's stack touched six files, none of them LUCID's, and
# `tool-absence` failed on lucid-android-src/gate/device-gate.sh:822 - a file byte-identical to main's - so the
# push was refused for another lane's line. A fix for that which passes a finding in a file the lane DID touch
# would be worse than the defect: it would hide the break the rule exists to catch.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
cd "$repo" || exit 3

out=$(mktemp "${TMPDIR:-/tmp}/gate-attribution-XXXXXX.txt")
cat > "$out" <<'GATE'
PASS  shell-parses: every .sh under tools/ parses
FAIL  tool-absence: no count or a verdict is read out of a tool the script never asserted
      tool-absence: 502 script(s) read, 1 finding(s) in 1 file(s)
        python3: 1
        lucid-android-src/gate/device-gate.sh:822  python3  _region=$(python3 "$(dirname "$0")/changed-region.py")
      FAIL: a count or a verdict is read out of a tool this script never checked was there.
PASS  pipe-status: a pipeline used as a verdict reads the command it means to read
GATE

# THE BASELINE IS AN INPUT, NOT THE REPOSITORY'S MOOD. An empty recorded file means main has nothing red, so the
# rule below is a NEW RED here and the question is only whose file it names. Without this the fixture reads the
# real recorded baseline and changes its answer whenever main's own redness changes.
empty=$(mktemp "${TMPDIR:-/tmp}/gate-empty-baseline-XXXXXX.json")
printf '{"rules": {}}\n' > "$empty"
trap 'rm -f "$out" "$empty"' EXIT
export GATE_BASELINE_FILE="$empty"

failed=0
theirs=$(CHANGED_PATHS="tools/ci/push.sh
tools/no-native-dialogs.mjs" bash "$here/gate-baseline.sh" --compare "$out" 2>&1); rc=$?
if [ "$rc" -ne 0 ]; then
  failed=$((failed+1)); echo "FAIL: a finding in a file this change does not touch refused the push (rc=$rc)"
  printf '%s\n' "$theirs" | sed 's/^/    /'
elif ! printf '%s\n' "$theirs" | grep -q "INHERITED RED: tool-absence"; then
  failed=$((failed+1)); echo "FAIL: the finding was not named as INHERITED"; printf '%s\n' "$theirs" | sed 's/^/    /'
elif ! printf '%s\n' "$theirs" | grep -q "lucid-android-src/gate/device-gate.sh"; then
  failed=$((failed+1)); echo "FAIL: the inherited line does not name the file it inherited"
elif ! printf '%s\n' "$theirs" | grep -q "1 inherited by file"; then
  failed=$((failed+1)); echo "FAIL: the inherited finding was not counted in the summary"
else
  echo "PASS: a finding in a file this change does not touch is INHERITED, named with its file and counted"
fi

mine=$(CHANGED_PATHS="lucid-android-src/gate/device-gate.sh" bash "$here/gate-baseline.sh" --compare "$out" 2>&1); rc=$?
if [ "$rc" -eq 0 ]; then
  failed=$((failed+1)); echo "FAIL: the same finding passed when this change DID touch the file"
  printf '%s\n' "$mine" | sed 's/^/    /'
elif ! printf '%s\n' "$mine" | grep -q "NEW RED: tool-absence"; then
  failed=$((failed+1)); echo "FAIL: the finding in a touched file was not refused as this change's"
else
  echo "PASS: the same finding refuses when this change touched the file it names"
fi

# THE BASE'S DELTA IS NOT THIS PUSH'S FILE LIST. push.sh re-checks only the rules the base can reach, so it
# passes CHANGED_PATHS = what main moved by, and that used to be the list the attribution read - which charged
# another lane's file to this push. Measured 2026-12-24 15:29: `pipe-status` refused a two-commit stack for
# .github/workflows/redline-win-installer.yml, a file neither commit touched.
pipe_out=$(mktemp "${TMPDIR:-/tmp}/gate-pipe-XXXXXX.txt")
trap 'rm -f "$out" "$empty" "$pipe_out"' EXIT
cat > "$pipe_out" <<'PIPE'
FAIL  pipe-status: a pipeline used as a verdict reads the command it means to read
      RESULT: FAIL - 2 pipeline(s) in this lane read a filter's status instead of the check's.
      NEW  FAIL .github/workflows/redline-win-installer.yml:166  the pipeline reads head's status
PIPE
base_delta=".github/workflows/redline-win-installer.yml"
out_a=$(CHANGED_PATHS="$base_delta" PUSH_CHANGED_PATHS="tools/ci/push.sh" GATE_BASELINE_FILE="$empty" bash "$here/gate-baseline.sh" --compare "$pipe_out" 2>&1); rc_a=$?
if [ "$rc_a" -ne 0 ] || ! printf '%s\n' "$out_a" | grep -q "1 inherited by file"; then
  failed=$((failed+1)); echo "FAIL: a finding in the base's delta but not in this push's files still refused the push (rc=$rc_a)"
  printf '%s\n' "$out_a" | tail -3 | sed 's/^/    /'
else
  echo "PASS: a file the base moved but this push did not touch is INHERITED, not this push's"
fi
out_b=$(CHANGED_PATHS="$base_delta" PUSH_CHANGED_PATHS="$base_delta" GATE_BASELINE_FILE="$empty" bash "$here/gate-baseline.sh" --compare "$pipe_out" 2>&1); rc_b=$?
if [ "$rc_b" -eq 0 ] || ! printf '%s\n' "$out_b" | grep -q "NEW RED: pipe-status"; then
  failed=$((failed+1)); echo "FAIL: the same finding passed when this push DID touch the file (rc=$rc_b)"
else
  echo "PASS: and it refuses when this push touched that file"
fi

if [ "$failed" -gt 0 ]; then echo "$failed FAILED"; exit 1; fi
echo "the attribution rule holds in both directions"
