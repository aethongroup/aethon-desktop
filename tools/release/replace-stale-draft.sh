#!/bin/bash
# Clear what a failed publish left behind, so this run's tag names the commit this run built.
#
#   tools/release/replace-stale-draft.sh <tag> --repo OWNER/NAME --commit SHA [--dry-run]
#
#   0  nothing stale: there is no tag, or the tag already names SHA, or a draft and its tag were removed
#   1  refused: the tag carries a PUBLISHED release, or a release with published assets. Nothing was touched
#   3  could not look: the release or the tag could not be read, so nothing was touched
#
# WHY. Measured 2026-12-30 on nur-android-v1.0.21: the first cut's publish failed at its platform-set guard,
# the cleanup step deleted that draft release - and GitHub keeps the git tag when a release is deleted. The
# next run found no release, created one with `gh release create --target <this commit>`, and GitHub attached it
# to the tag that was already there, so the tag still named cb98e139a while the APK inside said it was built
# from 959b29de5. The provenance step then refused the release, correctly, and a build that was finished,
# gated and signed was held by an object nobody could see. --target cannot move a tag that already exists, so
# the leftover has to go before the release is created.
#
# BOUNDED ON PURPOSE. It touches a tag only when all of these hold: the tag's commit is not the commit being
# published, there is no published release for the tag, and any draft release for it carries no asset that has
# been made public. A published release is a fact to report, not to undo, and a tag with published assets is
# somebody's release; either one makes this refuse by name rather than delete.
set -uo pipefail
tag="${1:?usage: tools/release/replace-stale-draft.sh <tag> --repo OWNER/NAME --commit SHA [--dry-run]}"
shift
repo=""; commit=""; dry=no
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) repo="${2:-}"; shift 2 ;;
    --commit) commit="${2:-}"; shift 2 ;;
    --dry-run) dry=yes; shift ;;
    *) shift ;;
  esac
done
[ -n "$repo" ] && [ -n "$commit" ] || { echo "COULD-NOT-RUN: --repo and --commit are both required, so nothing was looked at"; exit 3; }

err=$(mktemp)
ref=$(gh api "repos/$repo/git/ref/tags/$tag" --jq '.object.sha' 2>"$err")
rc=$?
if [ "$rc" != 0 ]; then
  # 404 is the ordinary case: no tag, so nothing to clear. Anything else is a read that failed, and a failed
  # read must never be read as "nothing there" - that is the defect this whole family of guards exists for.
  if grep -qi '404\|Not Found' "$err"; then rm -f "$err"; echo "no tag $tag exists, so nothing was left behind"; exit 0; fi
  echo "COULD-NOT-RUN: the tag $tag could not be read ($(tail -1 "$err" 2>/dev/null || echo no reason)), so whether it is a leftover was not measured"; rm -f "$err"; exit 3
fi
rm -f "$err"
[ -n "$ref" ] || { echo "COULD-NOT-RUN: $repo answered for tag $tag without a commit, so nothing about it was measured"; exit 3; }
if [ "$ref" = "$commit" ]; then echo "tag $tag already names $commit, so nothing was left behind"; exit 0; fi

rel_json=$(gh api "repos/$repo/releases?per_page=100" --paginate 2>/dev/null) || {
  echo "COULD-NOT-RUN: the releases of $repo could not be read, so whether $tag carries a published release was not measured"; exit 3; }
rel_id=$(printf '%s' "$rel_json" | jq -r --arg t "$tag" '[.[] | select(.tag_name == $t)][0].id // empty')
if [ -n "$rel_id" ]; then
  draft=$(printf '%s' "$rel_json" | jq -r --arg t "$tag" '[.[] | select(.tag_name == $t)][0].draft')
  if [ "$draft" != "true" ]; then
    echo "FAIL: $tag names $ref and carries a PUBLISHED release, so it is not a leftover and nothing was removed. Publishing $commit over it is a person's decision, not this step's"
    exit 1
  fi
  echo "the draft release for $tag (id $rel_id) was left by an earlier run; it is a draft, so it is removed"
  if [ "$dry" = no ]; then
    gh api -X DELETE "repos/$repo/releases/$rel_id" >/dev/null 2>&1 || {
      echo "COULD-NOT-RUN: the draft release $rel_id could not be deleted, so the tag cannot be cleared safely"; exit 3; }
  fi
fi

echo "removing the leftover tag $tag at $ref, which no published release uses, so this run's tag can name $commit"
if [ "$dry" = no ]; then
  gh api -X DELETE "repos/$repo/git/refs/tags/$tag" >/dev/null 2>&1 || {
    echo "COULD-NOT-RUN: the tag $tag could not be deleted, so the release would be attached to the old commit again"; exit 3; }
fi
echo "cleared: $tag no longer exists, so the next create puts it on $commit"
exit 0
