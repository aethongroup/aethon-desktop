#!/usr/bin/env bash
# The tree on disk is the commit that triggered this run, or this build is not evidence of anything.
#
# On 2026-12-11 the LUCID lane found run 48672252433, dispatched on cd96c973, that could have shipped a
# tree committed seconds later: its checkout took whatever main was when the job started. It happened to
# build the right tree. That is luck, not a property, and a report that says "run N on commit X" is only
# true if the run proves it built X.
#
# Pin the checkout (ref: ${{ github.sha }}) AND run this after it. The pin makes the tree right; this
# makes the run say so, so a reader does not have to trust the pin.
#
#   bash tools/ci/assert-tree-sha.sh            # asserts HEAD == GITHUB_SHA
#   bash tools/ci/assert-tree-sha.sh <sha>      # asserts HEAD == <sha>
#
# Exit 0 when they match and prints both; exit 3 COULD-NOT-RUN when either sha cannot be read (a build
# that cannot say which tree it built is not evidence); exit 1 when they differ, naming both.
set -uo pipefail

want="${1:-${GITHUB_SHA:-}}"
[ -n "$want" ] || { echo "COULD-NOT-RUN: no sha to compare against (pass one, or run under Actions where GITHUB_SHA is set), so which tree this is cannot be established"; exit 3; }
command -v git >/dev/null 2>&1 || { echo "COULD-NOT-RUN: git is not on PATH, so the tree's commit cannot be read"; exit 3; }
have=$(git rev-parse HEAD 2>/dev/null) || { echo "COULD-NOT-RUN: git rev-parse HEAD failed, so the tree's commit cannot be read"; exit 3; }
[ -n "$have" ] || { echo "COULD-NOT-RUN: HEAD is empty, so the tree's commit cannot be read"; exit 3; }
if [ "$have" != "$want" ]; then
  echo "FAIL: the tree on disk is $have and this run was created for $want - this build is not evidence about $want"
  exit 1
fi
echo "building $have, which is what the run record says"
