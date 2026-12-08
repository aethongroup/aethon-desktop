#!/usr/bin/env bash
# Read a product's opening mark out of the built APK and prove it is the site's own mark with
# nothing behind it.
#
#   splash-check.sh <apk> <site icon-512.png>
#
# Comparing colours does not catch a plate: the petals are the same colours on both. Comparing the
# shape does - the alpha mask of the APK's asset against the alpha mask of the site's icon,
# normalised to the same box, and the intersection over union. A plated mark fills the gaps between
# the petals and scores about 0.6 against the bare mark; the site's own mask scores 1.0. Anything
# below 0.90 is a mark that is not the site's own, or has something behind it.
#
# The normalisation keeps each mask's own proportions: both are trimmed to their ink and padded to a
# square, so a mark that is taller than it is wide is not stretched into looking like a match.
set -euo pipefail
MAGICK=$(command -v magick || command -v convert) || { echo "FAIL: no ImageMagick"; exit 1; }
apk=${1:?apk}; site=${2:?site icon}
tmp=$(mktemp -d)

mask() { # <image> <out> - trimmed to its ink, padded square, 256px alpha mask
  "$MAGICK" "$1" -trim +repage -background none -gravity center \
    -extent "%[fx:max(w,h)]x%[fx:max(w,h)]" -resize 256x256 -alpha extract -threshold 50% "$2"
}

iou() { # <a> <b> -> intersection over union of the two alpha masks
  mask "$1" "$tmp/A.png"
  mask "$2" "$tmp/B.png"
  local inter union
  inter=$("$MAGICK" "$tmp/A.png" "$tmp/B.png" -compose multiply -composite -format '%[fx:mean]' info:)
  union=$("$MAGICK" "$tmp/A.png" "$tmp/B.png" -compose screen -composite -format '%[fx:mean]' info:)
  awk -v i="$inter" -v u="$union" 'BEGIN{ printf "%.3f", (u+0 > 0 ? i/u : 0) }'
}

FAILED=0
for res in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  for name in splash_mark splash_icon; do
    if ! unzip -p "$apk" "res/drawable-$res/$name.png" > "$tmp/$name-$res.png" 2>/dev/null; then
      echo "FAIL: the APK carries no drawable-$res/$name.png"
      FAILED=$((FAILED+1)); continue
    fi
    v=$(iou "$tmp/$name-$res.png" "$site")
    echo "  drawable-$res/$name.png against the site icon: overlap $v"
    awk -v v="$v" -v l="drawable-$res/$name.png" 'BEGIN{ if (v+0 < 0.90) { printf "FAIL: %s overlaps the site icon only %s - it is not the site'"'"'s own mark, or there is something behind it\n", l, v; exit 1 } }' \
      || FAILED=$((FAILED+1))
  done
done
[ "$FAILED" = 0 ] || { echo "FAIL: $FAILED opening-mark asset(s) are not the site's own mark"; exit 1; }
echo "PASS: the opening mark in the built APK is the site's own mark, nothing behind it, every density"
