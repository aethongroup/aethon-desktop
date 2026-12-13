#!/usr/bin/env bash
# setup-clone.sh - the one command a new clone runs before it changes anything.
#
# Why a script and not a line in a document. The hooks that catch a tree which cannot name its own build are
# installed per clone, and a lane that never installs them falls back to the push-time gate: the same
# checks, but after the push instead of before it, and a red on main that somebody else has to read. A step
# a person has to remember from a document is a step half the clones skip. So the step lives here, and the
# README points at this file as the first thing to run.
#
# What it does: installs the pre-commit hook (re-stamp a web tree in the commit that moved its bytes) and
# the pre-push hook (the cheap consistency gates), then says what it found. It writes nothing outside this
# clone's hooks directory.
#
#   bash tools/ci/setup-clone.sh            install, then report
#   bash tools/ci/setup-clone.sh --check    report only, change nothing
#
# Exit 0 the hooks are in place; 3 they could not be installed here and why (a sandbox that runs git with
# hooks disabled is the common case, and it is not a defect in the clone); 1 something is missing that a
# lane needs before it starts.
set -uo pipefail
CHECK_ONLY=0
[ "${1:-}" = "--check" ] && CHECK_ONLY=1
ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "FAIL: this is not a git clone, so there is nothing to set up"; exit 1; }
cd "$ROOT" || { echo "FAIL: cannot enter $ROOT"; exit 1; }

missing=0
for t in git node python3 bash; do
  if command -v "$t" >/dev/null 2>&1; then
    printf 'ok    %-8s %s\n' "$t" "$(command -v "$t")"
  else
    printf 'MISSING %-6s the gates call it\n' "$t"
    missing=1
  fi
done
[ "$missing" = 0 ] || { echo "FAIL: install what is missing above, then run this again"; exit 1; }

echo "node $(node --version), python $(python3 --version 2>&1 | awk '{print $2}')"

if [ "$CHECK_ONLY" = 1 ]; then
  bash tools/ci/install-pre-push-hook.sh --status
  exit $?
fi

if bash tools/ci/install-pre-push-hook.sh; then
  echo
  echo "setup: done. Every commit from this clone re-stamps a moved web tree; every push runs the cheap gates."
  exit 0
fi

# The installer refuses, with its own reason, when git here runs no hooks at all. That is worth saying
# plainly rather than as a failure of the clone: the work is still safe, the check just happens later.
cat <<'NOTE'

setup: the hooks could not be installed in this clone, and the reason is printed above.
  The checks still exist - they run in CI on the push - but nothing runs before it here.
  Run them by hand before you push:
    bash tools/ci/pre-push-consistency.sh        the same gates the pre-push hook would run
    node tools/release/restamp-stale-trees.mjs   re-stamp a web tree whose bytes moved
NOTE
exit 3
