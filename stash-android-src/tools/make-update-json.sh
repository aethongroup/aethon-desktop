#!/bin/bash
# Writes the update.json for a published STASH APK, from the file itself.
# Usage: tools/make-update-json.sh <apk> <versionName> [assetName]
# The sha256 and the size come from the bytes on disk, never from a report.
set -euo pipefail
APK=${1:?usage: make-update-json.sh <apk> <versionName> [assetName]}
VER=${2:?usage: make-update-json.sh <apk> <versionName> [assetName]}
ASSET=${3:-STASH-$VER.apk}
[ -f "$APK" ] || { echo "no file at $APK" >&2; exit 1; }
SIZE=$(stat -c%s "$APK")
SHA=$(sha256sum "$APK" | cut -d' ' -f1)
[ ${#SHA} -eq 64 ] || { echo "could not hash $APK" >&2; exit 1; }
case "$VER" in
  *test*) echo "refusing to write a channel entry for a test build ($VER)" >&2; exit 1;;
esac
CODE=$(( $(echo "$VER" | cut -d. -f1) * 10000 + $(echo "$VER" | cut -d. -f2) * 100 + $(echo "$VER" | cut -d. -f3) ))
URL="https://github.com/aethongroup/aethon-desktop/releases/download/stash-android-v$VER/$ASSET"
cat <<JSON
{"versionCode":$CODE,"versionName":"$VER","url":"$URL","sha256":"$SHA","size":$SIZE}
JSON
