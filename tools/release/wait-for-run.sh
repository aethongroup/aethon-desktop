#!/usr/bin/env bash
# Wait for the run that does the work, then say what it did.
#
# MEASURED 2026-12-30, forge-android-v1.0.60: the publish asked for a feed rebuild, then sat on a wall clock
# and read the feed every 20s for 300s. It read 1.0.57 at 282s and gave up. The feed was not late because
# anything was slow - the chain is publish -> feed-due -> downloads-page -> deploy -> visible, and the run
# that actually writes the document had not even started when the 300s expired. A wait on a clock is a guess
# about somebody else's latency; a wait on a run you dispatched is a measurement, and when it fails the
# sentence can say which run finished and what the feed said after it.
#
# So: watch the newest run of a workflow created at or after a timestamp, until it completes. The ceiling
# here is a stall catcher, not an estimate: it only fires when the run never finishes, and it says so.
#
# Usage: wait-for-run.sh --workflow downloads-page.yml --since 2026-12-30T00:37:57Z [--ceiling 900] [--interval 15]
# Prints one line: <run-id> <conclusion> <updated_at>   (or "none" if no run appeared)
# Exit: 0 a run completed and is named; 3 no run appeared, or none finished inside the ceiling (a stall);
#       1 the arguments are wrong. 3 is a could-not-run: nothing is claimed about the feed.
set -uo pipefail
workflow=''; since=''; ceiling=900; interval=15; gh_bin=gh
while [ $# -gt 0 ]; do
  case "$1" in
    --workflow) workflow=${2:-}; shift 2 ;;
    --since) since=${2:-}; shift 2 ;;
    --ceiling) ceiling=${2:-}; shift 2 ;;
    --interval) interval=${2:-}; shift 2 ;;
    --gh) gh_bin=${2:-}; shift 2 ;;   # the self-test's stand-in for gh
    --self-test) self_test=1; shift ;;
    *) echo "wait-for-run: unknown argument $1" >&2; exit 1 ;;
  esac
done
if [ "${self_test:-0}" = 1 ]; then exec bash "$0.self-test"; fi
case "$workflow$since" in ''|*' '*) echo "wait-for-run: --workflow and --since are required, with no spaces" >&2; exit 1 ;; esac
started=$(date +%s)
last=''
while :; do
  line=$("$gh_bin" run list --workflow "$workflow" --limit 20 \
    --json databaseId,status,conclusion,createdAt,updatedAt \
    --jq "[.[] | select(.createdAt >= \"$since\")] | first | \"\(.databaseId) \(.status) \(.conclusion // \"-\") \(.updatedAt)\"" 2>/dev/null)
  rc=$?
  if [ "$rc" != 0 ]; then
    echo "COULD-NOT-RUN: the run list for $workflow was not readable, so nothing is claimed about what it produced" >&2
    exit 3
  fi
  if [ -z "$line" ] || [ "$line" = "null" ]; then
    last='none'
  else
    last=$line
    status=$(echo "$line" | awk '{print $2}')
    if [ "$status" = completed ]; then echo "$line"; exit 0; fi
  fi
  if [ $(( $(date +%s) - started )) -ge "$ceiling" ]; then
    echo "COULD-NOT-RUN: no run of $workflow created at or after $since finished inside ${ceiling}s (last seen: $last) - this says nothing about the feed" >&2
    exit 3
  fi
  sleep "$interval"
done
