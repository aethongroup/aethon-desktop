#!/usr/bin/env bash
# push.sh - the push that cannot skip the gates.
#
# Why: the hooks exist and they work, but they only run where git runs hooks. A sandbox or CI shell that
# sets core.hooksPath=/dev/null runs none of them, and install-pre-push-hook.sh correctly refuses to install
# a hook that can never fire - which leaves the lane with a clean-looking `git push` and no check at all.
# That is how a pin bump moved five site trees on 2026-12-19 and reached main without a single restamp,
# turning eight workflows red.
#
#   bash tools/ci/push.sh                     # gate, then push the current branch to its upstream
#   bash tools/ci/push.sh origin main         # gate, then push HEAD to origin main
#   bash tools/ci/push.sh --no-gate ...       # skip the gate - and say why, because a skipped gate is a
#                                             # gate nobody ran
#
# The gate is the same script the pre-push hook runs, so this is not a second rule: it is the same rule with
# a trigger that does not depend on the clone's hook configuration.
set -uo pipefail
ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "FAIL: not in a git clone"; exit 1; }
cd "$ROOT" || exit 1

if [ "${1:-}" = "--no-gate" ]; then
  shift
  echo "push.sh: the gate was skipped on purpose; the fleet will find out instead"
else
  echo "push.sh: running the pre-push consistency gate first"
  bash tools/ci/pre-push-consistency.sh --changed || { echo "push.sh: refused - the gate failed above, so nothing was pushed"; exit 1; }
fi

if [ "$#" -gt 0 ]; then
  exec git push "$@"
fi
exec git push
