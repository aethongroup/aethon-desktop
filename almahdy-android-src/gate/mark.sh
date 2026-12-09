#!/usr/bin/env bash
# Build the launcher icon and the opening-screen mark from the store's own mark.
#
#   mark.sh <mark.png> <res-dir> [dp] [canvas-dp]
#
# The store serves one mark file. Everything in the APK that shows that mark is
# made from it here, so the app cannot open on, or sit on his home screen with,
# a different mark than the site he is looking at:
#
#   mipmap-<d>/ic_launcher.png   48/72/96/144/192 px, the mark's own ink trimmed and
#                                given a small margin, on nothing. There is no plate:
#                                the mark and whatever the launcher puts behind it are
#                                one surface, which is the rule the page's opening mark
#                                already follows. The tile used to be a separate file
#                                that carried its own pale plate, and that plate was the
#                                blue square he complained about.
#   mipmap-<d>/ic_launcher_round.png  the same ink masked to a circle, which is what many
#                                launchers actually draw. It used to be a stale committed
#                                file from before the mark changed.
#   drawable-<d>/splash_mark.png <dp> of ink, full bleed
#   drawable-<d>/splash_icon.png <canvas-dp> canvas, <dp> of ink centred
#
# Every output is checked here, not assumed: the size, a transparent corner (the
# mark this replaces was committed with an opaque blue plate, which is the blue
# square he complained about), and that every fully opaque pixel is the same
# colour - one solid tone, no second tone anywhere.
set -euo pipefail

MAGICK=$(command -v magick || command -v convert) || { echo "FAIL: no ImageMagick"; exit 1; }
src=${1:?source mark}; res=${2:?res dir}; dp=${3:-83}; canvas_dp=${4:-288}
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

  # The tile is the mark's own ink at 86 percent of the tile, so the brick fills the icon instead of
  # sitting inside whatever empty canvas the source file happens to carry, and the corner is checked
  # to be transparent: no plate, on any density.
  inner=$(awk -v l="$lapx" 'BEGIN{printf "%d", l * 0.86 + 0.5}')
  p="$res/mipmap-$d/ic_launcher.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inner}x${inner}" -background none -gravity center -extent "${lapx}x${lapx}" "PNG32:$p"
  dims "$p" "ic_launcher $d" "$lapx" "$lapx"
  corner "$p" "ic_launcher $d"
  one_colour "$p" "ic_launcher $d"

  # Many launchers draw the round icon and ignore the square one, and this file was left over from
  # before the mark changed - so it is written here from the same ink, masked to a circle.
  p="$res/mipmap-$d/ic_launcher_round.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inner}x${inner}" -background none -gravity center -extent "${lapx}x${lapx}" \
    -channel A -fx "hypot(i-(w/2-0.5),j-(h/2-0.5)) <= (w/2-0.5) ? u : 0" +channel "PNG32:$p"
  dims "$p" "ic_launcher_round $d" "$lapx" "$lapx"
  corner "$p" "ic_launcher_round $d"
  one_colour "$p" "ic_launcher_round $d"

  p="$res/drawable-$d/splash_mark.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${inkpx}x${inkpx}" "PNG32:$p"
  dims "$p" "splash_mark $d" "$inkpx" "$inkpx"; corner "$p" "splash_mark $d"; one_colour "$p" "splash_mark $d"

  p="$res/drawable-$d/splash_icon.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${cvpx}x${cvpx}" "PNG32:$p"
  dims "$p" "splash_icon $d" "$cvpx" "$cvpx"; corner "$p" "splash_icon $d"; one_colour "$p" "splash_icon $d"
  echo "  $d: launcher ${lapx}px (round too), mark ${inkpx}px of ink, canvas ${cvpx}px"
done

echo "PASS: launcher icon (square and round) and the opening mark are the store's own mark at $dp dp of ink, one solid colour, transparent at the corner, no plate, every density"
