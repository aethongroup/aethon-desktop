#!/usr/bin/env bash
# The fold's sentence, proved against the three states it was built to tell apart.
#
# Why: on 2026-12-22 the fold printed "pending refs older than 5 minutes: aethon-eon(10361s) alhayat-room(3871s)
# almahdy-store(6034s) orion-2t5(6136s) prism-axd(7582s)" and it read as five surfaces waiting hours for someone.
# It meant their refs had nothing new to fold and had last changed at 23:30Z - the normal state of a surface that
# has not deployed since. The state that IS a problem, a ref carrying no record file, was inside the same word.
#
# This builds a throwaway repository with one ref of each kind and runs the real script against it:
#   records/aaaa-own     carries a line main does not have      -> folded, named with the count
#   records/bbbb-done    carries only a line main already has   -> already folded, counted and NOT named
#   records/cccc-nofile  exists and carries no record file      -> named as the problem it is
# Exit 0 when the sentence says all three correctly, 1 when it does not, 3 when the fixture could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
SCRIPT="$HERE/fold-records.sh"
[ -r "$SCRIPT" ] || { echo "COULD-NOT-RUN: $SCRIPT is not readable"; exit 3; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cd "$TMP" || exit 3
git init -q --bare origin.git || { echo "COULD-NOT-RUN: could not create a bare origin"; exit 3; }
git clone -q origin.git work 2>/dev/null || { echo "COULD-NOT-RUN: could not clone the fixture origin"; exit 3; }
cd work || exit 3
mkdir -p tools/ci
printf '{"line":"already-folded"}\n' > tools/ci/surface-deployments.jsonl
git add -A && git -c user.email=f@f -c user.name=f commit -qm base && git push -q origin HEAD:main || { echo "COULD-NOT-RUN: could not seed the fixture"; exit 3; }

# The three refs, as the fold sees them: refs/remotes/records/<surface>.
mkdir -p .git/refs/remotes/records
git update-ref refs/remotes/records/aaaa-own HEAD
printf '{"line":"already-folded"}\n{"line":"new-one"}\n' > tools/ci/surface-deployments.jsonl
git add -A && git -c user.email=f@f -c user.name=f commit -qm "own" && git update-ref refs/remotes/records/aaaa-own HEAD
git update-ref refs/remotes/records/bbbb-done HEAD
git update-ref refs/remotes/records/cccc-nofile HEAD
# A ref that carries no record file at all.
git rm -q tools/ci/surface-deployments.jsonl && git -c user.email=f@f -c user.name=f commit -qm "no file"
git update-ref refs/remotes/records/cccc-nofile HEAD

OUT=$(bash "$SCRIPT" --dry-run 2>&1)
echo "$OUT"
fail=0
echo "$OUT" | grep -q 'folded 1 line(s) from records/aaaa-own' || { echo "FAIL: the ref with a new line was not folded by name"; fail=1; }
echo "$OUT" | grep -q 'bbbb-done' && { echo "FAIL: a ref that is already folded was named - that is the defect this file exists for"; fail=1; }
echo "$OUT" | grep -q 'refs with no record file:.*cccc-nofile' || { echo "FAIL: a ref carrying no record file was not named"; fail=1; }
echo "$OUT" | grep -q 'refs whose lines are not on main after this fold: none' || { echo "FAIL: the stuck list did not read 'none' for a healthy fold"; fail=1; }

[ "$fail" = "0" ] && { echo "fold-records: PASS (3 states told apart: folded by name, already-folded silent, no-file named)"; exit 0; }
exit 1
