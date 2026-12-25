#!/usr/bin/env bash
# A receipt may be reused across a rebase ONLY when the patch id is identical, and must be void otherwise.
#
# The fault, measured 2026-12-25: push.sh keys its receipt by the tree's sha, a rebase changes the tree by exactly what
# the base gained, and main takes a commit every minute or two - so four pushes in a row were gated (44 rules, ~5.5
# minutes each) and refused, with nothing wrong with any of them. The receipt names the base and commit it measured,
# so the diff can be reproduced: `git diff base commit | git patch-id`. Same id, the receipt answers; different id,
# the gate runs.
#
# Two cases, because a reuse that accepts anything is worse than no reuse:
#   same-patch      the branch is rebased onto a moved main, the diff is unchanged -> the receipt is reused and the push goes
#   changed-patch   one line is added to the same commit -> the receipt is void and the push refuses
#
#   bash tests/push-receipt-reuse-across-rebase.sh     exit 0 = both behaved
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SRC="$ROOT/tools/ci/push.sh"
fails=0; cases=0
pass() { echo "PASS $1"; cases=$((cases + 1)); }
fail() { echo "FAIL $1 :: $2"; fails=$((fails + 1)); cases=$((cases + 1)); }
[ -f "$SRC" ] || { echo "FAIL: $SRC is missing"; exit 1; }

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
git init -q --bare -b main "$tmp/remote.git"
git clone -q "$tmp/remote.git" "$tmp/seed" 2>/dev/null
cd "$tmp/seed" || exit 1
git config user.email f@example.com; git config user.name f
mkdir -p tools/ci
cp "$SRC" tools/ci/push.sh
printf 'base\n' > f.txt; git add -A; git commit -qm base; git push -q origin main
git clone -q "$tmp/remote.git" "$tmp/work" 2>/dev/null
cd "$tmp/work" || exit 1
git config user.email f@example.com; git config user.name f
mkdir -p .git/gate-receipts

# the change, and a receipt that claims the gate measured it on the base it was written on
printf 'change\n' >> f.txt; git add -A; git commit -qm "the change"
BASE=$(git rev-parse HEAD~1); CHANGE=$(git rev-parse HEAD); TREE=$(git rev-parse 'HEAD^{tree}')
python3 - "$PWD/.git/gate-receipts/$TREE.json" "$BASE" "$CHANGE" <<'PY'
import json,sys
json.dump({"at":"2026-12-25T00:00:00Z","base":sys.argv[2],"commit":sys.argv[3],"ran":44,"verdict":"pass","rules":[]},open(sys.argv[1],"w"))
PY

# main moves: another commit lands on the remote, so the local branch must rebase onto a tree it never gated
cd "$tmp/seed" || exit 1
printf 'theirs\n' > g.txt; git add -A; git commit -qm theirs; git push -q origin main

cd "$tmp/work" || exit 1
git fetch -q origin main
git rebase -q origin/main
NEWTREE=$(git rev-parse 'HEAD^{tree}')
[ "$NEWTREE" != "$TREE" ] || fail "setup" "the rebase did not move the tree, so this fixture proves nothing"

# 1. same patch, new base
out=$(timeout 60 bash tools/ci/push.sh push origin main 2>&1); rc=$?
case "$out" in
  *"Reusing"*) pass "same-patch: the receipt is reused after a rebase and the push proceeds (exit $rc)" ;;
  *) fail "same-patch" "the receipt was not reused: $(printf '%s' "$out" | tail -3)" ;;
esac
git ls-remote --exit-code origin main >/dev/null 2>&1 && PUSHED=$(git ls-remote origin main | cut -f1) || PUSHED=""
[ "$PUSHED" = "$(git rev-parse HEAD)" ] && pass "same-patch: the commit is on the remote" || fail "same-patch" "the remote is at ${PUSHED:-nothing}, not the commit"

# 2. one changed line voids it
printf 'extra\n' >> f.txt; git add -A; git commit -q --amend --no-edit
out=$(timeout 60 bash tools/ci/push.sh push origin main 2>&1); rc=$?
case "$out" in
  *"no gate receipt for this tree"*) pass "changed-patch: the receipt is void and the push refuses (exit $rc)" ;;
  *"Reusing"*) fail "changed-patch" "a changed diff reused a receipt: $out" ;;
  *) fail "changed-patch" "expected the refusal, got: $(printf '%s' "$out" | tail -3)" ;;
esac

echo "---"
[ "$fails" -eq 0 ] || { echo "$fails of $cases case(s) failed"; exit 1; }
echo "all $cases cases behaved: a moved base keeps its receipt, a changed line loses it"
