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

tag="${1:?usage: publish-release-asset.sh <tag> <file> [<file> ...]}"
shift
[ "$#" -ge 1 ] || { echo "FAIL [publish-asset]: no files named"; exit 2; }
repo="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"

release=$(gh api "repos/$repo/releases/tags/$tag" 2>/dev/null) || {
  echo "FAIL [publish-asset]: no release tagged $tag in $repo, so there is nothing to publish onto"; exit 1; }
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
upload=()
for f in "$@"; do
  name=$(basename "$f")
  mine=$(sha256sum "$f" | cut -d' ' -f1)
  there=$(printf '%s' "$release" | jq -r --arg n "$name" '.assets[] | select(.name == $n) | (.digest // "")' | head -1)
  [ "${there#sha256:}" = "$mine" ] || upload+=("$f")
done
[ "${#upload[@]}" -gt 0 ] || { echo "publish-asset: every file is already published with these bytes; nothing to do"; exit 0; }
# --clobber only on a draft. On a published release the upload is issued WITHOUT it, so if the release is
# published between the check above and this line the API refuses the same-name upload instead of quietly
# replacing it. A draft keeps --clobber because replacing its own assets is what a draft is for.
if [ "$draft" = "false" ]; then
  gh release upload "$tag" "${upload[@]}" --repo "$repo"
else
  gh release upload "$tag" "${upload[@]}" --repo "$repo" --clobber
fi
