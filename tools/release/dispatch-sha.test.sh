#!/usr/bin/env bash
# THE COMMIT A RELEASE IS CUT FROM IS THE ONE THAT DEPLOYED THE BYTES, NOT WHATEVER HEAD HAS BECOME.
#
# The defect this fixture exists for, measured 2027-01-01 in prism-web-deploy run 53183888697: the promote job
# checked out 2a2242b3, deployed those bytes, made a deployment-record commit in the same working tree, and then
# read `git rev-parse HEAD` - so it dispatched prism-web-release at the record commit cd8aea34, which lives on
# refs/records/<surface> and not on a branch. The release could not fetch it, answered 422, and the site went live
# with no file behind it.
#
# So the world this fixture builds is that one: a remote with a commit, a clone of it, and a record commit made
# in the clone and pushed to a records ref instead of a branch. Then:
#   - the OLD question (`git rev-parse HEAD`, and `git cat-file -e` on the answer) says yes to a commit the
#     release cannot fetch, which is the defect, reproduced rather than described;
#   - tools/release/dispatch-sha.sh names the deployed commit when the environment names it, and refuses when the
#     only thing naming a commit is a HEAD that the repository will not hand back.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
pass=0; fail=0
ok() { echo "  ok   $1"; pass=$((pass+1)); }
no() { echo "  FAIL $1"; fail=$((fail+1)); }

T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
git init -q --bare "$T/remote.git"
git clone -q "$T/remote.git" "$T/work" 2>/dev/null
(
  cd "$T/work" || exit 1
  git -c user.email=t@t -c user.name=t commit -q --allow-empty -m 'the tree the deploy is of'
  git push -q origin HEAD:main
) || { echo "FAIL: could not build the fixture's remote"; exit 1; }
DEPLOYED=$(git -C "$T/work" rev-parse HEAD)

# THE RECORD COMMIT, made exactly the way commit-record.sh makes one: committed in the clone, pushed to a records
# ref, never to a branch.
(
  cd "$T/work" || exit 1
  printf '%s\n' '{"surface":"prism-axd","deployment_id":"dep-fixture"}' > record.txt
  git add record.txt
  git -c user.email=t@t -c user.name=t commit -q -m 'the deployment record'
  git push -q origin HEAD:refs/records/prism-axd
) || { echo "FAIL: could not make the record commit"; exit 1; }
RECORD=$(git -C "$T/work" rev-parse HEAD)
[ "$RECORD" != "$DEPLOYED" ] || { echo "FAIL: the fixture did not move HEAD, so it cannot reproduce the defect"; exit 1; }

# 1. THE DEFECT, REPRODUCED. This is what the old line did, and the old guard blessed it.
old_head=$(git -C "$T/work" rev-parse HEAD)
if [ "$old_head" = "$RECORD" ]; then
  ok "the old question (git rev-parse HEAD) names the record commit, not the deployed $DEPLOYED"
else
  no "the fixture is wrong: HEAD should be the record commit here"
fi
if git -C "$T/work" cat-file -e "${old_head}^{commit}" 2>/dev/null; then
  ok "the old guard (git cat-file -e) says yes to the record commit - which is the defect"
else
  no "the fixture is wrong: cat-file should pass on a locally-made commit"
fi
if git -C "$T/work" fetch --no-tags --depth=1 origin "$old_head" >/dev/null 2>&1; then
  ok "a fetch by sha also hands the record commit back, because it sits on refs/records/prism-axd - which is why asking the clone was never enough"
else
  no "the fixture is wrong: the record commit was pushed to refs/records, so a fetch should find it"
fi

# 2. THE FIX, BOTH WAYS. gh is played here the way the repository would answer: it has the deployed commit and
#    it has never heard of the record commit, which is exactly what run 53183888697's release was told (422).
mkdir -p "$T/bin"
cat > "$T/bin/gh" <<'GH'
#!/usr/bin/env bash
# the repository's answer, from a file the fixture writes: one sha per line that it HAS.
want="${2##*/}"
grep -qx "$want" "$GH_HAS" 2>/dev/null || { echo "gh: Not Found (HTTP 422)" >&2; exit 1; }
echo "$want"
GH
chmod +x "$T/bin/gh"
printf '%s\n' "$DEPLOYED" > "$T/has.txt"

out=$(cd "$T/work" && PATH="$T/bin:$PATH" GH_HAS="$T/has.txt" GITHUB_SHA="$DEPLOYED" bash "$repo/tools/release/dispatch-sha.sh" 2>&1); rc=$?
if [ "$rc" -eq 0 ] && [ "$out" = "$DEPLOYED" ]; then
  ok "dispatch-sha.sh names the deployed commit when the environment names it"
else
  no "dispatch-sha.sh answered '$out' (exit $rc) where the deployed commit $DEPLOYED was wanted"
fi
out=$(cd "$T/work" && PATH="$T/bin:$PATH" GH_HAS="$T/has.txt" env -u GITHUB_SHA bash "$repo/tools/release/dispatch-sha.sh" 2>&1); rc=$?
if [ "$rc" -ne 0 ] && printf '%s' "$out" | grep -q "has no commit"; then
  ok "dispatch-sha.sh refuses when the only commit on offer is one the repository has never heard of"
else
  no "dispatch-sha.sh answered '$out' (exit $rc) where a refusal was wanted"
fi

echo
if [ "$fail" -eq 0 ]; then
  echo "PASS: the release is cut from the commit that deployed the bytes, and the guard asks the repository"
  exit 0
fi
echo "FAIL: $fail of $((pass+fail)) case(s) did not behave"
exit 1
