#!/usr/bin/env bash
# Push, and only dispatch if the push actually landed.
#
# Why this exists: on 2026-12-17 a push was rejected as non-fast-forward and the `&&` chain that followed it
# still ran the dispatch, because the commands were joined with a newline and not with `&&`. The run then packed
# the tree WITHOUT the fix it was dispatched to prove, and produced a payload known to be uninstallable. A
# dispatch that fires after its own push was rejected is a chain with no coupling, and the run looks exactly
# like one that was meant to happen.
#
# Usage:
#   push-then-dispatch.sh --workflow <file.yml> [--inputs '<json>'] [--ref main] [--message 'why']
# It exits non-zero without dispatching when the push fails, and prints the run id it started when it does not.
set -uo pipefail
WF=""; INPUTS='{}'; REF=main; WHY=""
while [ $# -gt 0 ]; do
  case "$1" in
    --workflow) WF="$2"; shift 2;;
    --inputs) INPUTS="$2"; shift 2;;
    --ref) REF="$2"; shift 2;;
    --message) WHY="$2"; shift 2;;
    *) echo "push-then-dispatch: unknown argument $1" >&2; exit 64;;
  esac
done
[ -n "$WF" ] || { echo "push-then-dispatch: --workflow is required" >&2; exit 64; }
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner 2>/dev/null) || { echo "COULD-NOT-RUN: the repository could not be read"; exit 3; }

# 1. the push, and its result is the gate for everything after it
if ! git push origin "HEAD:$REF"; then
  echo "NOT DISPATCHED: the push to $REF was refused, so the run would have packed a tree without the change it was dispatched to prove."
  exit 1
fi

# 2. the remote must actually carry this commit before anything is dispatched for it. A push that printed
#    success and a remote that does not have the commit are different facts, and only the second one matters.
HEAD_SHA=$(git rev-parse HEAD)
git fetch -q origin "$REF"
if [ "$(git rev-parse "origin/$REF")" != "$HEAD_SHA" ]; then
  echo "NOT DISPATCHED: origin/$REF is $(git rev-parse --short "origin/$REF") and HEAD is $(git rev-parse --short HEAD), so the remote does not carry what this dispatch would claim to test."
  exit 1
fi

# 3. dispatch, and name the run
if [ -n "$WHY" ]; then echo "dispatching $WF for $HEAD_SHA: $WHY"; fi
gh workflow run "$WF" --ref "$REF" --json >/dev/null 2>&1 || gh workflow run "$WF" --ref "$REF"
if [ "$INPUTS" != '{}' ]; then
  # inputs go through the API, because `gh workflow run -f` needs them one flag at a time
  gh api -X POST "repos/$REPO/actions/workflows/$WF/dispatches" -f "ref=$REF" -f "inputs=$INPUTS" >/dev/null
fi
sleep 5
RUN=$(gh run list --workflow "$WF" --limit 1 --json databaseId,headSha -q ".[0] | select(.headSha==\"$HEAD_SHA\") | .databaseId")
if [ -n "$RUN" ]; then echo "dispatched $WF for $HEAD_SHA: run $RUN"; else echo "dispatched $WF for $HEAD_SHA, but no run is visible yet"; fi
