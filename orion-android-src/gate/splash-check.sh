#!/usr/bin/env bash
# Read ORION's opening mark out of the built APK and prove it is the site's petals with nothing
# behind them.
#
#   splash-check.sh <apk> <site icon-512.png>
#
# ORION was the one surface in the family with no splash gate, and its committed splash_mark was a
# plated mark - the same four petals on an opaque rounded plate with a blue glow border - while the
# site serves the petals bare. Comparing colours does not catch that: the petals are the same colours
# on both. Comparing the shape does: the alpha mask of the APK's mark against the alpha mask of the
# site's icon, normalised to the same box, and the intersection over union. A plated mark fills the
# gaps between the petals, so its mask overlaps the site's by about 0.6; the site's own mask scores
# 1.0. Anything below 0.90 is a mark with something behind it.
set -euo pipefail
MAGICK=$(command -v magick || command -v convert) || { echo "FAIL: no ImageMagick"; exit 1; }
apk=${1:?apk}; site=${2:?site icon}
tmp=$(mktemp -d)

iou() { # <a> <b> -> intersection over union of the two alpha masks
  "$MAGICK" "$1" -trim +repage -resize 256x256! -alpha extract -threshold 50% "$tmp/A.png"
  "$MAGICK" "$2" -trim +repage -resize 256x256! -alpha extract -threshold 50% "$tmp/B.png"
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
    awk -v v="$v" -v l="drawable-$res/$name.png" 'BEGIN{ if (v+0 < 0.90) { printf "FAIL: %s overlaps the site icon only %s - there is something behind the petals\n", l, v; exit 1 } }' \
      || FAILED=$((FAILED+1))
  done
done
[ "$FAILED" = 0 ] || { echo "FAIL: $FAILED opening-mark asset(s) are not the site's bare petals"; exit 1; }
echo "PASS: the opening mark in the built APK is the site's own petals, nothing behind them, every density"
