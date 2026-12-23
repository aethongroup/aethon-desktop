#!/usr/bin/env bash
# THE LIVE VARS OF THE WORKER THIS DEPLOY JUST MADE, COMPARED AGAINST THE CONFIG THAT MADE IT.
#
#   bash tools/release/live-vars-check.sh alhayat-room \
#     --config alhayat-room/deploy/wrangler.jsonc \
#     --allow-live-only BRIDGE_URL,BRIDGE_KEY,AH_PEPPER,AH_STAFF
#
# Exit: 0 the live vars match the file, 1 drift, 3 COULD-NOT-RUN (nothing about the vars was established).
#
# WHY THIS IS A FILE AND NOT A STEP BODY. Measured 2026-12-23 on run 51337983842: the step in
# alhayat-room-web-deploy.yml read the version id out of /tmp/wrangler.log with a bare `grep`. The deploy step
# above it had been SKIPPED (the bytes guard refused the deploy), so the log did not exist, grep exited 2, and
# the runner's `set -e` killed the step at that line - before the drift check ran, and before the step's own
# could-not-run verdict could be reached. The job reported a failure on a check that had compared nothing, and
# a reader would have concluded the vars were wrong. The verdict a missing log deserves is the one this step
# already had a branch for: could-not-run.
#
# The rule, then: a tool that could not look says so, in its own words, with its own code - never a shell error
# from the line that was going to look.
set -uo pipefail

WORKER="${1:-}"
case "$WORKER" in ""|--*) echo "usage: live-vars-check.sh <worker> --config <path> [--allow-live-only LIST] [--log PATH] [--run CMD...]" >&2; exit 3 ;; esac
shift

CONFIG=""; ALLOW=""; LOG="/tmp/wrangler.log"; RUN=()
while [ $# -gt 0 ]; do
  case "$1" in
    --config) CONFIG="${2:-}"; shift 2 ;;
    --allow-live-only) ALLOW="${2:-}"; shift 2 ;;
    --log) LOG="${2:-}"; shift 2 ;;
    --run) shift; RUN=("$@"); break ;;
    *) echo "unknown argument: $1" >&2; exit 3 ;;
  esac
done
[ -n "$CONFIG" ] || { echo "live-vars-check: --config is required" >&2; exit 3; }

# THE LOG THE DEPLOY WRITES, OR NOTHING WAS DEPLOYED. An absent log is not an empty answer: it means the step
# that would have created a version never ran, so there is no version to ask about and no var was compared.
if [ ! -s "$LOG" ]; then
  echo "the live vars were not read: $LOG is absent or empty, so this run made no Worker version to ask about and nothing about the vars was established. This is unmeasured - it is not evidence that the vars are wrong."
  exit 3
fi

# A LOG WITH NO VERSION LINE IS STILL A READING. The check then asks the worker's own settings instead, which
# is the documented fallback; the point is that the grep can no longer decide the step's fate.
VERSION_ID=$(grep -oE 'Current Version ID: [0-9a-f-]+' "$LOG" 2>/dev/null | tail -1 | awk '{print $NF}' || true)
echo "the version this deploy created: ${VERSION_ID:-none printed, so the check reads the worker settings instead}"

ARGS=(--config "$CONFIG" --worker "$WORKER")
[ -n "$ALLOW" ] && ARGS+=(--allow-live-only "$ALLOW")
[ -n "${VERSION_ID:-}" ] && ARGS+=(--version-id "$VERSION_ID")

if [ "${#RUN[@]}" -gt 0 ]; then
  "${RUN[@]}" "${ARGS[@]}"
else
  python3 tools/release/worker-vars-drift.py "${ARGS[@]}"
fi
rc=$?

if [ "$rc" -eq 3 ]; then
  echo "the live vars were not read: the drift check could not read one of its two sides, so nothing about the vars was established."
fi
exit "$rc"
