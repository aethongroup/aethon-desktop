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

PRODUCT=${1:-}; VERSION=${2:-}; PLATFORM=${3:-}; TAG=${4:-}
if [ -z "$PRODUCT" ] || [ -z "$VERSION" ] || [ -z "$PLATFORM" ] || [ -z "$TAG" ]; then
  echo "usage: unblock-for-leg.sh <PRODUCT> <VERSION> <win|mac|linux> <TAG>" >&2; exit 2
fi
case "$PLATFORM" in win|mac|linux) : ;; *) echo "REFUSING: '$PLATFORM' is not one of win, mac, linux" >&2; exit 2 ;; esac

if ! names=$(gh release view "$TAG" --repo "$GITHUB_REPOSITORY" --json assets -q '.assets[].name' 2>/tmp/unblock-view.err); then
  echo "COULD-NOT-RUN: could not read the assets of $TAG, so whether an unblock is needed was not measured: $(head -1 /tmp/unblock-view.err)"
  exit 3
fi

case "$PLATFORM" in
  win)   PATTERN='\.exe$';                 FLAG=--asset-win ;;
  mac)   PATTERN='\.dmg$';                 FLAG=--asset-mac ;;
  linux) PATTERN='\.(AppImage|deb)$';      FLAG=--asset-linux ;;
esac
ASSET=$(printf '%s\n' "$names" | grep -E "$PATTERN" | head -1 || true)
if [ -z "$ASSET" ]; then
  echo "FAIL: $TAG carries no $PLATFORM installer, so there is nothing to write an unblock beside. The gate refuses this release anyway; saying it here names the reason."
  exit 1
fi
echo "unblock for $PRODUCT $VERSION $PLATFORM, beside $ASSET"

OUT=$(mktemp -d)
node "$(dirname "$0")/unblock.mjs" --product "$PRODUCT" --version "$VERSION" --platform "$PLATFORM" "$FLAG" "$ASSET" --out "$OUT" \
  || { echo "FAIL: unblock.mjs did not write the $PLATFORM files"; exit 1; }

want=""
for f in "$OUT"/*; do
  [ -e "$f" ] || { echo "FAIL: unblock.mjs wrote no file for $PLATFORM"; exit 1; }
  n=$(basename "$f")
  if printf '%s\n' "$names" | grep -Fxq "$n"; then
    echo "already on $TAG: $n (left alone)"
  else
    gh release upload "$TAG" "$f" --repo "$GITHUB_REPOSITORY" --clobber || { echo "FAIL: $n did not upload"; exit 1; }
    echo "uploaded $n"
  fi
  want="$want $n"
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
