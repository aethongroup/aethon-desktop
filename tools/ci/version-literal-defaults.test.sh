#!/usr/bin/env bash
# THE FIXTURE FOR check-version-literal-defaults.mjs, IN BOTH DIRECTIONS.
#
# It proves the rule refuses what it is for and passes what it must not touch: a proof-shaped workflow whose
# dispatch default is a version is caught and named; required-with-no-default passes; a per-release gate whose
# literal is its own subject passes; a workflow that reads no feed is out of the class; a named exception excuses
# its finding; an exception that matches nothing fails, so exceptions cannot rot; an exception with no reason fails.
# Then it runs the rule against this tree, which must be green - a rule that is red on its own tree is a rule that
# gets deleted.
set -euo pipefail
cd "$(dirname "$0")/../.."
node tools/ci/check-version-literal-defaults.mjs --self-test
if ! out=$(node tools/ci/check-version-literal-defaults.mjs 2>&1); then
  printf '%s\n' "$out" | tail -20
  echo "FAIL: the version-literal rule is red on this tree, so it would have to be deleted rather than fixed"
  exit 1
fi
printf '%s\n' "$out" | tail -1
echo "PASS: the version-literal rule refuses a version default on a proof-shaped workflow, carries a named exception with its reason, and is green on this tree"
