#!/usr/bin/env bash
# PAINT ONE PIXEL IN THE COMMITTED ICON SET, THE SAME WAY FOR EVERY PRODUCT.
#
# The icon gate compares the launcher icon inside the built APK against the committed icon tree. A gate nobody has
# ever seen refuse is not a gate, so a proof run paints one pixel in a COPY of that tree and requires the
# comparison to come back different. That logic existed in one workflow and nowhere else, and nine hand-written
# copies would each get the details subtly different - which file, whether the pixel landed, whether the paint
# silently did nothing - so it lives here once and every product calls it.
#
# The three things this must never do quietly:
#   1. paint nothing and let the comparison come back equal (the proof then proves the opposite of what it says);
#   2. paint into the tree that is compared FROM THE WORKING TREE rather than a copy, changing the repository;
#   3. report a plant it did not make. So the file's digest is read before and after, and a plant that changed no
#      bytes is a refusal (exit 3), not a success.
#
# Usage:
#   tools/release/icon-plant.sh --tree DIR              -> nothing painted, exit 0, one line saying so
#   tools/release/icon-plant.sh --tree DIR --plant      -> paints one pixel, exit 0
#   tools/release/icon-plant.sh --tree DIR --plant --file mipmap-hdpi/ic_launcher.png
#
# Exit 0 planted (or nothing asked for), 3 could-not-run: no PNG in the tree, the named file is absent, no
# rasteriser, or the paint changed no bytes.
set -uo pipefail

TREE=""; FILE=""; PLANT=0; COLOUR="#ff00ff"; POINT="0,0"
while [ $# -gt 0 ]; do
  case "$1" in
    --tree) TREE="${2:-}"; shift 2 ;;
    --file) FILE="${2:-}"; shift 2 ;;
    --colour) COLOUR="${2:-}"; shift 2 ;;
    --point) POINT="${2:-}"; shift 2 ;;
    --plant) PLANT=1; shift ;;
    *) echo "icon-plant: unknown argument $1" >&2; exit 3 ;;
  esac
done

[ -n "$TREE" ] || { echo "COULD-NOT-RUN: icon-plant needs --tree, the committed icon set to paint in" >&2; exit 3; }
[ -d "$TREE" ] || { echo "COULD-NOT-RUN: $TREE is not a directory, so there is no committed icon set to paint in" >&2; exit 3; }

if [ "$PLANT" = "0" ]; then
  echo "not planted: no pixel was painted in $TREE"
  exit 0
fi

# WHICH FILE. A product names its own when its set has an obvious foreground; otherwise the highest-density
# launcher foreground is the one a comparison is most likely to read, and if there is none, the first PNG in
# sorted order so two runs of the same tree pick the same file.
if [ -z "$FILE" ]; then
  for cand in mipmap-xxxhdpi/ic_launcher_foreground.png mipmap-xxhdpi/ic_launcher_foreground.png mipmap-xxxhdpi/ic_launcher.png; do
    [ -f "$TREE/$cand" ] && { FILE="$cand"; break; }
  done
fi
if [ -z "$FILE" ]; then
  FILE=$(cd "$TREE" && find . -type f -name '*.png' | sed 's#^\./##' | sort | head -1)
fi
if [ -z "$FILE" ] || [ ! -f "$TREE/$FILE" ]; then
  echo "COULD-NOT-RUN: $TREE carries no PNG to paint, so the gate's ability to refuse a difference was not proved" >&2
  exit 3
fi

RASTER=""
command -v magick >/dev/null 2>&1 && RASTER="magick"
[ -z "$RASTER" ] && command -v convert >/dev/null 2>&1 && RASTER="convert"
[ -z "$RASTER" ] && { echo "COULD-NOT-RUN: neither magick nor convert is on PATH, so the pixel could not be painted and nothing is proved" >&2; exit 3; }

F="$TREE/$FILE"
before=$(sha256sum "$F" | cut -d' ' -f1)
if ! "$RASTER" "$F" -fill "$COLOUR" -draw "point $POINT" "$F" 2>/tmp/icon-plant.err; then
  echo "COULD-NOT-RUN: $RASTER could not paint $F: $(head -1 /tmp/icon-plant.err)" >&2
  exit 3
fi
after=$(sha256sum "$F" | cut -d' ' -f1)
if [ "$before" = "$after" ]; then
  echo "COULD-NOT-RUN: the paint ran on $F and its bytes did not change, so the comparison would be given a tree identical to the committed one and a green would mean nothing" >&2
  exit 3
fi

echo "PLANTED: one pixel painted at $POINT of $F, so this comparison must come back different; a green here is a failure"
exit 0
