#!/usr/bin/env bash
# The stamp rule's own fixture, run by run-rule-fixtures.sh at every push.
#
# Why here rather than only in CI: tools/release/web-tree-stamp.mjs opens by saying it is "that check, at the push" - the
# check that refuses a tree whose carriers disagree with its bytes - and until this file existed the only caller was a
# workflow, so a commit that broke a stamp was caught minutes later by CI rather than by the push that broke it. A header
# that claims a wiring the tree does not have is the fault PROVENANCE.md warns about: it stops the next person checking.
#
# The self-test carries the cases that make the rule a rule: carriers that agree with each other and disagree with the
# bytes must FAIL, and carriers that agree with the bytes must PASS. This file runs those cases; it does not re-implement
# them, because a second copy of a checker is a second thing to be wrong.
set -u
here=$(cd "$(dirname "$0")/../.." && pwd)
out=$(node "$here/tools/release/web-tree-stamp.mjs" --selftest 2>&1); rc=$?
if [ "$rc" -ne 0 ]; then
  echo "FAIL web-tree-stamp: its own self-test did not pass (exit $rc)"
  printf '%s\n' "$out" | tail -5
  exit 1
fi
if ! printf '%s\n' "$out" | grep -q '^PASS '; then
  echo "FAIL web-tree-stamp: the self-test exited 0 without printing a PASS line, so it proved nothing"
  exit 1
fi
n=$(printf '%s\n' "$out" | grep -c '^PASS ')
echo "PASS web-tree-stamp: $n self-test case(s), including carriers that agree with each other and disagree with the bytes"
