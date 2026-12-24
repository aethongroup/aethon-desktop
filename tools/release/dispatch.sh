#!/usr/bin/env bash
# The one way to dispatch a workflow from this tree.
#
# Why this exists: on 2026-12-18 two dispatches of the same workflow were created nine seconds apart, the
# concurrency group cancelled one of them silently, and the surviving run was windowed while the cancelled
# one carried the flags that mattered. The caller waited on a run that was never doing its work, and the
# run looked green. tools/ci/dispatch-guard.mjs already answered that question correctly, and the caller
# used curl.
#
# So the check and the dispatch are one command, and it is shorter than the curl it replaces. A dispatch
# that would join a queue behind a run already waiting is refused here, with the id of the run that holds
# the slot, and nothing is created.
#
# Usage:
#   tools/release/dispatch.sh --workflow downloads-page.yml [--ref main] [--inputs '{"full_release_list":"true"}']
#   tools/release/dispatch.sh --workflow downloads-page.yml --dry-run
#
# Exit:
#   0  DISPATCHED, and the run id this dispatch created is printed
#   1  REFUSED, a run of that workflow on that ref has not finished, and nothing was dispatched
#   3  COULD-NOT-RUN, the guard could not answer, or the dispatch was accepted but no run appeared
#   2  usage
set -uo pipefail

USAGE="usage: dispatch.sh --workflow <path|name> [--ref <branch>] [--inputs <json-object>] [--repo owner/name] [--dry-run]"

WORKFLOW=""
REF="main"
INPUTS="{}"
REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
DRY_RUN=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --workflow) WORKFLOW="${2:-}"; shift 2 ;;
    --ref) REF="${2:-}"; shift 2 ;;
    --inputs) INPUTS="${2:-}"; shift 2 ;;
    --repo) REPO="${2:-}"; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) echo "$USAGE"; exit 0 ;;
    *) echo "unknown argument $1" >&2; echo "$USAGE" >&2; exit 2 ;;
  esac
done

if [ -z "$WORKFLOW" ]; then
  echo "$USAGE" >&2
  exit 2
fi

if ! command -v node >/dev/null 2>&1; then
  echo "COULD-NOT-RUN: node is not on this machine, so the guard that decides whether a run is already waiting cannot run. Nothing was dispatched."
  exit 3
fi

HERE="$(cd "$(dirname "$0")" && pwd)"
GUARD="$HERE/../ci/dispatch-guard.mjs"

# The guard, first, always. A dispatch that skips it is the defect this file exists to remove.
set +e
GUARD_LINE="$(node "$GUARD" --workflow "$WORKFLOW" --ref "$REF" --repo "$REPO" 2>&1)"
GUARD_RC=$?
set -e

case "$GUARD_RC" in
  0) : ;;
  1) echo "$GUARD_LINE"; echo "Nothing was dispatched. Wait for the run it names, or attach your inputs to it."; exit 1 ;;
  3) echo "$GUARD_LINE"; echo "Nothing was dispatched: the queue could not be read, and a dispatch that might join a queue is what this refuses."; exit 3 ;;
  *) echo "COULD-NOT-RUN: the guard exited $GUARD_RC"; echo "$GUARD_LINE"; exit 3 ;;
esac

if [ "$DRY_RUN" = "1" ]; then
  echo "$GUARD_LINE"
  echo "DRY RUN: clear to dispatch $WORKFLOW on $REF, and nothing was dispatched"
  exit 0
fi

if ! command -v gh >/dev/null 2>&1; then
  echo "COULD-NOT-RUN: gh is not on this machine. The queue was read and is clear, but nothing can be dispatched from here."
  exit 3
fi

# The newest run id before the dispatch, so the one this dispatch creates can be named rather than guessed.
BEFORE="$(gh api "repos/$REPO/actions/workflows/$WORKFLOW/runs?branch=$REF&per_page=1" --jq '.workflow_runs[0].id // 0' 2>/dev/null || echo "")"
if [ -z "$BEFORE" ]; then
  echo "COULD-NOT-RUN: the newest run id could not be read, so the run this dispatch creates could not be told apart from an older one. Nothing was dispatched."
  exit 3
fi

BODY="$(printf '{"ref":"%s","inputs":%s}' "$REF" "$INPUTS")"
if ! printf '%s' "$BODY" | gh api -X POST "repos/$REPO/actions/workflows/$WORKFLOW/dispatches" --input - >/tmp/dispatch-sh.out 2>/tmp/dispatch-sh.err; then
  echo "COULD-NOT-RUN: the dispatch was refused by the API: $(head -c 300 /tmp/dispatch-sh.err)"
  exit 3
fi

# The run appears within seconds normally; when the queue is deep it can take minutes, and saying "no run
# appeared" after two minutes is a statement about a clock, not about the dispatch. So the window is named
# and the dispatch is reported as accepted even when the id does not arrive.
ID=""
for _ in $(seq 1 30); do
  sleep 2
  # pagination-cap-ok: pagination-cap-ok: filtered to one branch and selected by run id, so the window only has to contain the newest few runs of that branch
  ID="$(gh api "repos/$REPO/actions/workflows/$WORKFLOW/runs?branch=$REF&per_page=5" --jq "[.workflow_runs[] | select(.id > $BEFORE) | .id] | max // empty" 2>/dev/null || true)"
  if [ -n "${ID:-}" ]; then break; fi
done

if [ -n "${ID:-}" ]; then
  echo "$GUARD_LINE"
  echo "DISPATCHED $WORKFLOW on $REF as run $ID"
  exit 0
fi

echo "DISPATCHED $WORKFLOW on $REF, and no run id appeared within 60 seconds, so the id is not known here. The dispatch was accepted by the API; look for it rather than dispatching again."
exit 0
