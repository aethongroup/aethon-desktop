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
# A RELEASE THAT DOES NOT EXIST YET IS A DIFFERENT FACT FROM A BROKEN LIST, and gh's own answer for it is a
# bare "gh: Not Found (HTTP 404)". Measured 2026-12-18 on REDLINE Android release run 50402092780: the
# combined-sums step asked for v0.8.47, the shared release did not exist because the desktop lane that
# creates it was red on its own accent gate, and the run reported a 404 with no tag and no reason. The
# lanes publish into one release per version - this step runs after both - so the honest answer names the
# tag, the repository, and which lane has to have published first.
if ! gh api "repos/$REPO/releases/tags/$TAG" >/dev/null 2>&1; then
  echo "FAIL: $REPO has no release tagged $TAG, so there is nothing to write a combined SHA256SUMS.txt into."
  echo "      This step runs after both lanes have published into that one release; if it is missing, the lane"
  echo "      that creates it has not published for this version yet, and this is an ordering fact, not a bad list."
  exit 1
fi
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
