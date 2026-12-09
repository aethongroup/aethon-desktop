#!/bin/sh
# What has to pass after a rebase and before a push, not before the commit.
#
# Twice on 9 Dec a rebase pulled another agent's conflict markers into a working tree that had just
# passed its tests, and the push went out on the strength of the run before the rebase: the file on
# main could not parse and every gate that called it died on a SyntaxError. Run this last, in the same
# command as the push.
set -e
cd "$(dirname "$0")/../.."
if git grep -n -E '^(<<<<<<< |>>>>>>> )' -- '*.py' '*.js' '*.mjs' '*.yml' '*.yaml' '*.md'; then
    echo "prepush: merge markers are in a tracked file"; exit 1
fi
git ls-files -z '*.py' | xargs -0 -n1 env PYTHONPYCACHEPREFIX=/tmp/pycache python3 -m py_compile
if ! python3 tools/site-gate-selftest.py > /tmp/site-gate-selftest.log 2>&1; then
    tail -20 /tmp/site-gate-selftest.log; exit 1
fi
echo "prepush: no markers, every tracked python file parses, the site gate self-test is green"
