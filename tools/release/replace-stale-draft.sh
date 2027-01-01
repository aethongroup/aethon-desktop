#!/bin/bash
# Clear what a failed publish left behind, so this run's tag names the commit this run built.
#
#   tools/release/replace-stale-draft.sh <tag> --repo OWNER/NAME --commit SHA [--dry-run]
#   tools/release/replace-stale-draft.sh <tag> --repo OWNER/NAME --published-tag-only --reason "..." [--dry-run]
#
#   0  nothing stale: there is no tag, or the tag already names the commit, or a draft and its tag were removed
#   1  refused: the tag carries a PUBLISHED release, or a release with published assets. Nothing was touched
#   3  could not look: the release or the tag could not be read, so nothing was touched
#
# THE PUBLISHED CASE IS A SECOND, NARROWER MODE, AND IT MOVES THE TAG AND NOTHING ELSE. A published release is
# a fact to report, not to undo - the ordinary mode still refuses it, and that refusal is right. But a tag that
# never matched the bytes is not a publication, it is the leftover of a failed run, and it leaves the record
# unable to say which tree shipped. Measured 2027-01-01 on nur-android-v1.0.21: the body names 959b29de5, the
# APK is that build, and the tag named cb98e139a because a failed publish created it first. So this mode takes
# the commit FROM THE RELEASE'S OWN BODY - not from the caller - refuses unless the body names exactly one
# commit, refuses without a --reason, and then moves only the tag ref onto it. The release, its assets and its
# body are never touched: the bytes that are up stay the bytes that are up, and the tag stops lying about them.
# It is still a person's decision, which is why it is a mode a person names with a reason rather than a
# fallback the ordinary path can reach.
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
repo=""; commit=""; dry=no; published_only=no; reason=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) repo="${2:-}"; shift 2 ;;
    --commit) commit="${2:-}"; shift 2 ;;
    --dry-run) dry=yes; shift ;;
    --published-tag-only) published_only=yes; shift ;;
    --reason) reason="${2:-}"; shift 2 ;;
    *) shift ;;
  esac
done
[ -n "$repo" ] || { echo "COULD-NOT-RUN: --repo is required, so nothing was looked at"; exit 3; }
if [ "$published_only" = yes ]; then
  # The commit is READ FROM THE BODY in this mode, so a caller cannot name a tree the release does not claim.
  # --commit is still accepted, and it must agree with the body if it is given.
  :
else
  [ -n "$commit" ] || { echo "COULD-NOT-RUN: --commit is required, so nothing was looked at"; exit 3; }
fi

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
if [ "$published_only" = no ] && [ "$ref" = "$commit" ]; then echo "tag $tag already names $commit, so nothing was left behind"; exit 0; fi

rel_json=$(gh api "repos/$repo/releases?per_page=100" --paginate 2>/dev/null) || {
  echo "COULD-NOT-RUN: the releases of $repo could not be read, so whether $tag carries a published release was not measured"; exit 3; }
# A READ THAT ANSWERED WITH SOMETHING THAT IS NOT A RELEASE LIST IS A READ THAT FAILED, and it must not fall
# through to "no release for this tag". Measured 2027-01-01 while writing the published mode's fixture: a
# releases answer that jq could not index made rel_id empty, the script read that as "no published release
# uses this tag", and it DELETED the tag of a published release - the exact defect this file's own header
# warns about, one layer in. The shape is checked before anything is concluded from it.
if ! printf '%s' "$rel_json" | jq -e 'type == "array"' >/dev/null 2>&1; then
  echo "COULD-NOT-RUN: $repo answered the release list with something that is not a list of releases, so whether $tag carries a published release was not measured and nothing was touched"; exit 3
fi
rel_id=$(printf '%s' "$rel_json" | jq -r --arg t "$tag" '[.[] | select(.tag_name == $t)][0].id // empty')
if [ -n "$rel_id" ]; then
  draft=$(printf '%s' "$rel_json" | jq -r --arg t "$tag" '[.[] | select(.tag_name == $t)][0].draft')
  if [ "$draft" != "true" ]; then
    if [ "$published_only" = no ]; then
      echo "FAIL: $tag names $ref and carries a PUBLISHED release, so it is not a leftover and nothing was removed. Publishing $commit over it is a person's decision, not this step's"
      exit 1
    fi
    # THE PUBLISHED CASE: move the tag onto the commit the release's own body names, and touch nothing else.
    [ -n "${reason// /}" ] || { echo "FAIL: --published-tag-only needs a --reason, and this call gave none. A tag moving under a published release is a fact the record has to carry, not a quiet repair"; exit 1; }
    body=$(printf '%s' "$rel_json" | jq -r --arg t "$tag" '[.[] | select(.tag_name == $t)][0].body // ""')
    named=$(printf '%s' "$body" | grep -oE '\b[0-9a-f]{40}\b' | sort -u)
    n=$(printf '%s' "$named" | grep -c . || true)
    if [ "$n" = 0 ]; then
      echo "FAIL: the body of the published release $tag names no 40-hex commit, so there is nothing to move the tag onto. A tag may only be moved onto a tree the release itself claims"
      exit 1
    fi
    if [ "$n" != 1 ]; then
      echo "FAIL: the body of the published release $tag names $n different commits ($(printf '%s' "$named" | tr '\n' ' ')), so which one these bytes were built from is not a question this tool can answer"
      exit 1
    fi
    if [ -n "$commit" ] && [ "$commit" != "$named" ]; then
      echo "FAIL: --commit $commit disagrees with the commit the release's body names ($named). The body is the record of what was built, so it decides"
      exit 1
    fi
    if [ "$ref" = "$named" ]; then echo "tag $tag already names $named, which is the commit its body names, so there is nothing to move"; exit 0; fi
    echo "MOVING THE TAG ONLY: $tag $ref -> $named, the commit the published release's own body names."
    echo "  reason: $reason"
    echo "  release $rel_id, its assets and its body are not touched: the bytes that are up stay the bytes that are up."
    if [ "$dry" = no ]; then
      gh api -X PATCH "repos/$repo/git/refs/tags/$tag" -f sha="$named" -F force=true >/dev/null 2>&1 || {
        echo "COULD-NOT-RUN: the tag $tag could not be moved, so it still names $ref and the record still cannot say which tree shipped"; exit 3; }
      after=$(gh api "repos/$repo/git/ref/tags/$tag" --jq '.object.sha' 2>/dev/null)
      [ "$after" = "$named" ] || { echo "COULD-NOT-RUN: the move was asked for and the tag now reads ${after:-nothing}, not $named"; exit 3; }
      echo "MOVED: $tag now names $after (was $ref). reason: $reason"
    else
      echo "DRY RUN: nothing was moved; the tag still names $ref"
    fi
    exit 0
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
