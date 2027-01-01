#!/usr/bin/env bash
# PROVE THE TOKEN CAN READ THE RELEASE BEFORE ANYTHING IS UPLOADED TO IT.
#
# The step this guards was fixed once already: it shelled out to gh with no GH_TOKEN in its env and refused in
# two seconds on a package that had already built (run 52951564872). Setting the variable is only half the fix.
# A token that is present and cannot read the release is the same defect wearing a green tick - the upload goes
# up unverified and the read-back afterwards has nothing to look with.
#
# GitHub answers 404 BOTH for a release that is not there AND for one the token cannot see, so a bare 404 here
# would report the wrong cause. This checks the repository first: if the repository reads back, the release is
# either absent or hidden behind a token with no releases permission, and the run says exactly that instead of
# picking one. If the repository does not read back either, the token cannot see the repo at all and that is a
# plain defect.
#
#   0  the token read the release
#   1  the token cannot see the repository - a defect, not a state
#   3  could not tell: the repository reads back, the release answers 404 (absent, or invisible to this token)
#   4  the token is not allowed to read the release (401/403)
usage() { echo "usage: desk-release-read.sh <tag> --repo <owner/repo>"; }

tag="${1:-}"
shift || true
repo=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) repo="${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "FAIL: unknown argument $1"; usage; exit 1 ;;
  esac
done
test -n "$tag" || { echo "FAIL: no tag given, so there is nothing to prove the token can read"; usage; exit 1; }
test -n "$repo" || { echo "FAIL: no --repo given, so there is no repository to read the release from"; usage; exit 1; }

err="$(mktemp)"
trap 'rm -f "$err"' EXIT

if gh release view "$tag" --repo "$repo" --json tagName >/dev/null 2>"$err"; then
  echo "PASS: the token read $tag on $repo"
  exit 0
fi

first="$(head -1 "$err")"
code="$(printf '%s' "$first" | grep -oE 'HTTP [0-9]{3}' | head -1 | cut -d' ' -f2)"

case "$code" in
  401|403)
    echo "FAIL: the token in GH_TOKEN is not allowed to read $tag on $repo ($first). It is set, and it cannot do the job this step exists for."
    exit 4
    ;;
  404)
    if gh api "repos/$repo" --jq .full_name >/dev/null 2>&1; then
      echo "COULD-NOT-RUN: $tag answers 404 on $repo while the repository itself reads back, so either no release exists for that tag or this token cannot see releases here - GitHub answers 404 for both and this check will not guess which. Nothing was uploaded."
      exit 3
    fi
    echo "FAIL: the token in GH_TOKEN cannot see $repo at all (404 on both the release and the repository), so it is not a token this release can be published with."
    exit 1
    ;;
  *)
    echo "COULD-NOT-RUN: could not read $tag on $repo: ${first:-gh gave no message}"
    exit 3
    ;;
esac
