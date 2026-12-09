#!/bin/sh
# One check, called from two places: a push, and the default branch's CI. The same file, so the guard
# that protects my pushes and the guard that protects main cannot drift apart.
#
# On 9 Dec two commits reached aethon-desktop main with unresolved conflict markers in a Python file -
# the first from a merge, the second from a "resolution" that kept both sides and the markers as well.
# A file with markers is valid text, so nothing complained until a workflow called it and died on a
# SyntaxError, and the failure looked like infrastructure rather than a file nobody opened.
#
#   sh tools/ci/tree-check.sh [DIR]     DIR defaults to the repo this script lives in
#
# It refuses markers in any tracked source, compiles every tracked Python file, and runs the site gate's
# self-test when this tree carries one. It writes no byte into the tree: the repo tracks a few .pyc
# files, so the compile cache is redirected.
set -e
DIR=${1:-$(cd "$(dirname "$0")/../.." && pwd)}
cd "$DIR"
if git grep -n -E '^(<<<<<<< |>>>>>>> )' -- '*.py' '*.js' '*.mjs' '*.yml' '*.yaml' '*.sh' '*.md'; then
    echo "tree-check: merge markers are in a tracked file of $DIR"
    exit 1
fi
if [ -n "$(git ls-files '*.py')" ]; then
    git ls-files -z '*.py' | xargs -0 -n1 env PYTHONPYCACHEPREFIX=/tmp/pycache python3 -m py_compile
fi
echo "tree-check: no markers in $DIR, and every tracked python file parses"
if [ -f tools/site-gate-selftest.py ]; then
    if ! python3 tools/site-gate-selftest.py > /tmp/site-gate-selftest.log 2>&1; then
        tail -20 /tmp/site-gate-selftest.log
        exit 1
    fi
    echo "tree-check: the site gate self-test is green"
fi
