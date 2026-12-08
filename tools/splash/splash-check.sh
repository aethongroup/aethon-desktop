#!/usr/bin/env bash
# Read a product's opening mark out of the built APK and prove it is the site's own mark with
# nothing behind it.
#
#   splash-check.sh <apk> <site icon-512.png> [ink-dp] [canvas-dp]
#
# Comparing colours does not catch a plate: the petals are the same colours on both. Comparing the
# shape does - the alpha mask of the APK's asset against the alpha mask of the site's icon,
# normalised to the same box, and the intersection over union. A plated mark fills the gaps between
# the petals and scores about 0.6 against the bare mark; the site's own mask scores 1.0. Anything
# below 0.90 is a mark that is not the site's own, or has something behind it.
#
# The assets are found by their pixel size, not by their path: AAPT2 renames compiled resources
# (Al-Mahdi's splash_mark ships as res/V0.png), so a path like res/drawable-xxxhdpi/splash_mark.png
# is not there to read. The cut writes one asset at the ink size and one at the canvas size for each
# density, so those sizes are what the APK is searched for, and each match is compared with the site
# icon. At least one asset of each expected size must match.
set -euo pipefail
MAGICK=$(command -v magick || command -v convert) || { echo "FAIL: no ImageMagick"; exit 1; }
apk=${1:?apk}; site=${2:?site icon}; dp=${3:-108}; canvas_dp=${4:-288}
tmp=$(mktemp -d)

mask() { # <image> <out> - trimmed to its ink, padded square, 256px alpha mask
  "$MAGICK" "$1" -trim +repage -background none -gravity center \
    -extent "%[fx:max(w,h)]x%[fx:max(w,h)]" -resize 256x256 -alpha extract -threshold 50% "$2"
}

iou() { # <a> <b> -> intersection over union of the two alpha masks
  mask "$1" "$tmp/A.png"
  mask "$2" "$tmp/B.png"
  local inter union
  inter=$("$MAGICK" "$tmp/A.png" "$tmp/B.png" -compose multiply -composite -format '%[fx:mean]' info:)
  union=$("$MAGICK" "$tmp/A.png" "$tmp/B.png" -compose screen -composite -format '%[fx:mean]' info:)
  awk -v i="$inter" -v u="$union" 'BEGIN{ printf "%.3f", (u+0 > 0 ? i/u : 0) }'
}

unzip -l "$apk" | awk '$4 ~ /\.png$/ {print $4}' > "$tmp/entries.txt"
echo "PNG entries in the APK: $(wc -l < "$tmp/entries.txt")"

# Every PNG in the APK, indexed by its pixel size.
: > "$tmp/by-size.txt"
n=0
while read -r e; do
  [ -n "$e" ] || continue
  n=$((n+1))
  unzip -p "$apk" "$e" > "$tmp/p$n.png" 2>/dev/null || continue
  s=$("$MAGICK" identify -format '%wx%h' "$tmp/p$n.png" 2>/dev/null || true)
  [ -n "$s" ] || continue
  printf '%s %s\n' "$s" "$tmp/p$n.png" >> "$tmp/by-size.txt"
done < "$tmp/entries.txt"

FAILED=0
for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  d=${pair%%:*}; sc=${pair##*:}
  inkpx=$(awk -v s="$sc" -v v="$dp" 'BEGIN{printf "%d", v*s + 0.5}')
  cvpx=$(awk -v s="$sc" -v v="$canvas_dp" 'BEGIN{printf "%d", v*s + 0.5}')
  for want in "$inkpx" "$cvpx"; do
    best=0; bestfile=""
    while read -r size path; do
      [ "$size" = "${want}x${want}" ] || continue
      v=$(iou "$path" "$site")
      awk -v v="$v" -v b="$best" 'BEGIN{exit !(v+0 > b+0)}' && { best=$v; bestfile=$path; }
    done < "$tmp/by-size.txt"
    if [ -z "$bestfile" ]; then
      echo "FAIL: the APK carries no ${want}x${want} PNG, which is the $d opening mark the cut writes"
      FAILED=$((FAILED+1)); continue
    fi
    echo "  $d ${want}px asset ($(basename "$bestfile")) against the site icon: overlap $best"
    awk -v v="$best" -v l="$d ${want}px" 'BEGIN{ if (v+0 < 0.90) { printf "FAIL: the %s asset overlaps the site icon only %s - it is not the site'"'"'s own mark, or there is something behind it\n", l, v; exit 1 } }' \
      || FAILED=$((FAILED+1))
  done
done
[ "$FAILED" = 0 ] || { echo "FAIL: $FAILED opening-mark asset(s) are not the site's own mark"; exit 1; }
echo "PASS: the opening mark in the built APK is the site's own mark, nothing behind it, every density"
