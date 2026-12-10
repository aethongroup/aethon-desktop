#!/usr/bin/env bash
# Publish assets onto a release, and refuse to replace bytes that are already published.
#
# On 2026-12-10 a release cut the day before (cortex-desktop-v5.87.0, published 2026-12-09T10:35:09Z) had
# its two macOS dmgs re-uploaded at 14:07:39Z under the same tag. Nothing refused it. For the four minutes
# until the feed was regenerated, the feed row described the previous file and the door served the new one,
# and the only reason anyone knows is that a size check compared the two. A tag that can name different
# bytes on two days is not an identity, and every consumer of it - the feed, the door, a checksum file, a
# person who wrote the hash down - is then describing a file that no longer exists.
#
# So: a published release's assets are immutable. If the file is the same bytes as the one already there,
# this is a retry and it succeeds without touching anything. If the bytes differ, it refuses and says cut a
# new version - because a changed binary IS a new version, and the version number is the only thing that
# lets anyone tell the two files apart.
#
#   tools/release/publish-release-asset.sh <tag> <file> [<file> ...]
#
# Uses GH_TOKEN / GITHUB_REPOSITORY like gh does. A draft release is not published, so its assets may be
# replaced freely - that is what drafts are for.
set -euo pipefail

# Assert the tools this script cannot work without, once, for every caller. Without this a runner that
# has no gh fails with whatever gh's absence happens to print ("command not found" inside a pipeline,
# or an empty release that reads as "no release tagged X"), and the caller has to work out which of the
# two it was. A missing tool is not a verdict about a release.
command -v gh >/dev/null 2>&1 || { echo "FAIL [publish-asset]: gh is not on PATH, so nothing was published and nothing about the release was measured"; exit 2; }
command -v jq >/dev/null 2>&1 || { echo "FAIL [publish-asset]: jq is not on PATH, so nothing was published and nothing about the release was measured"; exit 2; }
command -v sha256sum >/dev/null 2>&1 || { echo "FAIL [publish-asset]: sha256sum is not on PATH, so no file could be hashed and nothing was published"; exit 2; }

tag="${1:?usage: publish-release-asset.sh <tag> <file> [<file> ...]}"
shift
[ "$#" -ge 1 ] || { echo "FAIL [publish-asset]: no files named"; exit 2; }
repo="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"

# Resolve the release by id, not by the tag endpoint. GET /releases/tags/<tag> answers 404 for a DRAFT
# release, and a draft is exactly what the desktop path publishes onto before it is public - so the tag
# endpoint made every draft publish fail with "no release tagged X" while the release sat right there.
# Run 48566933243 (EON desktop 1.12.15) died on all three platforms that way on 2026-12-10.
relid=$(gh release view "$tag" --repo "$repo" --json databaseId --jq '.databaseId' 2>/dev/null) || {
  echo "FAIL [publish-asset]: no release tagged $tag in $repo, so there is nothing to publish onto"; exit 1; }
[ -n "$relid" ] || { echo "FAIL [publish-asset]: $repo answered for $tag without a release id, so nothing about it was measured"; exit 1; }
release=$(gh api "repos/$repo/releases/$relid" 2>/dev/null) || {
  echo "FAIL [publish-asset]: could not read release $relid ($tag) in $repo"; exit 1; }
draft=$(printf '%s' "$release" | jq -r '.draft')

for f in "$@"; do
  [ -f "$f" ] || { echo "FAIL [publish-asset]: $f does not exist"; exit 1; }
  name=$(basename "$f")
  mine=$(sha256sum "$f" | cut -d' ' -f1)
  there=$(printf '%s' "$release" | jq -r --arg n "$name" '.assets[] | select(.name == $n) | (.digest // "")' | head -1)
  if [ -z "$there" ]; then
    continue   # not on the release yet: an ordinary first upload
  fi
  there=${there#sha256:}
  if [ "$there" = "$mine" ]; then
    echo "publish-asset: $name is already on $tag with these exact bytes ($mine), so this is a retry and nothing is replaced"
    continue
  fi
  # A checksum file is derived, not built: its truth is checkable against the asset it names. lucid-build-win
  # exists to repair a sidecar that is missing or wrong, and refusing that would leave a published release
  # carrying a checksum that lies about its own binary. So a .sha256 / SHA256SUMS file may be replaced on a
  # published release - but only when every hash in it matches the digest the release already holds for the
  # asset it names. A sidecar that disagrees with the published bytes is refused like any other change.
  case "$name" in
    *.sha256|SHA256SUMS|SHA256SUMS.txt)
      derived=ok
      while read -r h n; do
        [ -n "${h:-}" ] || continue
        [ -n "${n:-}" ] || continue
        want=$(printf '%s' "$release" | jq -r --arg n "${n#\*}" '.assets[] | select(.name == $n) | (.digest // "")' | head -1)
        if [ -z "$want" ]; then
          echo "FAIL [publish-asset]: $name names $n, which is not on $tag, so this checksum describes nothing on the release"
          exit 1
        fi
        if [ "${want#sha256:}" != "$h" ]; then
          echo "FAIL [publish-asset]: $name states $h for $n, but $tag holds ${want#sha256:} for it - a checksum that disagrees with the published bytes is not a repair"
          exit 1
        fi
      done < "$f"
      echo "publish-asset: $name is a checksum of assets already on $tag and agrees with every one of them, so it may be corrected"
      continue
      ;;
  esac
  if [ "$draft" = "false" ]; then
    echo "FAIL [publish-asset]: $tag is published and already carries $name, with different bytes."
    echo "      published: $there"
    echo "      this file: $mine"
    echo "      A published release's assets are immutable. A binary that changed is a new version: cut a new"
    echo "      version and a new tag, and let this one keep naming the bytes it was published with."
    exit 1
  fi
  echo "publish-asset: $name differs, but $tag is still a draft, so replacing it is allowed"
done

# Only the files that are not already there with the same bytes are uploaded, so a retry never rewrites an
# asset and never moves its updated_at.
upload=()   # first uploads, and anything on a draft
repair=()   # a derived checksum that agrees with the published bytes and has to be corrected
for f in "$@"; do
  name=$(basename "$f")
  mine=$(sha256sum "$f" | cut -d' ' -f1)
  there=$(printf '%s' "$release" | jq -r --arg n "$name" '.assets[] | select(.name == $n) | (.digest // "")' | head -1)
  [ "${there#sha256:}" = "$mine" ] && continue
  case "$name" in
    *.sha256|SHA256SUMS|SHA256SUMS.txt) repair+=("$f") ;;
    *) upload+=("$f") ;;
  esac
done
[ "${#upload[@]}" -gt 0 ] || [ "${#repair[@]}" -gt 0 ] || { echo "publish-asset: every file is already published with these bytes; nothing to do"; exit 0; }
# --clobber only where it is wanted. A published release's binaries are uploaded WITHOUT it, so a publish
# landing between the check above and this line makes the API refuse a same-name upload instead of quietly
# replacing it (measured: HTTP 422 "ReleaseAsset.name already exists"). A draft keeps --clobber because
# replacing its own assets is what a draft is for, and a checksum already verified line by line above is
# derived, so correcting it replaces no binary.
if [ "${#upload[@]}" -gt 0 ]; then
  if [ "$draft" = "false" ]; then
    gh release upload "$tag" "${upload[@]}" --repo "$repo"
  else
    gh release upload "$tag" "${upload[@]}" --repo "$repo" --clobber
  fi
fi
if [ "${#repair[@]}" -gt 0 ]; then
  gh release upload "$tag" "${repair[@]}" --repo "$repo" --clobber
fi
