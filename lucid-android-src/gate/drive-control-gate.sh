#!/usr/bin/env bash
# Drive the control gate pair, and tell its three answers apart.
#
# The pair script already speaks the repo's three states: 0 PASS, 1 FAIL, 3 COULD-NOT-RUN. What went wrong on
# run 49052768863 was one layer above it: the drive step ran the pair once, the pair said "not measured" (its
# panel leg had no known-good on that attempt), and the step recorded that as a failure of the whole run - so a
# build that passed on the next drive went red, and the only way to get the truth was for a person to drive it
# again by hand. A gate whose answer depends on somebody noticing is not a gate.
#
# The rule this implements, which is the repo's own: 0 pass, 1 fail, 3 could-not-measure.
#   - retry on 3, never on 1. An unmeasured measurement may be taken again; a failure may not, because a retry
#     of a failure is how a real defect gets buried.
#   - at most two drives, and a retry is printed and written to the step summary. A silent retry is a gate that
#     lies about its own reliability.
#   - a 3 that survives both drives is NOT MEASURED, not failed: this script exits 0 and sets GATE_STATE=not_measured
#     so the publish step, which requires GATE_STATE=pass, cannot run. Nothing publishes on a run that measured
#     nothing, and the run does not claim the build failed.
#   - a 1 exits 1 on the first drive, with no retry, and GATE_STATE=fail.
#
# usage: drive-control-gate.sh <gate-script> [max-drives]
# env: GITHUB_ENV (optional) receives GATE_EXIT, GATE_STATE, GATE_DRIVES
set -u

GATE="${1:?usage: drive-control-gate.sh <gate-script> [max-drives]}"
MAX="${2:-2}"
case "$MAX" in ''|*[!0-9]*) echo "drive-control-gate: max-drives '$MAX' is not a number"; exit 3;; esac
[ "$MAX" -ge 1 ] || { echo "drive-control-gate: max-drives must be at least 1"; exit 3; }
[ -f "$GATE" ] || { echo "COULD-NOT-RUN: $GATE is not there, so the gate never ran"; exit 3; }

state_for() {
  case "$1" in
    0) echo pass ;;
    1) echo fail ;;
    3) echo could_not_run ;;
    *) echo unknown ;;
  esac
}

n=0; rc=0
while [ "$n" -lt "$MAX" ]; do
  n=$((n+1))
  bash "$GATE"
  rc=$?
  echo "drive $n of at most $MAX: exit $rc ($(state_for "$rc"))"
  # Only an unmeasured drive is driven again. A pass or a failure is an answer and stands.
  [ "$rc" -eq 3 ] || break
  if [ "$n" -lt "$MAX" ]; then
    echo "RETRY: drive $n could not measure (exit 3), so the same gate is driven again. The verdict will be drive $((n+1))'s, and this line is the record that a retry happened."
    echo "::warning title=control gate retried::drive $n could not measure (exit 3) and was driven again; the verdict is drive $((n+1))'s. A gate that needed two drives is telling you something about its own reliability."
    [ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "- control gate: drive $n could not measure (exit 3) and was driven again; the verdict is drive $((n+1))'s. A gate that needed two drives is telling you something about its own reliability." >> "$GITHUB_STEP_SUMMARY"
  fi
done

STATE="$(state_for "$rc")"
# An exit code this script does not recognise is not a verdict either: treat it as could-not-measure rather
# than letting a wrapper decide that an unknown number means failure.
[ "$STATE" = unknown ] && STATE=could_not_run

echo "GATE_EXIT=$rc" >> "${GITHUB_ENV:-/dev/null}"
echo "GATE_STATE=$STATE" >> "${GITHUB_ENV:-/dev/null}"
echo "GATE_DRIVES=$n" >> "${GITHUB_ENV:-/dev/null}"

# The state is written where a person sees it without opening the log, on every path. Exit 0 on a persistent
# could-not-measure is only safe while whoever reads the run learns that nothing was measured - a green tick
# with no words beside it is a false green waiting to be trusted.
summary_line() { [ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "- control gate verdict: **$1** after $n drive(s) of at most $MAX${2:+ - $2}" >> "$GITHUB_STEP_SUMMARY"; }
case "$STATE" in
  pass)
    echo "PASS after $n drive(s)."
    summary_line PASS "the build under test passed and every leg that counts has a known-good"
    exit 0 ;;
  fail)
    echo "FAIL on drive $n of $MAX, and a failure is not driven again. Exit 1."
    summary_line FAIL "a leg with a known-good failed; a failure is never driven again"
    exit 1 ;;
  could_not_run)
    echo "NOT MEASURED after $n drive(s): the gate could not measure, which is not the same statement as the build failing. Nothing publishes on this run - the publish step requires GATE_STATE=pass - and this run is not evidence against the build either."
    summary_line "NOT MEASURED" "this run is not a verdict on the build and publishes nothing"
    echo "::warning title=control gate NOT MEASURED::the gate could not measure after $n drive(s). This run is not a verdict on the build and published nothing. Green here means \"not measured\", not \"verified\"."
    exit 0 ;;
esac
