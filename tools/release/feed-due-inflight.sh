#!/usr/bin/env bash
# Which in-flight downloads-page run, if any, can answer the mark feed-due is holding.
#
# usage: feed-due-inflight.sh --runs <file|-> --published <iso|"">
#   --runs       the workflow-runs response for downloads-page.yml (the object or the array), or '-' for stdin
#   --published  the newest published release's published_at, or empty when none could be read
#
# prints one line and exits 0:
#   stand-down <id> <title>   a run is in flight that will carry this mark
#   ask                       nothing in flight can carry it, so the writer is asked
# exits 3 when the runs could not be read at all - that is not "nothing is running".
#
# WHY THIS IS NOT "IS ANYTHING RUNNING". Measured 2026-12-28, after the room's Android 1.5.335 published at
# 21:16:19Z: the publish asked feed-due, feed-due answered DUE correctly, and then stood down with
#   "a writer is already running (run(s) 52387304036,52386991874,52380681788) and will clear the mark when it
#    deploys; nothing was asked"
# and the publish waited 884s for a row nobody was going to write. Of those three runs, 52387304036 was a
# release-event ARRIVAL - it marked the feed and returned, it cannot generate at all - and 52386991874 and
# 52380681788 were generations created at 21:14:35 and 20:37:10, both BEFORE the release published, so both had
# read the release list before 1.5.335 existed. A generation answers a mark only if it started after the release
# the mark is about; an arrival never answers one. So the test counts exactly that, and anything it cannot classify
# it treats as unable to answer - the safe direction is one extra generation, never a row that never moves.
set -uo pipefail

RUNS=""; PUBLISHED=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --runs) RUNS="${2:-}"; shift 2 ;;
    --published) PUBLISHED="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "usage: feed-due-inflight.sh --runs <file|-> --published <iso>" >&2; exit 2 ;;
  esac
done
[ -n "$RUNS" ] || { echo "usage: feed-due-inflight.sh --runs <file|-> --published <iso>" >&2; exit 2; }

if [ "$RUNS" = "-" ]; then RAW=$(cat 2>/dev/null); else RAW=$(cat "$RUNS" 2>/dev/null); fi
if [ -z "${RAW:-}" ]; then
  echo "COULD-NOT-RUN: the runs list was empty or unreadable, so whether a generation is in flight was not measured" >&2
  exit 3
fi

VERDICT=$(printf '%s' "$RAW" | jq -r --arg published "$PUBLISHED" '
  (if type == "object" then (.workflow_runs // []) else . end)
  | map(select((.status // "") | IN("in_progress", "queued", "pending")))
  | map(. + {title: (.display_title // .name // "")})
  | map(select((.title | test("generates")) and (.title | test("marks only") | not)))
  | (if $published == "" then [] else map(select((.created_at // "") >= $published)) end)
  | sort_by(.created_at) | last
  | if . == null then "ask" else "stand-down \(.id) \(.title)" end
' 2>/dev/null)

if [ -z "${VERDICT:-}" ]; then
  echo "COULD-NOT-RUN: the runs list could not be read as JSON, so whether a generation is in flight was not measured" >&2
  exit 3
fi
printf '%s\n' "$VERDICT"
