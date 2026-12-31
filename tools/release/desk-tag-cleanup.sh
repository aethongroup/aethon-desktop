#!/usr/bin/env bash
# desk-tag-cleanup.sh - a tag whose run published nothing must not survive, and the step must say which case it was.
#
# WHAT THIS REPLACED. The 584 workflow had the rule inline as a two-way test: `gh release view "$TAG"` succeeded,
# therefore a release exists, therefore the tag stays. Measured 2026-12-31: cortex-desktop-v5.162.45 survived a
# run that published nothing, because `gh release view` SUCCEEDS FOR A DRAFT. The draft published nothing, so the
# tag had no release behind it - an invisible thing that reads as a version, and a retry meets it. The step's log
# said "release exists, so its tag stays", which was true and was the wrong sentence.
#
# The other half of the same defect: when the read itself failed (no GH_TOKEN, or a token that cannot see drafts)
# the old step fell through to "no tag $TAG to delete" and exited 0. A gate that goes quiet when it cannot look
# is indistinguishable from a gate that looked and found nothing, and it hides the next real problem.
#
# So there are FOUR outcomes here, and every one of them says which it is:
#   published   the release exists and is not a draft: the tag stays, and this run cleans nothing
#   draft       the release exists and is a draft: it published nothing, so the draft and the tag both go
#   absent      no release of that name: the tag, if any, is deleted
#   unreadable  gh could not answer: exit 3, with the reason, because nothing was decided
#
# Usage:  desk-tag-cleanup.sh <tag> --repo OWNER/NAME
# Needs:  GH_TOKEN in the environment.
# Exit:   0 cleaned or nothing to clean, 3 could not look, 2 usage.
set -uo pipefail

TAG="${1:-}"
[ -n "$TAG" ] || { echo "usage: desk-tag-cleanup.sh <tag> --repo OWNER/NAME" >&2; exit 2; }
shift || true
REPO=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="${2:-}"; shift 2 ;;
    *) echo "usage: desk-tag-cleanup.sh <tag> --repo OWNER/NAME" >&2; exit 2 ;;
  esac
done
[ -n "$REPO" ] || { echo "usage: desk-tag-cleanup.sh <tag> --repo OWNER/NAME" >&2; exit 2; }
[ -n "${GH_TOKEN:-}" ] || { echo "COULD-NOT-RUN: no GH_TOKEN in the environment, so whether this tag has a release behind it was not measured and nothing was deleted"; exit 3; }

err=$(mktemp)
trap 'rm -f "$err"' EXIT

if out=$(gh release view "$TAG" --repo "$REPO" --json isDraft 2>"$err"); then
  case "$out" in
    *'"isDraft":true'*)
      # release-mutation: draft - a draft published nothing, so it and its tag both go
      gh release delete "$TAG" --repo "$REPO" --yes >/dev/null 2>>"$err" \
        || { echo "COULD-NOT-RUN: release $TAG is a draft and could not be deleted: $(head -1 "$err")"; exit 3; }
      echo "deleted the draft release $TAG: this run published nothing"
      ;;
    *'"isDraft":false'*)
      echo "release $TAG is published, so its tag stays: nothing to clean up"
      exit 0
      ;;
    *)
      echo "COULD-NOT-RUN: gh answered for $TAG but the answer names no isDraft, so whether it published is unknown: $(printf '%s' "$out" | head -c 200)"
      exit 3
      ;;
  esac
elif grep -qi 'not found' "$err"; then
  echo "no release named $TAG: this run published nothing"
else
  echo "COULD-NOT-RUN: could not read release $TAG: $(head -1 "$err")"
  exit 3
fi

if gh api "repos/$REPO/git/ref/tags/$TAG" >/dev/null 2>>"$err"; then
  # release-mutation: orphan-tag - the release read above says no published release of that name exists
  gh api --method DELETE "repos/$REPO/git/refs/tags/$TAG" >/dev/null 2>>"$err" \
    || { echo "COULD-NOT-RUN: tag $TAG could not be deleted: $(head -1 "$err")"; exit 3; }
  echo "deleted tag $TAG: no published release points at it"
else
  echo "no tag $TAG to delete"
fi
exit 0
