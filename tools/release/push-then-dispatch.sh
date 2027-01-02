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
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of gh without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so nothing was proved here"; exit 3; }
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
# AN UNREADABLE REMOTE IS NOT "THE REMOTE DOES NOT HAVE THE COMMIT". The two used to leave by the same door, and
# the second one's sentence names a short sha it never read.
_remote_sha=$(git rev-parse "origin/$REF" 2>/dev/null)
[ -n "$_remote_sha" ] || { echo "COULD-NOT-RUN: origin/$REF could not be read, so whether the remote carries $HEAD_SHA was not measured and nothing was dispatched."; exit 3; }
if [ "$_remote_sha" != "$HEAD_SHA" ]; then
  echo "NOT DISPATCHED: origin/$REF is $(git rev-parse --short "origin/$REF") and HEAD is $(git rev-parse --short HEAD), so the remote does not carry what this dispatch would claim to test."
  exit 1
fi

# 3. dispatch, and name the run
if [ -n "$WHY" ]; then echo "dispatching $WF for $HEAD_SHA: $WHY"; fi
# ONE CALL, WITH THE INPUTS. This used to run `gh workflow run` and then a second API call carrying the
# inputs - so the first dispatch started a run with NO inputs and the second started another. Measured on
# 2026-12-17: run 50136768527 went out with inputs=none and could not have published anything, while the
# caller believed it had dispatched a publishing run. Inputs go through the API because `gh workflow run -f`
# takes one flag per input; the API takes them as one object, which is what this needs.
if [ "$INPUTS" = '{}' ]; then
  gh workflow run "$WF" --ref "$REF"
else
  gh api -X POST "repos/$REPO/actions/workflows/$WF/dispatches" --input - <<JSON >/dev/null
{"ref":"$REF","inputs":$INPUTS}
JSON
fi
sleep 5
RUN=$(gh run list --workflow "$WF" --limit 1 --json databaseId,headSha -q ".[0] | select(.headSha==\"$HEAD_SHA\") | .databaseId")
if [ -n "$RUN" ]; then echo "dispatched $WF for $HEAD_SHA: run $RUN"; else echo "dispatched $WF for $HEAD_SHA, but no run is visible yet"; fi
