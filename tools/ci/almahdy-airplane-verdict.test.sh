#!/usr/bin/env bash
# AN INABILITY TO MEASURE IS NOT A PASS.
#
# The airplane verdict step in almahdy-android.yml used to end its rc=3 arm with `exit 0`, so a run whose rows could
# not be measured came out green with a warning nobody reads. Overturned 2026-12-29: a refusal fails it, and now an
# inability to measure is exit 3 carrying its own COULD-NOT-RUN sentence - red and honest, never green.
#
# This fixture extracts that step's run block FROM THE WORKFLOW, not a copy of it, and runs it against four records:
# one that refused, one that could not measure, none at all, and one where both rows measured and neither refused. The
# two that could not measure are both exit 3 - a step that says COULD-NOT-RUN and exits 0 is the same lie either way.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
WF="$ROOT/.github/workflows/almahdy-android.yml"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

python3 - "$WF" > "$TMP/step.sh" <<'PY'
import sys, yaml
d = yaml.safe_load(open(sys.argv[1], encoding='utf-8'))
for job in (d.get('jobs') or {}).values():
    for step in (job.get('steps') or []):
        if step.get('name') == "The two rows' verdict, on its own":
            # Actions substitutes these before bash sees them; the fixture has to do the same or `${{` is a bad
            # substitution and the branch that should exit 3 falls through to the PASS line.
            run = step['run']
            for expr, value in (('${{ steps.airplane-rows.outcome }}', 'success'),):
                run = run.replace(expr, value)
            sys.stdout.write(run)
            sys.exit(0)
sys.exit('step not found')
PY
[ -s "$TMP/step.sh" ] || { echo "FAIL: the verdict step was not found in the workflow"; exit 1; }

run_case() {  # $1 = verdict file contents (empty string means no record)
  rm -rf "$TMP/case"; mkdir -p "$TMP/case/ev-airplane"
  if [ -n "$1" ]; then printf '%s\n' "$1" > "$TMP/case/ev-airplane/verdict.txt"; fi
  ( cd "$TMP/case" && GITHUB_STEP_SUMMARY="$TMP/summary.md" bash "$TMP/step.sh" 2>&1 )
  echo "STEP_EXIT=$?"
}

out=$(run_case "airplane_off rc=1 - the app refused to open with no signal")
case "$out" in
  *"STEP_EXIT=1") ok "a refusal exits 1";;
  *) bad "a refusal did not exit 1: $(printf '%s' "$out" | tail -1)";;
esac
case "$out" in
  *"FAIL: a row refused the app"*) ok "a refusal prints its FAIL sentence";;
  *) bad "a refusal did not print its FAIL sentence";;
esac

out=$(run_case "airplane_off rc=3 - the screenshot never came back")
case "$out" in
  *"STEP_EXIT=3") ok "an unmeasured record exits 3";;
  *) bad "an unmeasured record did not exit 3: $(printf '%s' "$out" | tail -1)";;
esac
case "$out" in
  *"COULD-NOT-RUN: the step airplane-rows answered"*) ok "an unmeasured record prints the COULD-NOT-RUN sentence";;
  *) bad "an unmeasured record did not print the COULD-NOT-RUN sentence";;
esac
case "$out" in
  *"::warning title=COULD-NOT-RUN"*) ok "an unmeasured record keeps the warning for the summary";;
  *) bad "an unmeasured record lost the warning";;
esac

out=$(run_case "")
case "$out" in
  *"STEP_EXIT=3") ok "no verdict record exits 3";;
  *) bad "no verdict record did not exit 3: $(printf '%s' "$out" | tail -1)";;
esac
case "$out" in
  *"COULD-NOT-RUN: the step airplane-rows answered"*) ok "no verdict record prints its COULD-NOT-RUN sentence";;
  *) bad "no verdict record did not print its COULD-NOT-RUN sentence";;
esac

out=$(run_case "airplane_off rc=0 - opened with no signal
airplane_on rc=0 - came back with signal")
case "$out" in
  *"STEP_EXIT=0") ok "two measured rows exit 0";;
  *) bad "two measured rows did not exit 0: $(printf '%s' "$out" | tail -1)";;
esac
case "$out" in
  *"PASS: both airplane rows measured"*) ok "two measured rows print the PASS sentence";;
  *) bad "two measured rows did not print the PASS sentence";;
esac

if [ "$fails" -gt 0 ]; then echo "FAIL: $fails case(s) did not hold"; exit 1; fi
echo "fixture passed: a refusal fails, an inability to measure is exit 3 with its own sentence whether the record answered 3 or never arrived, and two measured rows pass"
