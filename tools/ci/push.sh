#!/usr/bin/env bash
# push.sh - the push that cannot skip the gates.
#
# Why: the hooks exist and they work, but they only run where git runs hooks. A sandbox or CI shell that
# sets core.hooksPath=/dev/null runs none of them, and install-pre-push-hook.sh correctly refuses to install
# a hook that can never fire - which leaves the lane with a clean-looking `git push` and no check at all.
# That is how a pin bump moved five site trees on 2026-12-19 and reached main without a single restamp,
# turning eight workflows red.
#
#   bash tools/ci/push.sh                          # gate, then push the current branch to its upstream
#   bash tools/ci/push.sh origin main              # gate, then push HEAD to origin main
#   bash tools/ci/push.sh --no-gate --why "..." ...  # skip the gate, and write down what that skipped
#
# The gate is the same script the pre-push hook runs, so this is not a second rule: it is the same rule with
# a trigger that does not depend on the clone's hook configuration.
#
# A BYPASS LEAVES A RECEIPT. --no-gate refuses to run without --why, runs the gate anyway to learn what it
# would have said, prints that, and records it on the pushed commit as a git note under refs/notes/gate-bypass,
# which this script pushes with the branch. A later reader of the commit can see what was skipped and why
# without a log server, and a bypass with a receipt is a judgement while a bypass without one is a habit.
set -uo pipefail
ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "FAIL: not in a git clone"; exit 1; }
cd "$ROOT" || exit 1

BYPASS_WHY=""
if [ "${1:-}" = "--no-gate" ]; then
  shift
  if [ "${1:-}" = "--why" ]; then BYPASS_WHY=${2:-}; shift 2 || true; fi
  if [ -z "$BYPASS_WHY" ]; then
    echo "FAIL: --no-gate needs --why \"<what you are bypassing and why>\"."
    echo "  A bypass with a receipt is a judgement; a bypass without one is a habit."
    echo "  Example: bash tools/ci/push.sh --no-gate --why 'generated-tree for prism is COULD-NOT-RUN on a clean main' origin main"
    exit 2
  fi
  echo "push.sh: the gate was skipped on purpose; the fleet will find out instead"
  echo "push.sh: reason: $BYPASS_WHY"
else
  echo "push.sh: running the pre-push consistency gate first"
  bash tools/ci/pre-push-consistency.sh --changed || { echo "push.sh: refused - the gate failed above, so nothing was pushed"; exit 1; }
fi

if [ -n "$BYPASS_WHY" ]; then
  # What was skipped, in the gate's own words. The gate is read-only, so running it here costs time and
  # changes nothing - and without it the receipt would say "bypassed" and not what for.
  # Only the FAILED rules, not the inherited ones: the summary lists both, and a receipt that names every
  # rule the push did not run would be a wall of text nobody reads. The failed block is the lines under
  # "RESULT: N ... failed ..." and stops at the first line that is not one of them.
  SKIPPED=$(bash tools/ci/pre-push-consistency.sh --changed 2>&1 \
    | awk '/^RESULT: .*failed/{f=1;next} f && /^  - /{sub(/^  - /,"");printf "%s;",$0;next} f{exit}' \
    | sed 's/;$//')
  [ -n "$SKIPPED" ] || SKIPPED="nothing: the gate reported no failing rule when it was bypassed"
  NOTE=$(printf 'gate bypassed at %s\ncommit: %s\nbranch: %s\nreason: %s\nrules the gate reported: %s' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(git rev-parse HEAD)" "$(git rev-parse --abbrev-ref HEAD)" "$BYPASS_WHY" "$SKIPPED")
  printf 'push.sh: bypass receipt:\n%s\n' "$NOTE"
  git notes --ref=gate-bypass add -f -m "$NOTE" HEAD \
    && echo "push.sh: recorded on refs/notes/gate-bypass for $(git rev-parse --short HEAD)"
fi

if [ "$#" -gt 0 ]; then
  git push "$@" || exit $?
else
  git push || exit $?
fi

# A PUSH IS NOT DONE UNTIL THE REMOTE SAYS THE SHA IS THERE. On 2026-12-20 four commits were believed
# landed because the command reporting them kept the gate's RESULT line and threw away the push's own
# refusal; a clone with corrupt objects had failed every one of them. `git log` on that clone then printed
# the commits as if they were main, because it was describing the local HEAD and not the server. So the
# push is now confirmed against the API, by SHA, before anything downstream is told it landed.
PUSHED_SHA=$(git rev-parse HEAD 2>/dev/null || true)
REMOTE_URL=$(git remote get-url "${1:-origin}" 2>/dev/null || true)
SLUG=$(printf '%s' "$REMOTE_URL" | sed -E 's#.*github\.com[:/]([^/]+/[^/]+?)(\.git)?$#\1#')
if [ -z "${GH_TOKEN:-}" ] || [ -z "$SLUG" ] || [ -z "$PUSHED_SHA" ]; then
  echo "push.sh: COULD-NOT-RUN: the push was not confirmed against the API (token ${GH_TOKEN:+set}${GH_TOKEN:-unset}, remote '${SLUG:-unknown}', sha '${PUSHED_SHA:-unknown}'). The push command itself exited 0; whether the remote carries it is unproved."
else
  CODE=$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $GH_TOKEN" "https://api.github.com/repos/$SLUG/commits/$PUSHED_SHA" || echo 000)
  if [ "$CODE" = "200" ]; then
    echo "PUSH CONFIRMED: $PUSHED_SHA is on $SLUG"
  else
    echo "FAIL: the push command exited 0 but $SLUG does not carry $PUSHED_SHA (the API answered $CODE). Nothing downstream may treat this commit as landed."
    exit 1
  fi
fi

if [ -n "$BYPASS_WHY" ]; then
  REMOTE=${1:-origin}
  git push "$REMOTE" refs/notes/gate-bypass 2>/dev/null \
    || echo "push.sh: WARNING: the bypass receipt is on this clone only - refs/notes/gate-bypass did not reach $REMOTE"
fi
