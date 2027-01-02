#!/usr/bin/env bash
# unblock-for-leg.sh - the unblock pair for one leg's own installer, uploaded beside it.
#
# WHY THIS EXISTS AT ALL. Every installer this fleet publishes is unsigned, so the first thing a person meets
# is the operating system refusing the file they just downloaded: SmartScreen on Windows, Gatekeeper on macOS,
# an AppImage without the execute bit on Linux. A paragraph on a page is not an unblock - the person is looking
# at a dialog. tools/release/unblock.mjs writes the files that DO it; this puts them on the release, next to the
# installer they are about, from the leg that built that installer.
#
# IT IS A STOPGAP AND IT SHOULD NOT BECOME A RITUAL. The unblock exists because the installers are unsigned;
# his signing certificates are his step and are parked with him (todo-01MARTV42TBBX3YQP2KYNKQB9P). The day they
# land this should become unnecessary. Do not delete it then without checking, and do not let it become the
# reason nobody signs.
#
# ONE PLATFORM PER CALL, NEVER ALL THREE. A leg that writes a macOS unblock onto a release with no dmg tells the
# gate and a reader that mac is on it. The leg knows which platform it built, so it asks for that one.
#
# Usage: unblock-for-leg.sh <PRODUCT> <VERSION> <win|mac|linux> <TAG>
# Exit: 0 the pair is on the release (uploaded now or already there); 1 the installer is absent or the upload
#       did not land; 3 the release could not be read, which is not a pass.
set -uo pipefail

PRODUCT=${1:-}; VERSION=${2:-}; PLATFORM=${3:-}; TAG=${4:-}; LABEL=${5:-}
if [ -z "$PRODUCT" ] || [ -z "$VERSION" ] || [ -z "$PLATFORM" ] || [ -z "$TAG" ]; then
  echo "usage: unblock-for-leg.sh <PRODUCT> <VERSION> <win|mac|linux> <TAG> [LABEL]" >&2; exit 2
fi
# PRODUCT NAMES THE FILES, LABEL NAMES THE PROGRAM. unblock-gate.sh reads the product from the release tag, so the
# file names have to follow the tag or the release can never publish - but the words inside belong to the person
# reading them, and "alhayat 1.5.335 - Windows" is not what the app is called. With no label the two are the same
# string, which is every product whose tag is its own name.
case "$PLATFORM" in win|mac|linux) : ;; *) echo "REFUSING: '$PLATFORM' is not one of win, mac, linux" >&2; exit 2 ;; esac

if ! names=$(gh release view "$TAG" --repo "$GITHUB_REPOSITORY" --json assets -q '.assets[].name' 2>/tmp/unblock-view.err); then
  echo "COULD-NOT-RUN: could not read the assets of $TAG, so whether an unblock is needed was not measured: $(head -1 /tmp/unblock-view.err)"
  exit 3
fi

# THE FILE THE LINUX UNBLOCK IS ABOUT IS THE APPIMAGE, NOT THE DEB. Both are linux installers and only one of them
# needs the script: a .deb installs by double-clicking it, while an AppImage arrives without the execute bit and does
# nothing at all until something sets it. This picked whichever name the listing returned first, and on NUR 1.0.24
# that was the .deb - so the script a person runs to make their AppImage work defaulted to a file that never needed
# it and printed "Not found" for the one that did. The AppImage is preferred, and the .deb is the fallback for a
# release that carries only that.
case "$PLATFORM" in
  win)   PATTERN='\.exe$';                 FALLBACK='';        FLAG=--asset-win ;;
  mac)   PATTERN='\.dmg$';                 FALLBACK='';        FLAG=--asset-mac ;;
  linux) PATTERN='\.AppImage$';            FALLBACK='\.deb$'; FLAG=--asset-linux ;;
esac
ASSET=$(printf '%s\n' "$names" | grep -E "$PATTERN" | head -1 || true)
if [ -z "$ASSET" ] && [ -n "$FALLBACK" ]; then
  ASSET=$(printf '%s\n' "$names" | grep -E "$FALLBACK" | head -1 || true)
  [ -n "$ASSET" ] && echo "no AppImage on this release, so the linux unblock is written for $ASSET"
fi
if [ -z "$ASSET" ]; then
  echo "FAIL: $TAG carries no $PLATFORM installer, so there is nothing to write an unblock beside. The gate refuses this release anyway; saying it here names the reason."
  exit 1
fi
echo "unblock for $PRODUCT $VERSION $PLATFORM, beside $ASSET"

OUT=$(mktemp -d)
node "$(dirname "$0")/unblock.mjs" --product "$PRODUCT" ${LABEL:+--label "$LABEL"} --version "$VERSION" --platform "$PLATFORM" "$FLAG" "$ASSET" --out "$OUT" \
  || { echo "FAIL: unblock.mjs did not write the $PLATFORM files"; exit 1; }

want=""
for f in "$OUT"/*; do
  [ -e "$f" ] || { echo "FAIL: unblock.mjs wrote no file for $PLATFORM"; exit 1; }
  n=$(basename "$f")
  # EVERY ASSET CARRIES ITS OWN CHECKSUM, INCLUDING THESE. The windows leg's own check reads the release's asset
  # list and refuses any file without a sidecar beside it - "CORTEX-linux-unblock.sh was published without a
  # checksum, so its download route serves null" (measured 2027-01-01, run 53162352663, the first cut that carried
  # unblock files at all). The sidecar is written here, from the bytes just generated, and uploaded in the same
  # call, so the pair is never on the release without it.
  sha256sum "$f" > "$f.sha256"
  cat "$f.sha256"
  if printf '%s\n' "$names" | grep -Fxq "$n" && printf '%s\n' "$names" | grep -Fxq "$n.sha256"; then
    echo "already on $TAG: $n and its checksum (left alone)"
  else
    gh release upload "$TAG" "$f" "$f.sha256" --repo "$GITHUB_REPOSITORY" --clobber || { echo "FAIL: $n did not upload"; exit 1; }
    echo "uploaded $n and $n.sha256"
  fi
  want="$want $n $n.sha256"
done

# READ IT BACK. An upload that exits 0 is the client's word, and the gate reads the asset list - so this reads
# the same list and refuses by name when the files are not there.
for i in $(seq 1 12); do
  if now=$(gh release view "$TAG" --repo "$GITHUB_REPOSITORY" --json assets -q '.assets[].name' 2>/tmp/unblock-view.err); then
    missing=""
    for n in $want; do printf '%s\n' "$now" | grep -Fxq "$n" || missing="$missing $n"; done
    if [ -z "$missing" ]; then echo "the $PLATFORM unblock pair is on $TAG:$want"; exit 0; fi
  else
    echo "COULD-NOT-RUN: could not read the assets of $TAG on the read-back: $(head -1 /tmp/unblock-view.err)"; exit 3
  fi
  sleep 5
done
echo "FAIL: the $PLATFORM unblock pair is not on $TAG 60s after it was uploaded:$want"
exit 1
