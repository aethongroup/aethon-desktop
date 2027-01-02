#!/usr/bin/env bash
# failure-summary.sh - run a gate so that its reason outlives its log.
#
# WHY THIS EXISTS. A run's log expires. Run 52503758134's own page says its logs have expired and its
# artifact list is empty, and a 1 January artifact expires on 4 January - three days. So a lane that goes
# quiet for three days goes quiet for exactly as long as its evidence lasts, and the next person to ask
# why gets "logs have expired" instead of the sentence the gate printed. The run summary never expires,
# so the sentence goes there, at the moment the gate fails, in the step that already has it.
#
# It is one file called by every step that can refuse, not a copy per workflow: a step added tomorrow
# calls the same helper and gets the same record.
#
# Usage:  bash tools/ci/failure-summary.sh <label> -- <command> [args...]
#         bash tools/ci/failure-summary.sh --self-test
# Exit:   the command's own exit code, unchanged. The wrapper never turns a refusal into a pass, and a
#         summary that could not be written says so rather than failing the run a second time.
#
# What it records, and only what it measured: the label, the command, the exit code, the FIRST line that
# reads like a refusal (FAIL / COULD-NOT-RUN / error), and the last 40 lines of output. If the command
# printed nothing, it says that instead of printing an empty block that reads like a silent pass.
set -uo pipefail

LABEL=""
if [ "${1:-}" = "--self-test" ]; then
  # The fixture proves both directions: a pass writes nothing, a refusal writes the sentence and keeps
  # its exit code. A summary writer nobody has watched fail is a summary writer nobody should trust.
  TMP=$(mktemp -d)
  SUMMARY="$TMP/summary.md"; export GITHUB_STEP_SUMMARY="$SUMMARY"
  bash "$0" "a gate that passes" -- bash -c 'echo "everything agreed"; exit 0'
  rc=$?
  if [ "$rc" != 0 ] || [ -s "$SUMMARY" ]; then
    echo "SELF-TEST FAIL: a passing command wrote a summary (exit $rc)"; exit 1
  fi
  echo "  ok   a passing command writes nothing"
  bash "$0" "the proof gate" -- bash -c 'echo "measuring the thing"; echo "FAIL: this is the sentence that must survive" >&2; exit 3'
  rc=$?
  [ "$rc" = 3 ] || { echo "SELF-TEST FAIL: the refusal's exit code became $rc"; exit 1; }
  echo "  ok   the refusal keeps its exit code (3)"
  grep -q "FAIL: this is the sentence that must survive" "$SUMMARY" || { echo "SELF-TEST FAIL: the sentence is not in the summary"; exit 1; }
  echo "  ok   the sentence is in the summary"
  grep -q "the proof gate" "$SUMMARY" || { echo "SELF-TEST FAIL: the label is not in the summary"; exit 1; }
  echo "  ok   the label is in the summary"
  bash "$0" "a silent gate" -- bash -c 'exit 1'
  grep -q "printed nothing" "$SUMMARY" || { echo "SELF-TEST FAIL: a silent failure was not said to be silent"; exit 1; }
  echo "  ok   a silent failure says it printed nothing"
  rm -rf "$TMP"
  echo "SELF-TEST OK: a pass writes nothing, a refusal writes its own sentence and keeps its code, and a silent refusal is said to be silent"
  exit 0
fi

LABEL=${1:-}
[ -n "$LABEL" ] || { echo "usage: failure-summary.sh <label> -- <command> [args...]"; exit 2; }
shift
[ "${1:-}" = "--" ] && shift
[ $# -gt 0 ] || { echo "usage: failure-summary.sh <label> -- <command> [args...]"; exit 2; }

LOGDIR=${RUNNER_TEMP:-/tmp}/failure-summary
mkdir -p "$LOGDIR" 2>/dev/null || LOGDIR=/tmp
LOG="$LOGDIR/$(printf '%s' "$LABEL" | tr -c 'A-Za-z0-9_.-' '_').log"
: > "$LOG"

set -o pipefail
"$@" 2>&1 | tee "$LOG"
rc=${PIPESTATUS[0]}

if [ "$rc" = 0 ]; then exit 0; fi

# THE FIRST REFUSAL, NOT THE LAST LINE. A downstream step reports a consequence as a cause; the first
# line that names a refusal is the one worth reading.
FIRST=$(grep -m1 -E '^(FAIL|COULD-NOT-RUN)|^[^ ]*FAIL:|error:' "$LOG" || true)
SUMMARY=${GITHUB_STEP_SUMMARY:-}
if [ -z "$SUMMARY" ]; then
  echo "failure-summary: no GITHUB_STEP_SUMMARY, so the reason for exit $rc was printed above and not recorded"
  exit "$rc"
fi
{
  echo ""
  echo "### $LABEL failed (exit $rc)"
  echo ""
  echo "The step's own words, kept here because a run's log expires and this page does not."
  echo ""
  if [ -n "$FIRST" ]; then echo "**First refusal:** \`${FIRST}\`"; echo ""; fi
  if [ -s "$LOG" ]; then
    echo "<details><summary>last 40 lines of output</summary>"
    echo ""
    echo '```'
    tail -40 "$LOG"
    echo '```'
    echo ""
    echo "</details>"
  else
    echo "It printed nothing before it failed, which is itself the finding: the gate refused without saying why."
  fi
} >> "$SUMMARY" 2>/dev/null || echo "failure-summary: the summary could not be written; the reason is in this step's output only"
exit "$rc"
