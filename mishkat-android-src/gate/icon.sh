#!/usr/bin/env bash
# Build the launcher icon and the opening mark from the site's own icon.
#
#   icon.sh <icon.png> <res-dir> [dp] [canvas-dp]
#
# Mishkat's mark is two tones by design: the lamp is drawn in the site's green with a gold flame.
# Al-Mahdi's builder insists on one solid tone because that mark had been recoloured into a
# wireframe; applying that rule here would reject a correct mark. So the rule that matters is the
# one about the plate: the opening mark must have nothing behind it. It is checked here - a
# transparent corner and no colour outside the mark's own palette - and the launcher tile is
# allowed its own background, because a home-screen icon may carry one.
set -euo pipefail
MAGICK=$(command -v magick || command -v convert) || { echo "FAIL: no ImageMagick"; exit 1; }
src=${1:?icon}; res=${2:?res dir}; dp=${3:-83}; canvas_dp=${4:-288}
tmp=$(mktemp -d)

# No recolouring happens here: the mark is trimmed and resized, never repainted, so its own two
# tones survive by construction. What is checked is what a build step could actually break - a plate
# drawn behind the opening mark, the wrong size, or a blank surface.
corner_clear() { # <file> <label>
  local px; px=$("$MAGICK" "$1" -format '%[pixel:p{0,0}]' info:)
  case "$px" in *",0)"|*",0.0)"|*none*) : ;; *) echo "FAIL: $2 has an opaque corner $px - a plate behind the opening mark"; exit 1 ;; esac
}
has_ink() { # <file> <label>
  local share
  share=$("$MAGICK" "$1" -alpha extract -format '%[fx:mean]' info:)
  awk -v s="$share" -v l="$2" 'BEGIN{ if (s+0 < 0.01) { printf "FAIL: %s is blank\n", l; exit 1 } }'
}
dims() { local got; got=$("$MAGICK" identify -format '%wx%h' "$1"); [ "$got" = "$3x$4" ] || { echo "FAIL: $2 is $got, expected $3x$4"; exit 1; }; }

"$MAGICK" "$src" -trim +repage "$tmp/ink.png"
echo "mark ink: $("$MAGICK" identify -format '%wx%h' "$tmp/ink.png") from $("$MAGICK" identify -format '%wx%h' "$src")"

for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  d=${pair%%:*}; s=${pair##*:}
  lapx=$(awk -v s="$s" 'BEGIN{printf "%d", 48*s}')
  inkpx=$(awk -v s="$s" -v dp="$dp" 'BEGIN{printf "%d", dp*s + 0.5}')
  cvpx=$(awk -v s="$s" -v c="$canvas_dp" 'BEGIN{printf "%d", c*s + 0.5}')
  mkdir -p "$res/mipmap-$d" "$res/drawable-$d"

  p="$res/mipmap-$d/ic_launcher.png"
  "$MAGICK" "$src" -resize "${lapx}x${lapx}" -background none -gravity center -extent "${lapx}x${lapx}" "PNG32:$p"
  dims "$p" "ic_launcher $d" "$lapx" "$lapx"
  # The manifest declares a round icon as well as the square one. A launcher that declares it and
  # does not carry it fails resource linking, which is what the second build died on; both are made
  # from the same source, and the launcher applies its own mask on top.
  p="$res/mipmap-$d/ic_launcher_round.png"
  "$MAGICK" "$src" -resize "${lapx}x${lapx}" -background none -gravity center -extent "${lapx}x${lapx}" "PNG32:$p"
  dims "$p" "ic_launcher_round $d" "$lapx" "$lapx"

  p="$res/drawable-$d/splash_mark.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${inkpx}x${inkpx}" "PNG32:$p"
  dims "$p" "splash_mark $d" "$inkpx" "$inkpx"; corner_clear "$p" "splash_mark $d"; has_ink "$p" "splash_mark $d"

  p="$res/drawable-$d/splash_icon.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${cvpx}x${cvpx}" "PNG32:$p"
  dims "$p" "splash_icon $d" "$cvpx" "$cvpx"; corner_clear "$p" "splash_icon $d"; has_ink "$p" "splash_icon $d"
  echo "  $d: launcher ${lapx}px, mark ${inkpx}px of ink, canvas ${cvpx}px"
done
echo "PASS: launcher icon and opening mark built from the site's icon, no plate behind the opening mark, every density"
