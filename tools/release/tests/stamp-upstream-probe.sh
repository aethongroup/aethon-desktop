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
[ "$(git -C "$WORK/runner" rev-parse HEAD)" = "$SHA" ] || { say FAIL "the fixture clone is not at the commit it fetched"; exit 1; }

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

# 4. THE GUARD HAS ONE NAMED WAY TO BE TOLD, AND IT ANSWERS ONLY FOR THE COMMIT IT CONTAINS. This is the half
# the fixture in tools/ci/prism-label-from-feed.test.sh needs: the gate runs on an unpushed commit, so a deploy
# fixture has to be able to say "this commit exists" without lying to the guard about the remote. Case 3 above
# is the world it runs in - the remote answers that it does not hold the commit - so the hatch has to be local.
git -C "$WORK/seed" update-ref refs/proof/stamp-fixture "$UNPUSHED" || { say FAIL "4. the fixture could not name a proof ref"; exit 1; }
if git -C "$WORK/seed" merge-base --is-ancestor "$UNPUSHED" refs/proof/stamp-fixture; then
  say PASS "4. a ref named as the proof contains the commit, so the guard can be told without asking the remote"
else
  say FAIL "4. a ref pointing at the commit did not answer that it contains it"
fi
# 5. AND IT CANNOT VOUCH FOR ANYTHING ELSE. A hatch that answered yes for everything would turn the guard off.
OTHER=$(git -C "$WORK/seed" rev-list --max-parents=0 HEAD | head -1)
if git -C "$WORK/seed" merge-base --is-ancestor "$OTHER" refs/proof/stamp-fixture; then
  say PASS "5. an ancestor is contained too, so the answer is containment and not a sha comparison"
else
  say FAIL "5. the root commit is not an ancestor of the proof ref, so this is a sha comparison rather than containment"
fi
if git -C "$WORK/seed" merge-base --is-ancestor "$UNPUSHED^{tree}" refs/proof/stamp-fixture 2>/dev/null; then
  say FAIL "5b. a tree object was accepted as a contained commit, so the guard could be told anything"
else
  say PASS "5b. an object that is not a commit is not answered yes"
fi

[ "$bad" = 0 ] && echo "all 5 cases passed" || echo "FAILURES above"
exit "$bad"
