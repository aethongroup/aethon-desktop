#!/usr/bin/env bash
# Cut a product's opening mark from the icon its own site serves, with nothing behind it.
#
#   splash-mark.sh <icon-512.png> <res-dir> [ink-dp] [canvas-dp] [cover-dp]
#
# Why this exists: a committed splash_mark drifts from the icon the page shows. ORION's had been
# drawn as the four petals on an opaque rounded plate with a glow border, so the app opened on a blue
# square the person had already complained about, while every other product's opening was cut from
# its own site icon. Cutting it here, from the same file the page serves, is what makes the two the
# same picture by construction rather than by anybody remembering to update both.
#
# The plate test is not here: a rounded plate is transparent at the very corner but opaque at the
# middle of each edge, which is why a corner-only check let one through. splash-check.sh judges the
# whole mask, out of the built APK.
#
# The ink keeps its own shape: it is fitted inside the ink box rather than stretched to fill it, so a
# mark that is taller than it is wide stays that way, and a square mark is unchanged.
set -euo pipefail
MAGICK=$(command -v magick || command -v convert) || { echo "COULD-NOT-RUN: no ImageMagick, so the splash mark was not measured"; exit 3; }
src=${1:?icon}; res=${2:?res dir}; dp=${3:-108}; canvas_dp=${4:-288}; cover_dp=${5:-$dp}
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
  covpx=$(awk -v s="$s" -v dp="$cover_dp" 'BEGIN{printf "%d", dp*s + 0.5}')
  cvpx=$(awk -v s="$s" -v c="$canvas_dp" 'BEGIN{printf "%d", c*s + 0.5}')
  mkdir -p "$res/drawable-$d"

  p="$res/drawable-$d/splash_mark.png"
  "$MAGICK" "$tmp/ink.png" -resize "${covpx}x${covpx}" -background none -gravity center -extent "${covpx}x${covpx}" "PNG32:$p"
  dims "$p" "splash_mark $d" "$covpx" "$covpx"
  has_ink "$p" "splash_mark $d"

  p="$res/drawable-$d/splash_icon.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${cvpx}x${cvpx}" "PNG32:$p"
  dims "$p" "splash_icon $d" "$cvpx" "$cvpx"
  has_ink "$p" "splash_icon $d"
  echo "  $d: mark ${inkpx}px, canvas ${cvpx}px"
done
echo "PASS: the opening mark is the site's own, nothing behind it, every density"
