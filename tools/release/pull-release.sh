#!/usr/bin/env bash
# pull-release.sh <tag> - take a published release back down, and prove the tag went with it.
#
# Written because a release that turns out to be wrong has to be reversible by someone under pressure, and
# reconstructing the unwind at that moment is how a tag is left behind pointing at nothing. The proof runs a
# frame check before it publishes, and this is the other half: what to do if the frame comes back wrong.
#
# A tag that outlives its release is worse than either alone: it resolves, it is not a draft, and it promises a
# download that does not exist. So the tag's absence is confirmed by asking again, not assumed from the delete.
#
# WHY THIS IS DISPATCHED FROM main AND NOTHING ELSE. A release can only be cut from the default branch. Dispatch
# the same workflow from a temporary branch or tag and the job fails in about one second with zero steps, no
# runner and no log; the environment refuses it with
#   Branch "pin-..." is not allowed to deploy to signing due to environment protection rules
# Measured 2026-12-14 on three attempts (a sha, a tag, a branch) while trying to pin a publish to the commit the
# frames were taken from. So: pin the RECEIPT, not the ref - the release body carries the run id and the commit,
# and the proof ran in that same run. And read the shape of a red: one second, zero steps, no log is "never
# built", not "failed", and it is about the branch or the environment rather than the code.
set -uo pipefail

TAG="${1:-}"
REPO="${REPO:-aethongroup/aethon-desktop}"
[ -n "$TAG" ] || { echo "usage: pull-release.sh <tag>"; exit 2; }
: "${GH_TOKEN:?GH_TOKEN must be set - the release token, the one that can write a ref}"

if out=$(gh release view "$TAG" --repo "$REPO" 2>&1); then
  gh release delete "$TAG" --repo "$REPO" --yes --cleanup-tag || { echo "FAIL: the release $TAG could not be deleted"; exit 1; }
  echo "deleted release $TAG"
else
  case "$out" in
    *"release not found"*|*"HTTP 404"*|*"Not Found"*) echo "no release $TAG to delete" ;;
    *) echo "COULD-NOT-RUN: could not ask whether $TAG exists, so nothing was deleted: $(printf '%s' "$out" | head -1)"; exit 3 ;;
  esac
fi

if gh api "repos/$REPO/git/ref/tags/$TAG" >/dev/null 2>&1; then
  gh api --method DELETE "repos/$REPO/git/refs/tags/$TAG" >/dev/null || { echo "FAIL: tag $TAG exists and could not be deleted"; exit 1; }
  echo "deleted tag $TAG"
fi

if gh api "repos/$REPO/git/ref/tags/$TAG" >/dev/null 2>&1; then
  echo "FAIL: tag $TAG still resolves after the delete, so it would still promise a download"
  exit 1
fi
echo "PASS: $TAG is gone - no release, no tag, nothing left promising a download"
