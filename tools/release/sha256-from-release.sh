#!/usr/bin/env bash
# Write the checksum file for a published release asset, from the asset itself.
#
# Why from the release and not from the local file: the local file is what was meant to be
# published, and the release asset is what people actually download. A hash is only comparable to
# a hash of the same bytes, so the hash that ships has to come from the published bytes. This
# downloads the asset back from its release URL, hashes what came down, writes
# <asset>.sha256 containing that hash and the bare filename, uploads it, then downloads both again
# and checks they agree.
#
# Usage: sha256-from-release.sh <owner/repo> <tag> <asset-name>
# Example: sha256-from-release.sh aethongroup/aethon-desktop sentrix-android-v2.2.10 Sentrix-Android-2.2.10.apk
# Requires: gh (authenticated by GH_TOKEN), curl, sha256sum.
set -euo pipefail

repo="${1:?owner/repo}"; tag="${2:?tag}"; asset="${3:?asset name}"
base="https://github.com/$repo/releases/download/$tag"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

url="$base/$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$asset")"

echo "downloading the published asset: $asset"
curl -fsSL --retry 3 --retry-delay 2 "$url" -o "$tmp/$asset"
[ -s "$tmp/$asset" ] || { echo "FAIL: the published asset downloaded empty"; exit 1; }

# the hash of the bytes that actually came down, twice, so a flaky read cannot set the number
h1=$(sha256sum "$tmp/$asset" | cut -d' ' -f1)
curl -fsSL --retry 3 --retry-delay 2 "$url" -o "$tmp/again"
h2=$(sha256sum "$tmp/again" | cut -d' ' -f1)
if [ "$h1" != "$h2" ]; then
  echo "FAIL: two downloads of the same asset hashed differently ($h1 vs $h2); not writing a checksum"
  exit 1
fi
echo "sha256 $h1  ($(stat -c%s "$tmp/$asset") bytes)"

# one checksum file per artifact, named after it, holding only that hash and the bare filename
sumfile="$tmp/$asset.sha256"
printf '%s  %s\n' "$h1" "$asset" > "$sumfile"
cat "$sumfile"

gh release upload "$tag" "$sumfile" --repo "$repo" --clobber
echo "uploaded $asset.sha256"

# verify the published checksum: it must download, and it must still describe the published asset
curl -fsSL --retry 3 --retry-delay 2 "$base/$asset.sha256" -o "$tmp/check.sha256"
[ -s "$tmp/check.sha256" ] || { echo "FAIL: the published .sha256 downloaded empty"; exit 1; }
grep -qx "$h1  $asset" "$tmp/check.sha256" || { echo "FAIL: the published .sha256 does not name $asset with its hash"; cat "$tmp/check.sha256"; exit 1; }
curl -fsSL --retry 3 --retry-delay 2 "$url" -o "$tmp/third"
h3=$(sha256sum "$tmp/third" | cut -d' ' -f1)
[ "$h3" = "$h1" ] || { echo "FAIL: the asset changed after the checksum was written"; exit 1; }

echo "OK: $asset.sha256 is published and matches the asset at $url"
