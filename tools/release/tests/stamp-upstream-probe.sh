#!/bin/sh
# How the stamper decides whether the commit it is about to write into a tree exists for a reader.
#
# The defect: tools/release/stamp-build.mjs asked `git branch -r --contains <sha>` and, when that was empty,
# fetched the commit and asked the same question again. On a runner neither question can be answered: an
# actions/checkout by sha fetches one commit and creates no remote-tracking branch at all, so the first answer
# is empty for every commit, and re-fetching a commit the clone already has creates no ref either, so the
# second answer is empty too. Measured 2026-12-15 on PRISM site deploy 49592149948: the job had just fetched
# 51c67298 from origin by sha, and the stamper called it unmeasured (exit 3) and the deploy stopped.
#
# The guard now asks the remote for that exact commit and reads the answer. This fixture proves the three git
# facts that method rests on, because each one is what the guard would otherwise get wrong:
#   1. a sha checkout has no remote-tracking branch, so `branch -r --contains` is empty even for a good commit
#   2. `fetch <remote> <sha>` exits 0 when the remote holds that commit, even when the clone already has it
#   3. `fetch <remote> <sha>` exits non-zero, saying "not our ref", when the remote does not
set -u
cd "$(dirname "$0")/../../.." || exit 1
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
bad=0
say() { printf '%s %s\n' "$1" "$2"; [ "$1" = FAIL ] && bad=1; return 0; }

git init -q --bare "$WORK/remote.git" || exit 1
git clone -q "$WORK/remote.git" "$WORK/seed" || exit 1
(
  cd "$WORK/seed" || exit 1
  git config user.email fixture@example.invalid
  git config user.name fixture
  printf 'one\n' > a.txt && git add a.txt && git commit -qm one
  printf 'two\n' > a.txt && git add a.txt && git commit -qm two
) || exit 1
SHA=$(git -C "$WORK/seed" rev-parse HEAD)
git -C "$WORK/seed" push -q origin HEAD:main || exit 1

# A runner-shaped clone: one commit by sha, fetched from origin, no branch fetched.
git init -q "$WORK/runner" || exit 1
git -C "$WORK/runner" fetch -q --no-tags --depth=1 "$WORK/remote.git" "$SHA" || exit 1
git -C "$WORK/runner" checkout -q FETCH_HEAD || exit 1
[ "$(git -C "$WORK/runner" rev-parse HEAD)" = "$SHA" ] || { say FAIL "the fixture clone is not at the commit it fetched"; exit 1; }  # empty-read-ok: a self-test fixture whose expected value is the literal on the right, so an empty answer fails the case and the case says what it read

out=$(git -C "$WORK/runner" branch -r --contains "$SHA" 2>&1)
[ -z "$out" ] && say PASS "1. a sha checkout has no remote-tracking branch, so the old question is unanswerable there" \
              || say FAIL "1. the fixture clone does have a remote-tracking branch: $out"

if git -C "$WORK/runner" fetch -q --no-tags --depth=1 "$WORK/remote.git" "$SHA" 2>"$WORK/err1"; then
  say PASS "2. fetching a commit the remote holds exits 0"
else
  say FAIL "2. fetching a commit the remote holds failed: $(cat "$WORK/err1")"
fi

(
  cd "$WORK/seed" || exit 1
  printf 'three\n' > a.txt && git commit -qam three
) || exit 1
UNPUSHED=$(git -C "$WORK/seed" rev-parse HEAD)
if git -C "$WORK/runner" fetch -q --no-tags --depth=1 "$WORK/remote.git" "$UNPUSHED" 2>"$WORK/err2"; then
  say FAIL "3. fetching a commit the remote does not hold exited 0, so the guard could not tell absent from present"
else
  if grep -qiE "not our ref|couldn't find remote ref|could not find remote ref" "$WORK/err2"; then
    say PASS "3. fetching a commit the remote does not hold fails and says so: $(head -1 "$WORK/err2")"
  else
    say FAIL "3. the fetch failed but did not say the remote lacks the commit: $(head -1 "$WORK/err2")"
  fi
fi

[ "$bad" = 0 ] && echo "all 3 cases passed" || echo "FAILURES above"
exit "$bad"
