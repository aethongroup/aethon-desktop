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
# AND DELETING A RELEASE DOES NOT DELETE ITS TAG. Measured 2027-01-01: a draft release was deleted with the API's
# 204, the tag ref stayed at the old commit, the next leg refused to create a tag that "already points at d011edc9
# ... and this run is building 05801fec", and the release re-created from that tag inherited its creation date and
# failed the freshness rule. So a cut that reuses a version must clear BOTH the release and the tag, and this script
# is what clears the tag.
#
# So there are FOUR outcomes here, and every one of them says which it is:
#   published   the release exists and is not a draft: the tag stays, and this run cleans nothing
#   draft       the release exists, is a draft, and carries no assets: this run published nothing and so did
#               every other leg, so the draft and the tag both go
#   filled      the release exists, is a draft, and carries assets from other legs: it stays, and this run says
#               how many it is leaving behind - a cleanup that deletes a shared object is not a cleanup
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
      # A DRAFT IS NOT THEREFORE EMPTY. Measured 2027-01-01: the cortex windows leg refused its own step and this
      # cleanup deleted cortex-desktop-v5.162.45 - the same draft the mac leg had just uploaded two dmgs to, in
      # the same cut. The draft belongs to the cut, not to the run: "this run published nothing" says nothing
      # about what the other legs put there, and a cleanup that reads it as "nothing is on it" destroys work
      # that succeeded. So the asset list is read before anything is deleted, and a draft carrying anything at
      # all stays, with a sentence naming how much it is holding.
      assets=$(gh release view "$TAG" --repo "$REPO" --json assets --jq '.assets|length' 2>"$err") \
        || { echo "COULD-NOT-RUN: release $TAG is a draft and its asset list could not be read, so whether other legs filled it was not measured: $(head -1 "$err")"; exit 3; }
      case "${assets:-}" in
        ''|*[!0-9]*)
          echo "COULD-NOT-RUN: release $TAG is a draft and its asset count read '${assets:-empty}', which is not a number, so whether other legs filled it was not measured and nothing was deleted"
          exit 3 ;;
      esac
      if [ "$assets" -gt 0 ]; then
        # release-mutation: none - the draft stays, and so does its tag
        echo "the draft $TAG carried $assets asset(s) from other legs, so it stays: this run published nothing, and deleting it would delete their uploads with it"
        exit 0
      fi
      # release-mutation: draft - an empty draft published nothing, so it and its tag both go
      gh release delete "$TAG" --repo "$REPO" --yes >/dev/null 2>>"$err" \
        || { echo "COULD-NOT-RUN: release $TAG is a draft and could not be deleted: $(head -1 "$err")"; exit 3; }
      echo "deleted the draft release $TAG: this run published nothing and the draft carried no assets"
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
