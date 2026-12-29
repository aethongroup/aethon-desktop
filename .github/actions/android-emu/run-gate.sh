#!/bin/sh
# Run a gate script under two bounds and report the difference between "failed" and "cannot measure".
#
# usage: run-gate.sh GATE_SH GATE_TIMEOUT_MINUTES SILENCE_SECONDS
#
# The gate is run once, with its rows passed through to this step's log and kept in a file. Two watchers:
#   - the ceiling, the caller's gate-timeout-minutes, returns 124 so the caller keeps its own sentence;
#   - the silence bound returns 3, because a gate that has said nothing for ten minutes has told us it cannot
#     measure, not that the build failed. A legitimately quiet gate must be able to switch it off, so 0 disables
#     it and the call site says why in a comment.
# Nothing here decides anything about the product: it only decides whether the rows are a verdict at all.
set -u
GATE_SH="$1"
CEIL_MIN="${2:-0}"
SILENCE="${3:-0}"
ROWS=$(mktemp)
FLAG=$(mktemp)
: > "$ROWS"
START=$(date +%s)

# THE GATE'S OWN EXIT CODE, NOT TEE'S. Without pipefail the pipeline returns tee's status, which is always 0, so a
# gate that exited 3 came back as a pass - measured in the first fixture run of this file (case "could-not-measure"
# exited 0 where 3 was required).
run_gate() {
  bash -o pipefail -c 'sh "$1" 2>&1 | tee -a "$2"' _ "$GATE_SH" "$ROWS"
}

# THE GATE'S LAST ROW, IN A FILE. A caller that annotates a run needs the gate's own last row, and a wrapper that
# prints after the gate wins the tail of the stream - measured 2026-12-29, run 52593520292, where the annotation
# carried this script's own "gate ran 316s with no ceiling declared, and answered 3" instead of the row that said
# what could not be measured. So the row travels in a file the caller names, and nothing printed later can shadow it.
last_row() {
  if [ -n "${GATE_LAST_ROW_FILE:-}" ]; then
    grep -v '^[[:space:]]*$' "$ROWS" 2>/dev/null | tail -1 > "$GATE_LAST_ROW_FILE"
  fi
}

if [ "$CEIL_MIN" != "0" ]; then
  timeout --signal=TERM --kill-after=90 "${CEIL_MIN}m" bash -o pipefail -c 'sh "$1" 2>&1 | tee -a "$2"' _ "$GATE_SH" "$ROWS" &
else
  run_gate &
fi
PIPE=$!

(
  while kill -0 "$PIPE" 2>/dev/null; do
    sleep 15
    kill -0 "$PIPE" 2>/dev/null || break
    now=$(date +%s)
    beat=$(stat -c %Y "$ROWS" 2>/dev/null || echo "$START")
    quiet=$((now - beat))
    if [ "$SILENCE" != "0" ] && [ "$quiet" -gt "$SILENCE" ]; then
      echo silent > "$FLAG"
      echo "COULD-NOT-RUN: the gate has said nothing for ${quiet}s, past the ${SILENCE}s silence bound, so this is the instrument unable to measure and not a verdict on the app. The rows above are what it printed before it went quiet; the row after the last one printed is the one that could not measure."
      kill -TERM "$PIPE" 2>/dev/null
      sleep 10
      kill -KILL "$PIPE" 2>/dev/null
      break
    fi
  done
) &
WATCH=$!

rc=0
wait "$PIPE" || rc=$?
kill "$WATCH" 2>/dev/null || true

if [ -s "$FLAG" ]; then
  last_row
  exit 3
fi
if [ "$rc" = "124" ] || [ "$rc" = "137" ]; then
  echo "COULD-NOT-RUN: the gate did not finish within ${CEIL_MIN} minutes and was stopped. The rows it printed above are what it measured; the row after the last one printed is the one that could not measure, and this is the instrument running out of time rather than a verdict on the app."
  last_row
  exit 124
fi

# A GATE THAT IS OUT OF TIME HAS NOT MEASURED, AND MUST NOT REPORT A FAILURE IT CANNOT ATTRIBUTE. Measured
# 2026-12-27 (run 52163397011): the gate wrote verdict=FAILED at 20:28:09, went on to the previous build's
# opening gap, and answered 1 having crossed the caller's 25-minute ceiling - so a run that ran out of time
# read as a verdict on the app. The ceiling was declared and nothing enforced it on the way out.
ELAPSED=$(( $(date +%s) - START ))
if [ "$CEIL_MIN" != "0" ]; then
  CEIL_S=$(( CEIL_MIN * 60 ))
  if [ "$ELAPSED" -gt "$CEIL_S" ] && [ "$rc" != "0" ] && [ "$rc" != "3" ] && [ "$rc" != "4" ] && [ "$rc" != "79" ]; then
    echo "COULD-NOT-RUN: the gate answered ${rc} after ${ELAPSED}s against its own ${CEIL_MIN}-minute (${CEIL_S}s) ceiling, so it was out of time when it answered. Its rows above are what it saw, and its own verdict is in them - but a run past its ceiling cannot attribute a failure, so this is could-not-measure rather than a red. Raise the ceiling or make the gate finish inside it; do not read this as the app failing."
    last_row
    exit 124
  fi
  echo "gate ran ${ELAPSED}s against its ${CEIL_MIN}-minute (${CEIL_S}s) ceiling, and answered ${rc}"
else
  echo "gate ran ${ELAPSED}s with no ceiling declared, and answered ${rc}"
fi
last_row
exit "$rc"
