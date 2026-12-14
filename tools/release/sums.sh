#!/usr/bin/env bash
# SHA256SUMS.txt is written from the release itself, after every file it names exists.
#
# It used to be written by the desktop lane before Android published, so the combined list named five files and
# silently omitted the APK: a list that looks complete and is not, the same defect as a check that passes on an
# unmeasured attempt. The digest comes from the release API rather than a download, so it is cheap to run from
# whichever lane publishes last.
#
#   bash tools/release/sums.sh v0.8.43 [owner/repo]
set -euo pipefail
TAG=${1:?usage: sums.sh <tag> [repo]}
REPO=${2:-aethongroup/redline-downloads}
: "${GH_TOKEN:?no token: set GH_TOKEN to a token that can read and write $REPO}"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
gh api "repos/$REPO/releases/tags/$TAG" \
  --jq '.assets[]|select(.name|test("\\.sha256$")|not)|select(.name!="SHA256SUMS.txt")|"\(.digest // "none")  \(.name)"' \
  > "$TMP/list.txt"
test -s "$TMP/list.txt" || { echo "::error::the release carries no assets to list"; exit 1; }
if grep -q '^none' "$TMP/list.txt"; then
  echo "::error::an asset has no digest, so the list would be incomplete:"; cat "$TMP/list.txt"; exit 1
fi
sed 's/^sha256://' "$TMP/list.txt" | sort -k2 > "$TMP/SHA256SUMS.txt"
cat "$TMP/SHA256SUMS.txt"
gh release upload "$TAG" -R "$REPO" "$TMP/SHA256SUMS.txt" --clobber
# Read the release back and prove the list names every file it carries.
gh api "repos/$REPO/releases/tags/$TAG" --jq '.assets[].name' \
  | grep -vE '\.sha256$' | grep -v '^SHA256SUMS.txt$' | sort > "$TMP/assets.txt"
awk '{print $2}' "$TMP/SHA256SUMS.txt" | sort > "$TMP/listed.txt"
if ! diff -u "$TMP/listed.txt" "$TMP/assets.txt"; then
  echo "::error::SHA256SUMS.txt does not name every asset in the release"; exit 1
fi
echo "PASS: SHA256SUMS.txt names all $(wc -l < "$TMP/assets.txt") files in $TAG"
