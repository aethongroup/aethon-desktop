#!/usr/bin/env bash
# Build the adaptive launcher icon from the designer's own layers.
#
#   adaptive.sh <foreground.png> <background.png> <res-dir> [legacy-master.png]
#
# An adaptive icon is two layers the launcher masks itself: a foreground the launcher may scale and
# clip, and a background it draws under it. Both are cut at 108dp, and the foreground's own art must
# already sit inside the 66dp safe zone - the designer's export does, so nothing is rescaled here
# beyond the density ladder. The legacy square and round PNGs stay for launchers below API 26.
set -euo pipefail
MAGICK=$(command -v magick || command -v convert) || { echo "COULD-NOT-RUN: no ImageMagick, so the adaptive icon was not measured"; exit 3; }
fg=${1:?foreground}; bg=${2:?background}; res=${3:?res dir}; legacy=${4:-}
tmp=$(mktemp -d)

dims() { local got; got=$("$MAGICK" identify -format '%wx%h' "$1"); [ "$got" = "$3x$4" ] || { echo "FAIL: $2 is $got, expected $3x$4"; exit 1; }; }
has_ink() { # a foreground layer that is blank would ship an invisible icon
  local share
  share=$("$MAGICK" "$1" -alpha extract -format '%[fx:mean]' info:)
  awk -v s="$share" -v l="$2" 'BEGIN{ if (s+0 < 0.01) { printf "FAIL: %s has no ink\n", l; exit 1 } }'
}
# The foreground must be transparent at the corners: a foreground that carries its own plate is the
# white box the designer's split exists to avoid.
corner_clear() {
  local px; px=$("$MAGICK" "$1" -format '%[pixel:p{0,0}]' info:)
  case "$px" in *",0)"|*",0.0)"|*none*) : ;; *) echo "FAIL: $2 has an opaque corner $px - the foreground carries a plate"; exit 1 ;; esac
}
# How much of the 108dp canvas the art's own bounding box fills. The safe zone is 66/108 = 61% of
# the canvas; past about 80% the launcher's mask starts clipping the art, which is the defect the
# designer's split exists to avoid. A mean-alpha reading would say nothing useful about line art.
cover() { # <file> -> width of the ink's bounding box as a share of the canvas
  local w cv
  w=$("$MAGICK" "$1" -alpha extract -threshold 5% -trim -format '%w' info:)
  cv=$("$MAGICK" identify -format '%w' "$1")
  awk -v w="$w" -v cv="$cv" 'BEGIN{printf "%.0f", 100*w/cv}'
}
too_wide() { local p; p=$(cover "$1"); awk -v p="$p" -v l="$2" 'BEGIN{ if (p+0 > 80) { printf "FAIL: %s art fills %s%% of the canvas - the launcher mask will clip it\n", l, p; exit 1 } }'; }

corner_clear "$fg" "foreground"; has_ink "$fg" "foreground"
echo "foreground $("$MAGICK" identify -format '%wx%h' "$fg"), background $("$MAGICK" identify -format '%wx%h' "$bg")"

for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  d=${pair%%:*}; s=${pair##*:}
  px=$(awk -v s="$s" 'BEGIN{printf "%d", 108*s + 0.5}')
  mkdir -p "$res/mipmap-$d"

  f="$res/mipmap-$d/ic_launcher_foreground.png"
  "$MAGICK" "$fg" -resize "${px}x${px}" -background none -gravity center -extent "${px}x${px}" "PNG32:$f"
  dims "$f" "foreground $d" "$px" "$px"; corner_clear "$f" "foreground $d"; has_ink "$f" "foreground $d"

  b="$res/mipmap-$d/ic_launcher_background.png"
  "$MAGICK" "$bg" -resize "${px}x${px}!" -alpha off "PNG24:$b"
  dims "$b" "background $d" "$px" "$px"
  too_wide "$f" "foreground $d"
  echo "  $d: layers ${px}px, foreground art fills $(cover "$f")% of the canvas"
done

mkdir -p "$res/mipmap-anydpi-v26"
for n in ic_launcher ic_launcher_round; do
  cat > "$res/mipmap-anydpi-v26/$n.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
XML
  echo "wrote mipmap-anydpi-v26/$n.xml"
done

if [ -n "$legacy" ]; then
  for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
    d=${pair%%:*}; s=${pair##*:}
    lapx=$(awk -v s="$s" 'BEGIN{printf "%d", 48*s}')
    for n in ic_launcher ic_launcher_round; do
      p="$res/mipmap-$d/$n.png"
      "$MAGICK" "$legacy" -resize "${lapx}x${lapx}" -background none -gravity center -extent "${lapx}x${lapx}" "PNG32:$p"
      dims "$p" "$n $d" "$lapx" "$lapx"
    done
  done
  echo "legacy square and round icons rebuilt from the full-bleed master"
fi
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
echo "PASS: adaptive icon built from the designer's foreground and background, every density, with a monochrome layer"
