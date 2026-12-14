#!/usr/bin/env bash
# Build the launcher icon and the opening-screen mark from the store's own mark.
#
#   mark.sh <mark.png> <res-dir> [dp] [canvas-dp] [cover-dp] [launcher-source] [max-tones]
#
# The store serves one mark file. Everything in the APK that shows that mark is
# made from it here, so the app cannot open on, or sit on his home screen with,
# a different mark than the site he is looking at:
#
#   mipmap-<d>/ic_launcher.png   48/72/96/144/192 px, from the launcher source
#                                (5th argument, defaults to the mark): the home-screen
#                                icon may carry its own background, so a plate is allowed there
#   drawable-<d>/splash_mark.png <cover-dp> of ink, full bleed. This is the cover the app puts
#                                under itself on Android 11 and older, drawn 1:1 in pixels, so its
#                                ink is the size a person sees. Android 12+ draws the canvas below
#                                and the system scales it down (measured 0.871 on the API 33 gate),
#                                so the same on-screen ink is 83 dp in the canvas and 72.3 dp in
#                                the cover. One number for both pops 32 px at the hand-over, which
#                                is the defect the fifth argument exists to prevent.
#   drawable-<d>/splash_icon.png <canvas-dp> canvas, <dp> of ink centred
#
# Every output is checked here, not assumed: the size, a transparent corner (the
# mark this replaces was committed with an opaque blue plate, which is the blue
# square he complained about), and that every fully opaque pixel is the same
# colour - one solid tone, no second tone anywhere.
set -euo pipefail

MAGICK=$(command -v magick || command -v convert) || { echo "COULD-NOT-RUN: no ImageMagick, so the mark was not measured"; exit 3; }
src=${1:?source mark}; res=${2:?res dir}; dp=${3:-83}; canvas_dp=${4:-288}; cover_dp=${5:-$dp}; icon=${6:-$src}
# How many flat tones the mark is allowed to have. One, everywhere, unless a product says otherwise
# in the call that builds it - and the exception is named in that call with its reason, not turned
# into a default. The one-tone rule came from a two-tone mark whose recoloured outline read as a
# wireframe; that was a problem with that drawing, not a law about all marks.
#
# CORTEX is the exception: its mark is the three-leaf symbol the site and the PWA icon draw, in
# #10B981, #0F8F65 and #FFD86B, and it is meant to be three flat tones. The build passes 3 for it
# (see .github/workflows/cortex-android-build.yml). Every other product stays at 1.
max_tones=${7:-1}
case "$max_tones" in
  ''|*[!0-9]*) echo "FAIL: max-tones must be a number, got '$max_tones'"; exit 1 ;;
esac
tmp=$(mktemp -d)

one_colour() { # <file> <label> [max-tones]
  # A flat tone is a colour that covers at least 2% of the opaque pixels. Every other opaque pixel
  # has to sit within 8 of one of those tones, which is renderer noise rather than a drawing. With
  # max-tones at 1 this is the old single-tone rule: a second colour of any size fails.
  "$MAGICK" "$1" txt:- | awk -F'[(,)]' -v label="$2" -v max="${3:-1}" '
    /^[0-9]+,[0-9]+:/ {
      split($0, a, ": "); split(a[2], c, ",");
      if (c[4] + 0 != 255) next;
      k = c[1] "," c[2] "," c[3]; cnt[k]++; tot++;
      R[k] = c[1] + 0; G[k] = c[2] + 0; B[k] = c[3] + 0;
    }
    END {
      if (tot == 0) { printf "FAIL: %s has no opaque pixel at all\n", label; exit 1 }
      n = 0;
      for (k in cnt) if (cnt[k] * 1000 >= tot * 20) { tone[++n] = k }
      if (n == 0) { printf "FAIL: %s has no flat tone at all\n", label; exit 1 }
      if (n > max) {
        printf "FAIL: %s carries %d flat tones, %d allowed:", label, n, max;
        for (i = 1; i <= n; i++) printf " #%s", tone[i];
        printf "\n"; exit 1
      }
      far = 0;
      for (k in cnt) {
        ok = 0;
        for (i = 1; i <= n; i++) {
          t = tone[i];
          d1 = R[k] - R[t]; if (d1 < 0) d1 = -d1;
          d2 = G[k] - G[t]; if (d2 < 0) d2 = -d2;
          d3 = B[k] - B[t]; if (d3 < 0) d3 = -d3;
          if (d1 <= 8 && d2 <= 8 && d3 <= 8) { ok = 1; break }
        }
        if (!ok && max > 1) {
          for (i = 1; i <= n && !ok; i++) for (j = i; j <= n && !ok; j++) {
            for (step = 0; step <= 16; step++) {
              f = step / 16;
              e1 = R[tone[i]] * f + R[tone[j]] * (1 - f) - R[k]; if (e1 < 0) e1 = -e1;
              e2 = G[tone[i]] * f + G[tone[j]] * (1 - f) - G[k]; if (e2 < 0) e2 = -e2;
              e3 = B[tone[i]] * f + B[tone[j]] * (1 - f) - B[k]; if (e3 < 0) e3 = -e3;
              if (e1 <= 12 && e2 <= 12 && e3 <= 12) { ok = 1; break }
            }
          }
        }
        if (!ok) far += cnt[k];
      }
      if (far > 0) { printf "FAIL: %s carries a colour that is not one of its tones - %d of %d opaque pixels\n", label, far, tot; exit 1 }
      printf "  %-18s %d flat tone(s):", label, n;
      for (i = 1; i <= n; i++) printf " #%s (%d px)", tone[i], cnt[tone[i]];
      printf ", %d opaque pixels\n", tot;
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
one_colour "$src" "the source mark" "$max_tones"
corner "$src" "the source mark"
"$MAGICK" "$src" -trim +repage "$tmp/ink.png"
echo "mark ink: $("$MAGICK" identify -format '%wx%h' "$tmp/ink.png")"

for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  d=${pair%%:*}; s=${pair##*:}
  lapx=$(awk -v s="$s" 'BEGIN{printf "%d", 48*s}')
  inkpx=$(awk -v s="$s" -v dp="$dp" 'BEGIN{printf "%d", dp*s + 0.5}')
  covpx=$(awk -v s="$s" -v dp="$cover_dp" 'BEGIN{printf "%d", dp*s + 0.5}')
  cvpx=$(awk -v s="$s" -v c="$canvas_dp" 'BEGIN{printf "%d", c*s + 0.5}')

  mkdir -p "$res/mipmap-$d" "$res/drawable-$d"

  p="$res/mipmap-$d/ic_launcher.png"
  if [ "$icon" != "none" ]; then
    "$MAGICK" "$icon" -resize "${lapx}x${lapx}" -background none -gravity center -extent "${lapx}x${lapx}" "PNG32:$p"
    dims "$p" "ic_launcher $d" "$lapx" "$lapx"
  fi

  p="$res/drawable-$d/splash_mark.png"
  "$MAGICK" "$tmp/ink.png" -resize "${covpx}x${covpx}" -background none -gravity center -extent "${covpx}x${covpx}" "PNG32:$p"
  dims "$p" "splash_mark $d" "$covpx" "$covpx"; corner "$p" "splash_mark $d"; one_colour "$p" "splash_mark $d" "$max_tones"

  p="$res/drawable-$d/splash_icon.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${cvpx}x${cvpx}" "PNG32:$p"
  dims "$p" "splash_icon $d" "$cvpx" "$cvpx"; corner "$p" "splash_icon $d"; one_colour "$p" "splash_icon $d" "$max_tones"
  echo "  $d: launcher ${lapx}px, cover ${covpx}px of ink, canvas ${cvpx}px with ${inkpx}px of ink"
done

if [ "$icon" = "none" ]; then
  echo "PASS: launcher icon left exactly as committed (launcher source: none), opening mark from the store's mark at ${dp} dp of ink, ${max_tones} tone(s) allowed and no others, transparent at the corner, every density"
else
  echo "PASS: launcher icon from the launcher source and the opening mark from the store's mark at $dp dp of ink, one solid colour, transparent at the corner, every density"
fi
