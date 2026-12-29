#!/usr/bin/env bash
# Build the launcher icon and the opening mark from the site's own artwork.
#
#   icon.sh <icon.png> <res-dir> [dp] [canvas-dp] [mark-light.svg] [mark-dark.svg]
#
# Nur's mark is two tones by design: the lamp is drawn in the site's green with a gold flame.
# Al-Mahdi's builder insists on one solid tone because that mark had been recoloured into a
# wireframe; applying that rule here would reject a correct mark. So the rule that matters is the
# one about the plate: the opening mark must have nothing behind it. It is checked here - a
# transparent corner and no colour outside the mark's own palette - and the launcher tile is
# allowed its own background, because a home-screen icon may carry one.
#
# Since v161 the opening mark is the site's own mark.svg, not the launcher tile: the arch on the
# shop's fill. The tile is still what the launcher shows. The mark is rendered from the site's file
# at each density into a static bitmap rather than shipped as a vector, because the system inflates
# the starting window in its own process and a layer-list of bitmaps has nothing to load - the same
# reason the mark was a bitmap when it was cut from the tile.
set -euo pipefail
MAGICK=$(command -v magick || command -v convert) || { echo "COULD-NOT-RUN: no ImageMagick, so the icon was not measured"; exit 3; }
RSVG=$(command -v rsvg-convert || true)
src=${1:?icon}; res=${2:?res dir}; dp=${3:-83}; canvas_dp=${4:-288}
mark_light=${5:-}
mark_dark=${6:-}
tmp=$(mktemp -d)

# No recolouring happens here: the mark is trimmed and resized, never repainted, so its own two
# tones survive by construction. What is checked is what a build step could actually break - a plate
# drawn behind the opening mark, the wrong size, or a blank surface.
corner_clear() { # <file> <label>
  # Four corners, not one. A plate that covers everything except the top-left pixel is still a plate,
  # and the single-pixel version of this check passed it while the row's own sentence claimed there was
  # nothing behind the mark.
  local px w h x y
  read -r w h <<<"$("$MAGICK" identify -format '%w %h' "$1")"
  for corner in "0,0" "$((w-1)),0" "0,$((h-1))" "$((w-1)),$((h-1))"; do
    px=$("$MAGICK" "$1" -format "%[pixel:p{${corner}}]" info:)
    case "$px" in *",0)"|*",0.0)"|*none*) : ;; *) echo "FAIL: $2 has an opaque corner $px at ${corner} - a plate behind the opening mark"; exit 1 ;; esac
  done
}
no_plate() { # <file> <label>: the mark must not be sitting on a filled rectangle
  # The corners alone cannot tell a mark on transparency from a mark on a plate that is transparent
  # only at its corners. What separates them is how much of the surface is opaque at all: a drawn mark
  # is a fraction of its box, a plate is all of it. Nur's own mark measures well under half.
  local share
  share=$("$MAGICK" "$1" -alpha extract -format '%[fx:mean]' info:)
  echo "  $2: $(awk -v s="$share" 'BEGIN{printf "%.3f", s}') of the surface opaque"
  awk -v s="$share" -v l="$2" 'BEGIN{ if (s+0 > 0.90) { printf "FAIL: %s is %.0f%% opaque, so it is a filled plate and not a mark on nothing\n", l, s*100; exit 1 } }'
}
has_ink() { # <file> <label>
  local share
  share=$("$MAGICK" "$1" -alpha extract -format '%[fx:mean]' info:)
  awk -v s="$share" -v l="$2" 'BEGIN{ if (s+0 < 0.01) { printf "FAIL: %s is blank\n", l; exit 1 } }'
}
dims() { local got; got=$("$MAGICK" identify -format '%wx%h' "$1"); [ "$got" = "$3x$4" ] || { echo "FAIL: $2 is $got, expected $3x$4"; exit 1; }; }

# An SVG is rasterised once, here, and the result is checked before anything is built from it.
# ImageMagick only renders SVG through a delegate, and on a runner without one it produces a blank
# image and says nothing - 1.0.3 died at "night splash_mark mdpi is blank" when the real fault was
# that the runner could not turn an SVG into pixels at all. rsvg-convert is the rasteriser when it
# is there; when it is not, the failure says so instead of blaming the mark.
rasterise() { # <svg-or-png> <px> <out.png>
  local src="$1" px="$2" out="$3" share
  case "$src" in
    *.svg)
      if [ -n "$RSVG" ]; then
        "$RSVG" -w "$px" -h "$px" -o "$out" "$src" || { echo "FAIL: rsvg-convert could not read $src"; exit 1; }
      else
        "$MAGICK" -background none -density 600 "$src" -resize "${px}x${px}" "PNG32:$out" || { echo "FAIL: ImageMagick could not read $src"; exit 1; }
      fi
      share=$("$MAGICK" "$out" -alpha extract -format '%[fx:mean]' info:)
      awk -v s="$share" -v f="$src" 'BEGIN{ if (s+0 < 0.01) { printf "FAIL: nothing came out of %s - this runner has no SVG rasteriser that works, so the mark cannot be judged\n", f; exit 1 } }'
      ;;
    *) cp "$src" "$out" ;;
  esac
}

"$MAGICK" "$src" -trim +repage "$tmp/ink.png"
echo "mark ink: $("$MAGICK" identify -format '%wx%h' "$tmp/ink.png") from $("$MAGICK" identify -format '%wx%h' "$src")"

# The opening mark, when the site ships one: rendered whole, not trimmed, so the padding the
# designer drew around the arch is kept and the mark sits at the size the site uses.
ML=""; MD=""
if [ -n "$mark_light" ]; then
  [ -f "$mark_light" ] || { echo "FAIL: no mark at $mark_light"; exit 1; }
  echo "opening mark comes from the site's own $mark_light"
  [ -z "$mark_dark" ] || [ -f "$mark_dark" ] || { echo "FAIL: no night mark at $mark_dark"; exit 1; }
  rasterise "$mark_light" 1024 "$tmp/mark-light.png"; ML="$tmp/mark-light.png"
  echo "  light mark rasterised: $("$MAGICK" identify -format '%wx%h' "$ML")"
  if [ -n "$mark_dark" ]; then
    rasterise "$mark_dark" 1024 "$tmp/mark-dark.png"; MD="$tmp/mark-dark.png"
    echo "  night mark rasterised: $("$MAGICK" identify -format '%wx%h' "$MD")"
  fi
fi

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
  p2="$res/drawable-$d/splash_icon.png"
  if [ -n "$mark_light" ]; then
    mkdir -p "$res/drawable-night-$d"
    "$MAGICK" -background none "$ML" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${inkpx}x${inkpx}" "PNG32:$p"
    "$MAGICK" -background none "$ML" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${cvpx}x${cvpx}" "PNG32:$p2"
    if [ -n "$MD" ]; then
      "$MAGICK" -background none "$MD" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${inkpx}x${inkpx}" "PNG32:$res/drawable-night-$d/splash_mark.png"
      "$MAGICK" -background none "$MD" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${cvpx}x${cvpx}" "PNG32:$res/drawable-night-$d/splash_icon.png"
      dims "$res/drawable-night-$d/splash_mark.png" "night splash_mark $d" "$inkpx" "$inkpx"
      corner_clear "$res/drawable-night-$d/splash_mark.png" "night splash_mark $d"
      no_plate "$res/drawable-night-$d/splash_mark.png" "night splash_mark $d"
      has_ink "$res/drawable-night-$d/splash_mark.png" "night splash_mark $d"
    fi
  else
    "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${inkpx}x${inkpx}" "PNG32:$p"
    "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${cvpx}x${cvpx}" "PNG32:$p2"
  fi
  dims "$p" "splash_mark $d" "$inkpx" "$inkpx"; corner_clear "$p" "splash_mark $d"; no_plate "$p" "splash_mark $d"; has_ink "$p" "splash_mark $d"
  dims "$p2" "splash_icon $d" "$cvpx" "$cvpx"; corner_clear "$p2" "splash_icon $d"; has_ink "$p2" "splash_icon $d"
  echo "  $d: launcher ${lapx}px, mark ${inkpx}px of ink, canvas ${cvpx}px"
done
# THE SAME ICON AN HOUR LATER MUST BE THE SAME FILE. The runner's ImageMagick stamps tIME and
# date:create/date:modify into every PNG it writes - measured 2026-12-30 on run 52625409411's own
# nur-regenerated-icons artifact, where mipmap-mdpi/ic_launcher_foreground.png carried
# IHDR cHRM bKGD tIME tEXt tEXt tEXt IDAT IEND while the same generator run outside the runner wrote
# IHDR cHRM bKGD IDAT IEND. That is why committing the artifact's bytes did not make the tree gate
# pass: the next build stamped a new time. Rewrite them without the timestamps before anything compares.
ICONS=()
while IFS= read -r f; do ICONS+=("$f"); done < <(find "$res" \( -name 'ic_launcher*.png' -o -name 'splash_icon.png' -o -name 'splash_mark.png' \) | sort)
if [ "${#ICONS[@]}" -gt 0 ]; then
  bash "$(dirname "$0")/../../tools/release/png-canonical.sh" "${ICONS[@]}" || exit $?
fi
echo "PASS: launcher icon and opening mark built from the site's icon, no plate behind the opening mark, every density"
