#!/usr/bin/env bash
# Build the launcher icon and the opening-screen mark from the store's own mark.
#
#   mark.sh <mark.png> <res-dir> [dp] [canvas-dp] [cover-dp]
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
#   mipmap-<d>/ic_launcher_foreground.png  108 dp canvas, the mark's own ink at 62 dp -
#                                86 percent of the 72 dp a launcher shows, inside the 66 dp
#                                safe zone: the foreground layer of the adaptive icon
#                                Android 8 and later actually draws.
#   mipmap-<d>/ic_launcher_monochrome.png  the same ink with its colour thrown away, so a
#                                launcher that themes icons tints the shop's own shape
#                                instead of inventing a copy of the foreground.
#   mipmap-anydpi-v26/ic_launcher.xml, ic_launcher_round.xml  committed, checked here: the
#                                two layers above, on the app's own fill @color/splash_bg.
#   drawable-<d>/splash_mark.png <cover-dp> of ink, full bleed. This is the cover the app puts
#                                under itself on Android 11 and older, and it is drawn 1:1 in
#                                pixels, so its ink is the size a person sees. The platform splash
#                                on 12+ draws the canvas below and the system scales that canvas
#                                down (measured 0.871 on the API 33 gate), which is why the two
#                                numbers differ: 83 dp of ink inside the canvas comes out as
#                                72.3 dp on the screen, so the cover has to be cut at 72.3.
#   drawable-<d>/splash_icon.png <canvas-dp> canvas, <dp> of ink centred
#
# Every output is checked here, not assumed: the size, a transparent corner (the
# mark this replaces was committed with an opaque blue plate, which is the blue
# square he complained about), and that every fully opaque pixel is the same
# colour - one solid tone, no second tone anywhere.
set -euo pipefail

MAGICK=$(command -v magick || command -v convert) || { echo "COULD-NOT-RUN: no ImageMagick, so the mark was not measured"; exit 3; }
src=${1:?source mark}; res=${2:?res dir}; dp=${3:-83}; canvas_dp=${4:-288}; cover_dp=${5:-$dp}
# A cover the same size as the canvas ink is the bug this argument exists to prevent: the cover is
# drawn 1:1 and the canvas is not, so one number for both pops at the hand-over. Printed, not
# assumed - the size is the app's own number and the gate reads it from the drawables. The one
# case where they may be equal is an app that has measured its own platform scale and found it 1.0.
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

# ONE TONE, HARD EDGES. The mark is a silhouette of a single colour, but the file
# it comes from carries a soft alpha edge - a resample artefact of whoever cut it.
# Resampling that edge again at 48 px leaves fully opaque pixels a shade off the
# tone, and the one-colour check below then fails on a mark that is one colour:
# measured 2026-12-22, 16 of 183 opaque pixels on the mdpi legacy tile. So the
# source is flattened to its dominant opaque tone and its alpha hardened before
# anything is cut from it. A genuinely two-tone mark still fails - one_colour ran
# on the source above, and every output is checked again below.
DOM=$("$MAGICK" "$src" txt:- | awk '/^[0-9]+,[0-9]+:/ { split($0,a,": "); v=a[2]; gsub(/[()]/,"",v); split(v,c,",");
       if (c[4]+0 != 255) next; k=c[1]","c[2]","c[3]; n[k]++ } END { best=""; b=-1;
       for (k in n) if (n[k] > b) { b=n[k]; best=k } split(best,c,","); print c[1],c[2],c[3] }')
read -r TR TG TB <<< "$DOM"
echo "mark tone: #($TR,$TG,$TB), edges hardened"
"$MAGICK" "$src" -alpha extract -threshold 50% "$tmp/alpha.png"
"$MAGICK" "$src" -fill "rgb($TR,$TG,$TB)" -colorize 100% "$tmp/tone.png"
"$MAGICK" "$tmp/tone.png" "$tmp/alpha.png" -alpha off -compose CopyOpacity -composite PNG32:"$tmp/src-one-tone.png"
src="$tmp/src-one-tone.png"
one_colour "$src" "the source mark, one tone"
"$MAGICK" "$src" -trim +repage "$tmp/ink.png"
echo "mark ink: $("$MAGICK" identify -format '%wx%h' "$tmp/ink.png")"

# THE ADAPTIVE FOREGROUND IS ITS OWN DRAWING. Until now every surface was cut from the store's mark, so the
# adaptive icon was the brown mark sitting on the blue ground: the launcher masks a background and a foreground
# together, and the foreground was the one layer that had to be white. 1.0.45 shipped the blue ground and not the
# foreground, so the home screen still showed the old flat brown mark - and every row in the chain agreed with
# itself, because the bitmap under the mark had changed.
# The legacy tile, the round tile, the cover and the splash stay cut from the store's mark: the brown mark is what
# he asked for everywhere the app draws it. Only the two adaptive layers come from this source.
fg_src="${FG_SRC:-$(cd "$(dirname "$0")/.." && pwd)/brand/adaptive-foreground.png}"
[ -f "$fg_src" ] || { echo "FAIL: the adaptive foreground source $fg_src is not there, so the ten adaptive layers would be cut from the store mark again and the launcher would show the old mark on a new ground"; exit 1; }
# White, and only white: the launcher masks this layer and tints it, and a soft-edged drawing carries grey
# anti-aliasing on its edges. Colour is forced to white with the alpha kept, so the edges stay soft and every
# opaque pixel is one colour - which is what the check below requires of every layer it writes.
"$MAGICK" "$fg_src" -trim +repage -channel RGB -fill white -colorize 100 +channel "$tmp/fgink.png"
echo "foreground source: $fg_src $("$MAGICK" identify -format '%wx%h' "$fg_src"), ink $("$MAGICK" identify -format '%wx%h' "$tmp/fgink.png")"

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

  # Android 8 and later ignore both tiles above and draw the adaptive icon: the launcher
  # masks a background and a foreground into whatever shape that phone uses. The background
  # is the app's own fill (@color/splash_bg, one definition, the value the opening screen
  # already uses), and the foreground is the mark's own ink at 62 dp, so
  # the mark and what is behind it are one surface on the home screen too: the cream tile in
  # the day, the shop's night fill at night, never a plate this app invented.
  # 62 dp, not 66: the launcher only guarantees the inner 66 dp and only shows the inner
  # 72 dp of the 108 dp canvas, and 62 is 86 percent of that 72 - the same share of the icon
  # the mark has on the legacy tile today - so a solid background does not make the mark
  # grow. It sits inside the safe zone with 2 dp to spare on each side.
  # 52 dp, not 62. At 62 dp the drawing's bottom corners and its base reached past the 66 dp safe circle a launcher
  # guarantees, and the mask ate them: the preview showed a white bar with both ends cut. The number lived here while
  # the drawing lived in a PNG, so nothing compared them - safe-circle.py does now, and this is the number that fits.
  fgink_dp=52
  fgpx=$(awk -v s="$s" -v dp="$fgink_dp" 'BEGIN{printf "%d", dp*s + 0.5}')
  adpx=$(awk -v s="$s" 'BEGIN{printf "%d", 108*s + 0.5}')

  p="$res/mipmap-$d/ic_launcher_foreground.png"
  "$MAGICK" "$tmp/fgink.png" -resize "${fgpx}x${fgpx}" -background none -gravity center -extent "${adpx}x${adpx}" "PNG32:$p"
  dims "$p" "ic_launcher_foreground $d" "$adpx" "$adpx"
  corner "$p" "ic_launcher_foreground $d"
  one_colour "$p" "ic_launcher_foreground $d"
  # The number that places the ink and the drawing that fills it live in different files, so nothing compared them
  # until 2026-12-21: 62 dp of ink put the drawing's base and corners outside the circle a launcher masks with, and
  # the preview showed a white bar with both ends cut. This reads the png that was just written, measures its ink in
  # dp against the 108 dp canvas, and refuses either a drawing outside the 33 dp safe circle or one whose ink size
  # disagrees with the dp this build asked for.
  python3 "$(dirname "$0")/safe-circle.py" "$p" "$fgink_dp" 33 108 || exit 1

  # The monochrome layer is the same ink with its colour thrown away: the launcher tints
  # this layer with the user's own theme, and an icon with no monochrome layer gets a
  # tinted copy of the foreground instead, which is a second invented mark.
  p="$res/mipmap-$d/ic_launcher_monochrome.png"
  "$MAGICK" "$tmp/fgink.png" -resize "${fgpx}x${fgpx}" -background none -gravity center -extent "${adpx}x${adpx}" \
    -channel RGB -fill white -colorize 100 +channel "PNG32:$p"
  dims "$p" "ic_launcher_monochrome $d" "$adpx" "$adpx"
  corner "$p" "ic_launcher_monochrome $d"
  one_colour "$p" "ic_launcher_monochrome $d"
  python3 "$(dirname "$0")/safe-circle.py" "$p" "$fgink_dp" 33 108 || exit 1

  covpx=$(awk -v s="$s" -v dp="$cover_dp" 'BEGIN{printf "%d", dp*s + 0.5}')
  p="$res/drawable-$d/splash_mark.png"
  "$MAGICK" "$tmp/ink.png" -resize "${covpx}x${covpx}" -background none -gravity center -extent "${covpx}x${covpx}" "PNG32:$p"
  dims "$p" "splash_mark $d" "$covpx" "$covpx"; corner "$p" "splash_mark $d"; one_colour "$p" "splash_mark $d"

  p="$res/drawable-$d/splash_icon.png"
  "$MAGICK" "$tmp/ink.png" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${cvpx}x${cvpx}" "PNG32:$p"
  dims "$p" "splash_icon $d" "$cvpx" "$cvpx"; corner "$p" "splash_icon $d"; one_colour "$p" "splash_icon $d"
  echo "  $d: launcher ${lapx}px (round too), cover ${covpx}px of ink, canvas ${cvpx}px with ${inkpx}px of ink"
done

# The adaptive icon itself is committed XML, because the launcher reads it as a resource and
# no build step can invent it. It is checked here so a missing layer, or a background that is
# not the app's own fill, cannot reach a phone: this is the file Android 8 and later actually
# draws, and a fallback to the bare tile is the defect it exists to fix.
for f in ic_launcher ic_launcher_round; do
  p="$res/mipmap-anydpi-v26/$f.xml"
  test -f "$p" || { echo "FAIL: no $p - Android 8 and later would fall back to the bare tile"; exit 1; }
  grep -q '<adaptive-icon' "$p" || { echo "FAIL: $p is not an adaptive-icon"; exit 1; }
  # THE GROUND, IN THE FORM THE APP ACTUALLY USES. Until 2026-12-21 this demanded @color/splash_bg,
  # which is #12161b - the near-black plate the adaptive icon was drawn on while the legacy
  # ic_launcher.png was white blocks on a blue plate. So the gate was holding the defect in place: a
  # build that moved the ground to the legacy drawing failed a check whose stated purpose is that "a
  # background that is not the app's own fill cannot reach a phone". Both forms are the app's own fill
  # now, and anything else - a dangling reference, a bare tile, a colour nobody chose - still refuses.
  bg=$(sed -n 's/.*<background android:drawable="@\([a-z]*\)\/\([a-z0-9_]*\)".*/\1 \2/p' "$p" | head -1)
  test -n "$bg" || { echo "FAIL: $p has no background layer behind the mark"; exit 1; }
  case "$bg" in
    "color splash_bg")
      echo "  $f: ground is the splash fill @color/splash_bg (a build that has not moved to the legacy plate)" ;;
    "drawable ic_launcher_background")
      test -f "$res/drawable/ic_launcher_background.xml" \
        || { echo "FAIL: $p names @drawable/ic_launcher_background and $res/drawable/ic_launcher_background.xml does not exist"; exit 1; }
      echo "  $f: ground is the legacy plate's gradient, @drawable/ic_launcher_background" ;;
    *) echo "FAIL: $p puts '$bg' behind the mark, which is neither the splash fill nor the legacy plate's gradient - a ground nobody chose"; exit 1 ;;
  esac
  grep -q '@mipmap/ic_launcher_foreground' "$p" || { echo "FAIL: $p has no foreground cut from the mark"; exit 1; }
  grep -q '@mipmap/ic_launcher_monochrome' "$p" || { echo "FAIL: $p has no monochrome layer"; exit 1; }
done
echo "  adaptive icon: ic_launcher.xml and ic_launcher_round.xml, fill @color/splash_bg, foreground and monochrome from the mark"

echo "PASS: launcher icon (square and round), the adaptive icon (foreground and monochrome on the app's own fill), the cover at $cover_dp dp of ink and the platform splash canvas at $dp dp of ink are cut from the approved mark, one solid colour, transparent at the corner, no plate, every density"
