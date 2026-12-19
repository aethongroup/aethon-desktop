#!/usr/bin/env bash
# Publish a draft release - and refuse if publishing it would move the product backwards.
#
# Every lane that flips a release public should call this instead of `gh release edit --draft=false`. The guard is
# not advice: on 2026-12-18 cortex-desktop v5.87.3 was published four days after v5.87.4, nothing refused it, and
# the downloads gate then refused the deploy that followed - a live feed stalled for a product that had done
# nothing wrong.
#
# USAGE, both forms:
#   promote-release.sh <tag>                            repo defaults to $GITHUB_REPOSITORY or aethongroup/aethon-desktop
#   promote-release.sh <tag> --repo OWNER/NAME          explicit repo
#   promote-release.sh <tag> --repo OWNER/NAME <flag>   any further flags are passed through to gh release edit
#
# TAG SHAPES assert-version-forward.mjs can read (it strips the version and calls the rest the product):
#   <product>-v<digits>              cortex-desktop-v5.87.4
#   <product>-v<digits>-<suffix>     cortex-desktop-v5.87.4-r51, eon-desktop-v1.12.25-mac
#   <product>-<digits>.<digits>...   alhayat-desktop-2.6.21
#   <product>-v<build id>            prism-web-vf26f658 - a build id is not a version, so this shape is judged
#                                    on the version.json inside the zip being published against the one inside
#                                    the newest published sibling, and a missing version.json is could-not-measure
# A tag with no readable version is refused with a message naming the tag, because a guard that silently blocks a
# product with an unusual tag shape is indistinguishable from a broken one.
#
# EXIT: 0 published, 1 refused because the version is older than the newest published, 2 could not measure (no
# readable version in the tag, or the release list could not be read). Nothing is changed on 1 or 2.
set -euo pipefail

TAG=""
REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
EXTRA=()
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="${2:?--repo needs OWNER/NAME}"; shift 2 ;;
    --draft=false) shift ;;                       # implied: this script IS the promote
    *) if [ -z "$TAG" ] && [ "${1#-}" = "$1" ]; then TAG="$1"; else EXTRA+=("$1"); fi; shift ;;
  esac
done
[ -n "$TAG" ] || { echo "usage: promote-release.sh <tag> [--repo OWNER/NAME] [extra gh release edit flags]" >&2; exit 2; }

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
rc=0
node "$HERE/assert-version-forward.mjs" "$TAG" --repo "$REPO" || rc=$?
if [ "$rc" -ne 0 ]; then
  echo "REFUSED: $TAG was not made public."
  if [ "$rc" -eq 2 ]; then
    echo "  The reason is above: this check could not read a version from the tag, or could not read the release"
    echo "  list. That is a problem with the tag's shape or with the API, not a judgement about the version."
    echo "  Shapes it can read are listed in this script's header. Nothing was changed."
  fi
  exit "$rc"
fi
# Published by ID, because the tag cannot address a draft. `gh release edit <tag>` resolves the tag through
# GET /releases/tags/<tag>, which answers 404 for a draft - the exact state this script exists to leave - so
# the promote failed with "Not Found" on a release sitting right there. Measured 2026-12-19 on PRISM desktop
# 1.0.143, run 50444366499: eight installers, ten assets with their identity documents, digests matching, and
# then "FAIL: the draft could not be published" about release 488767936, which answered 200 by id and 404 by tag.
RELID=$(gh api "repos/$REPO/releases?per_page=100" --paginate \
          --jq "[.[] | select(.tag_name == \"$TAG\")][0].id" 2>/dev/null || true)
case "$RELID" in
  ""|"null"|"None")
    echo "COULD-NOT-MEASURE: $TAG could not be found among $REPO's releases, so nothing was published. That is a"
    echo "  read that failed, not a refusal: the version check above passed, and a release that exists but cannot"
    echo "  be located is a problem with this script or with the API."
    exit 2 ;;
esac
gh api -X PATCH "repos/$REPO/releases/$RELID" -F draft=false "${EXTRA[@]}" > /dev/null
# Read it back by id as well: `gh release view <tag>` resolves through the same tag endpoint and would report a
# draft as absent even when it has just been published.
NOW=$(gh api "repos/$REPO/releases/$RELID" --jq '.draft')
[ "$NOW" = "false" ] || { echo "FAIL: the edit returned and $TAG still reads draft=$NOW (release $RELID)"; exit 1; }
echo "PUBLISHED: $TAG is public (release $RELID)"
