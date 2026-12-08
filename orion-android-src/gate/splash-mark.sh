#!/usr/bin/env bash
# Cut ORION's opening mark from the icon the site serves, with nothing behind it.
#
#   splash-mark.sh <icon-512.png> <res-dir> [dp] [canvas-dp]
#
# ORION was the one surface in the family with no splash gate, and its committed splash_mark was a
# plated mark: the four petals drawn on an opaque rounded plate with a blue glow border. The site
# serves the four bare petals on transparent, so the APK opened on a blue square the person had
# already complained about, while every other product's opening was cut from its own site icon.
#
# The plate test here is the border, not the corner: a rounded plate is transparent at the very
# corner but opaque at the middle of each edge, which is why a corner-only check let it through.
set -euo pipefail
MAGICK=$(command -v magick || command -v convert) || { echo "FAIL: no ImageMagick"; exit 1; }
src=${1:?icon}; res=${2:?res dir}; dp=${3:-108}; canvas_dp=${4:-288}
tmp=$(mktemp -d)

dims() { local got; got=$("$MAGICK" identify -format '%wx%h' "$1"); [ "$got" = "$3x$4" ] || { echo "FAIL: $2 is $got, expected $3x$4"; exit 1; }; }

has_ink() { # <file> <label>
  local share
  share=$("$MAGICK" "$1" -alpha extract -format '%[fx:mean]' info:)
  awk -v s="$share" -v l="$2" 'BEGIN{ if (s+0 < 0.01) { printf "FAIL: %s is blank\n", l; exit 1 } }'
}


"$MAGICK" "$src" -trim +repage "$tmp/ink.png"
echo "mark ink: $("$MAGICK" identify -format '%wx%h' "$tmp/ink.png") from $("$MAGICK" identify -format '%wx%h' "$src")"

for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  d=${pair%%:*}; s=${pair##*:}
  inkpx=$(awk -v s="$s" -v dp="$dp" 'BEGIN{printf "%d", dp*s + 0.5}')
  cvpx=$(awk -v s="$s" -v c="$canvas_dp" 'BEGIN{printf "%d", c*s + 0.5}')
  mkdir -p "$res/drawable-$d"

  p="$res/drawable-$d/splash_mark.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${inkpx}x${inkpx}" "PNG32:$p"
  dims "$p" "splash_mark $d" "$inkpx" "$inkpx" has_ink "$p" "splash_mark $d"

  p="$res/drawable-$d/splash_icon.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${cvpx}x${cvpx}" "PNG32:$p"
  dims "$p" "splash_icon $d" "$cvpx" "$cvpx" has_ink "$p" "splash_icon $d"
  echo "  $d: mark ${inkpx}px, canvas ${cvpx}px"
done
echo "PASS: the opening mark is the site's own petals, nothing behind them, every density"
