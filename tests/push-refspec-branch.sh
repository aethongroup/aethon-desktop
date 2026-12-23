#!/usr/bin/env bash
# push.sh pushes the branch it is told to push, and refuses when that is not the branch you are on.
#
# The fault this guards, measured 2026-12-22: a lane committed on a side branch and ran `push.sh origin main`.
# The script pushed the clone's stale local `main` twice while the commit it had just written sat on the other
# branch. The remote refused both, so nothing wrong landed - but only the post-push API check stood between a
# stale sha and the words "PUSH CONFIRMED". A push aimed at a branch nobody is looking at is a push that can
# carry an older commit.
#
#   bash tests/push-refspec-branch.sh     exit 0 = the wrong-branch push is refused before anything is sent
set -uo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
SRC="$ROOT/tools/ci/push.sh"
fails=0
cases=0
pass() { echo "PASS $1"; cases=$((cases + 1)); }
fail() { echo "FAIL $1 :: $2"; fails=$((fails + 1)); cases=$((cases + 1)); }

[ -f "$SRC" ] || { echo "FAIL: $SRC is missing, so this fixture cannot check anything"; exit 1; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

git init -q --bare -b main "$tmp/remote.git"
git init -q -b main "$tmp/clone"
cd "$tmp/clone" || exit 1
git config user.email fixture@example.test
git config user.name fixture
mkdir -p tools/ci
cp "$SRC" tools/ci/push.sh
git remote add origin "$tmp/remote.git"
echo one > file.txt
git add -A && git commit -qm "base on main"
git push -q origin HEAD:main 2>/dev/null
git branch -q --set-upstream-to=origin/main main 2>/dev/null || true
# A commit on main, a side branch with its own work, and THEN main moves again so the two have diverged:
# the branch guard's job is that "push HEAD to main" cannot send a commit that does not contain origin/main.
echo two > file.txt && git add -A && git commit -qm "main moves"
git push -q origin main
git checkout -q -b side
echo three > file.txt && git add -A && git commit -qm "the work this lane wrote"
git checkout -q main
echo four > file.txt && git add -A && git commit -qm "main moves again, after the side branch was cut"
git push -q origin main
git checkout -q side
SIDE=$(git rev-parse HEAD)
MAIN=$(git rev-parse main)

out=$(GH_TOKEN= bash tools/ci/push.sh --no-gate --why 'fixture: nothing is meant to be pushed' origin main 2>&1); rc=$?
[ "$rc" = 2 ] || fail "refuses a push that is not a fast-forward" "pushing a commit that does not contain origin/main exited $rc, not 2: $out"
case "$out" in
  *REFUSED*'origin/main'*'does not contain'*) pass "a non-fast-forward push to main is refused, and the sentence names both" ;;
  *) fail "refuses a push that is not a fast-forward" "the refusal did not name origin/main and the commit that lacks it: $out" ;;
esac
case "$out" in
  *'never forces'*) pass "the refusal says this script will not force" ;;
  *) fail "refuses a push that is not a fast-forward" "the refusal does not say it will not force: $out" ;;
esac
REMOTE_MAIN=$(git --git-dir="$tmp/remote.git" rev-parse main)
[ "$REMOTE_MAIN" = "$MAIN" ] || fail "refuses the wrong branch" "the remote's main moved to $REMOTE_MAIN, so something was pushed after all"
[ "$SIDE" != "$MAIN" ] || fail "fixture" "the two branches are the same commit, so this fixture proves nothing"

# and HEAD:main is left alone: an explicit refspec says which commit is meant, so it must not be refused here
out=$(GH_TOKEN= bash tools/ci/push.sh --no-gate --why 'fixture: explicit refspec' origin HEAD:main 2>&1); rc=$?
case "$out" in
  *'you asked for'*) fail "explicit refspec is left alone" "HEAD:main was refused by the branch guard: $out" ;;
  *) pass "an explicit HEAD:main is not treated as a wrong-branch push" ;;
esac

# A SUITE THAT LOSES A CASE MUST NOT GO QUIETER. On 2026-12-22 a suite in site-datum went from 1 case
# to 0 in the same commit that broke the rule it guarded, and the guard read green. The count is written
# down here so deleting a case is a failure, not a quieter pass.
if [ "$cases" -ne 3 ]; then
  echo "FAIL case count :: $cases case(s) ran and 3 are written down - a case was removed or never ran"
  fails=$((fails + 1))
fi
if [ "$fails" = 0 ]; then echo "PASS: push.sh refuses a push that is not a fast-forward, names both commits, and leaves an explicit HEAD:main alone"; fi
exit "$fails"
