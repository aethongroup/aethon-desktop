#!/usr/bin/env bash
# push.sh refuses to gate a tree with uncommitted changes to tracked files, and names them.
#
# The fault, measured 2026-12-25: the gate's receipt is keyed by the tree's sha, and the tree's sha comes from the
# index, so an unstaged edit is invisible to it. A lane gated a dirty tree, got a green receipt for a tree that was
# not its commit, and in the same window a kill landed while the lane's files were stashed - the working copy came
# back empty and the work sat in a stash nobody popped. The refusal is the cheap half of that: the script stops
# before it measures anything and says which paths are dirty.
#
# Three cases, because a check that refuses everything would pass a fixture that only plants dirt:
#   dirty-unstaged  an edited tracked file -> exit 1, the file named
#   dirty-staged    a staged, uncommitted edit -> exit 1, the file named
#   clean           a clean tree -> NOT the refusal; the gate itself starts (and is stopped at once by the budget)
#
#   bash tests/push-dirty-tree-refusal.sh     exit 0 = all three behaved
#   PUSH_SH=<older push.sh> bash tests/push-dirty-tree-refusal.sh   the two refusals must fail, which is how the
#                                                                   fixture is known to measure the change
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SRC="${PUSH_SH:-$ROOT/tools/ci/push.sh}"
fails=0; cases=0
pass() { echo "PASS $1"; cases=$((cases + 1)); }
fail() { echo "FAIL $1 :: $2"; fails=$((fails + 1)); cases=$((cases + 1)); }
[ -f "$SRC" ] || { echo "FAIL: $SRC is missing, so this fixture cannot check anything"; exit 1; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git init -q --bare -b main "$tmp/remote.git"

# A clone with one commit on main, tracking the bare remote, and the real script in it.
git init -q -b main "$tmp/w"
cd "$tmp/w" || exit 1
git config user.email f@example.com; git config user.name f
mkdir -p tools/ci
cp "$SRC" tools/ci/push.sh
printf 'one\n' > tracked.txt
git add -A; git commit -qm "one"
git remote add origin "$tmp/remote.git"; git push -q origin main
git branch -q --set-upstream-to=origin/main main

run() { GATE_STAGE_BUDGET=1 timeout 60 bash tools/ci/push.sh gate origin main 2>&1; }

# 1. an unstaged edit
printf 'two\n' >> tracked.txt
out=$(run); code=$?
case "$out" in
  *"uncommitted changes to tracked files"*"tracked.txt"*) [ "$code" -eq 1 ] && pass "dirty-unstaged refuses and names the file" || fail "dirty-unstaged" "exit $code, wanted 1" ;;
  *) fail "dirty-unstaged" "the refusal did not fire: $out" ;;
esac

# 2. a staged, uncommitted edit
git add tracked.txt
out=$(run); code=$?
case "$out" in
  *"uncommitted changes to tracked files"*"tracked.txt"*) [ "$code" -eq 1 ] && pass "dirty-staged refuses and names the file" || fail "dirty-staged" "exit $code, wanted 1" ;;
  *) fail "dirty-staged" "the refusal did not fire: $out" ;;
esac

# 3. a clean tree gets past the refusal - so the refusal is a refusal and not a wall. The throwaway clone carries no
#    gate machinery, so the gate itself stops on a missing script; what this case asserts is that the DIRTY refusal is
#    absent and the script reached the gate, which is the only thing this fixture is about.
git checkout -q -- tracked.txt; git reset -q --hard HEAD
out=$(run); code=$?
case "$out" in
  *"uncommitted changes to tracked files"*) fail "clean" "a clean tree was refused: $out" ;;
  *"pre-push consistency gate"*) pass "clean tree reaches the gate instead of being refused (exit $code)" ;;
  *) fail "clean" "the script neither refused nor reached the gate: $out" ;;
esac

echo "---"
if [ "$fails" -ne 0 ]; then echo "$fails of $cases case(s) failed"; exit 1; fi
echo "all $cases cases behaved: two refusals fired and named their file, a clean tree was let through"
