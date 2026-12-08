#!/usr/bin/env bash
# Build the launcher icon and the opening-screen mark from the store's own mark.
#
#   mark.sh <mark.png> <res-dir> [dp] [canvas-dp]
#
# The store serves one mark file. Everything in the APK that shows that mark is
# made from it here, so the app cannot open on, or sit on his home screen with,
# a different mark than the site he is looking at:
#
#   mipmap-<d>/ic_launcher.png   48/72/96/144/192 px, from the launcher source
#                                (5th argument, defaults to the mark): the home-screen
#                                icon may carry its own background, so a plate is allowed there
#   drawable-<d>/splash_mark.png <dp> of ink, full bleed
#   drawable-<d>/splash_icon.png <canvas-dp> canvas, <dp> of ink centred
#
# Every output is checked here, not assumed: the size, a transparent corner (the
# mark this replaces was committed with an opaque blue plate, which is the blue
# square he complained about), and that every fully opaque pixel is the same
# colour - one solid tone, no second tone anywhere.
set -euo pipefail

MAGICK=$(command -v magick || command -v convert) || { echo "FAIL: no ImageMagick"; exit 1; }
src=${1:?source mark}; res=${2:?res dir}; dp=${3:-83}; canvas_dp=${4:-288}; icon=${5:-$src}
tmp=$(mktemp -d)

one_colour() { # <file> <label>
  # One solid tone: a dominant opaque colour, nothing far from it, and only
  # renderer noise beside it. The mark this replaces was two tones (light
  # bricks inside dark outlines), which is what read as a wireframe once the
  # outline was recoloured - so a second tone has to fail here, and two stray
  # pixels one unit off the fill must not.
  "$MAGICK" "$1" txt:- | awk -F'[(,)]' -v label="$2" '
    /^[0-9]+,[0-9]+:/ {
      split($0, a, ": "); split(a[2], c, ",");
      if (c[4] + 0 != 255) next;
      k = c[1] "," c[2] "," c[3]; cnt[k]++; tot++;
      R[k] = c[1] + 0; G[k] = c[2] + 0; B[k] = c[3] + 0;
    }
    END {
      if (tot == 0) { printf "FAIL: %s has no opaque pixel at all\n", label; exit 1 }
      dom = ""; best = -1;
      for (k in cnt) if (cnt[k] > best) { best = cnt[k]; dom = k }
      off = 0; far = 0;
      for (k in cnt) if (k != dom) {
        off += cnt[k];
        d1 = R[k] - R[dom]; if (d1 < 0) d1 = -d1;
        d2 = G[k] - G[dom]; if (d2 < 0) d2 = -d2;
        d3 = B[k] - B[dom]; if (d3 < 0) d3 = -d3;
        if (d1 > 8 || d2 > 8 || d3 > 8) far += cnt[k];
      }
      if (far > 0) { printf "FAIL: %s carries a second tone - %d of %d opaque pixels are a different colour\n", label, far, tot; exit 1 }
      if (off * 1000 > tot * 5) { printf "FAIL: %s is not one solid colour - %d of %d opaque pixels are off #%s\n", label, off, tot, dom; exit 1 }
      printf "  %-18s one solid colour #%s, %d of %d opaque pixels%s\n", label, dom, best, tot, (off ? " (" off " within renderer noise)" : "");
    }'
}

corner() { # <file> <label>
  local px
  px=$("$MAGICK" "$1" -format '%[pixel:p{0,0}]' info:)
  case "$px" in
    *",0)"|*",0.0)"|*none*) : ;;
    *) echo "FAIL: $2 has an opaque corner $px - a plate"; exit 1 ;;
  esac
}

dims() { # <file> <label> <w> <h>
  local got
  got=$("$MAGICK" identify -format '%wx%h' "$1")
  [ "$got" = "$3x$4" ] || { echo "FAIL: $2 is $got, expected $3x$4"; exit 1; }
}

echo "mark source: $src $("$MAGICK" identify -format '%wx%h' "$src") md5 $(md5sum "$src" | cut -d' ' -f1)"
# A launcher source of `none` means the committed mipmap ic_launcher.png files are the
# launcher icon and this script must not touch them. CORTEX needs that: its approved
# launcher is the mark on transparency (mean alpha 0.294) and the store's design file is
# an opaque tile (0.986), so generating the launcher from the design file does not
# restyle the icon, it replaces it - run 48104961057 measured AE=17871 of 36864 pixels.
if [ "$icon" = "none" ]; then
  echo "launcher source: none - the committed mipmap ic_launcher.png files are left as they are"
  for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
    d=${pair%%:*}; s=${pair##*:}
    lapx=$(awk -v s="$s" 'BEGIN{printf "%d", 48*s}')
    [ -s "$res/mipmap-$d/ic_launcher.png" ] \
      || { echo "FAIL: launcher source none, but $res/mipmap-$d/ic_launcher.png is missing"; exit 1; }
    dims "$res/mipmap-$d/ic_launcher.png" "ic_launcher $d (committed)" "$lapx" "$lapx"
  done
else
echo "launcher source: $icon $("$MAGICK" identify -format '%wx%h' "$icon") md5 $(md5sum "$icon" | cut -d' ' -f1)"
[ "$("$MAGICK" "$icon" -format '%[fx:mean]' info:)" != "0" ] || { echo "FAIL: the launcher source is blank"; exit 1; }
fi
one_colour "$src" "the source mark"
corner "$src" "the source mark"
"$MAGICK" "$src" -trim +repage "$tmp/ink.png"
echo "mark ink: $("$MAGICK" identify -format '%wx%h' "$tmp/ink.png")"

for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  d=${pair%%:*}; s=${pair##*:}
  lapx=$(awk -v s="$s" 'BEGIN{printf "%d", 48*s}')
  inkpx=$(awk -v s="$s" -v dp="$dp" 'BEGIN{printf "%d", dp*s + 0.5}')
  cvpx=$(awk -v s="$s" -v c="$canvas_dp" 'BEGIN{printf "%d", c*s + 0.5}')

  mkdir -p "$res/mipmap-$d" "$res/drawable-$d"

  p="$res/mipmap-$d/ic_launcher.png"
  if [ "$icon" != "none" ]; then
    "$MAGICK" "$icon" -resize "${lapx}x${lapx}" -background none -gravity center -extent "${lapx}x${lapx}" "PNG32:$p"
    dims "$p" "ic_launcher $d" "$lapx" "$lapx"
  fi

  p="$res/drawable-$d/splash_mark.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${inkpx}x${inkpx}" "PNG32:$p"
  dims "$p" "splash_mark $d" "$inkpx" "$inkpx"; corner "$p" "splash_mark $d"; one_colour "$p" "splash_mark $d"

  p="$res/drawable-$d/splash_icon.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${cvpx}x${cvpx}" "PNG32:$p"
  dims "$p" "splash_icon $d" "$cvpx" "$cvpx"; corner "$p" "splash_icon $d"; one_colour "$p" "splash_icon $d"
  echo "  $d: launcher ${lapx}px, mark ${inkpx}px of ink, canvas ${cvpx}px"
done

if [ "$icon" = "none" ]; then
  echo "PASS: launcher icon left exactly as committed (launcher source: none), opening mark from the store's mark at $dp dp of ink, one solid colour, transparent at the corner, every density"
else
  echo "PASS: launcher icon from the launcher source and the opening mark from the store's mark at $dp dp of ink, one solid colour, transparent at the corner, every density"
fi
