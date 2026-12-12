#!/usr/bin/env bash
# Read a product's opening mark out of the built APK and prove it is the site's own mark with
# nothing behind it.
#
#   SPLASH_RES=<res dir> splash-check.sh <apk> <site icon-512.png> [ink-dp] [canvas-dp] [cover-dp]
#
# ink-dp is the ink inside the 288 dp canvas; cover-dp is the ink of the launch drawable, which is a
# different number because Android 12+ scales the canvas down when it draws it (0.871 measured on the
# API 33 gate). It defaults to ink-dp so a caller that has one number is unchanged, and a caller that
# has two passes both - a build cut at the canvas size carries no PNG at the cover's size and this
# check says so rather than passing it.
#
# Two proofs, and they are separate on purpose:
#
# 1. The APK carries exactly the mark the cut wrote. Every PNG in the APK is indexed by its pixel
#    size - AAPT2 renames compiled resources, so Al-Mahdi's splash_mark ships as res/V0.png and a
#    path like res/drawable-xxxhdpi/splash_mark.png is not there to read - and for each density the
#    asset at the ink size and the one at the canvas size are compared with the file the cut wrote
#    for that density. Same pixels, so this is an equality check, and a stale plated mark left in the
#    tree or an APK that did not pick up the cut scores about 0.6 against it.
#
# 2. The mark the cut wrote is the site's own. The largest cut mark is compared with the site's
#    icon-512 by alpha mask, trimmed, proportions kept, intersection over union. A plated mark fills
#    the gaps between the petals and scores about 0.6; the site's own mark scores about 1.0.
#
# Comparing the APK straight to the site icon was the first version of this and it was wrong at the
# small densities: EON's mark is taller than it is wide and has a soft edge, so a correct 213 px cut
# scored 0.883 against a 512 px icon while the same cut scored 0.996 at 320 px. The comparison
# belongs at the same size as the thing being compared.
set -euo pipefail
MAGICK=$(command -v magick || command -v convert) || { echo "COULD-NOT-RUN: no ImageMagick, so the splash was not measured"; exit 3; }

# A gate that fails a good build is worse than no gate: it costs the build, it teaches everyone to
# distrust the gate, and on 2026-12-09 a run of gate bugs nearly got a signing key regenerated that
# would have stranded every install of one product. So this gate can prove itself first.
#
#   splash-check.sh --selftest <site icon-512.png> [ink-dp] [canvas-dp]
#
# It cuts a strip from the site's own icon and requires the gate to PASS it, then builds a plated
# control - the same icon flattened onto an opaque plate - and requires the gate to FAIL that. If
# either comes out wrong, the gate is broken and says so, and a build must not be failed for it.
if [ "${1:-}" = "--selftest" ]; then
  site=${2:?site icon}; sdp=${3:-108}; scanvas=${4:-288}; scover=${5:-$sdp}
  stmp=$(mktemp -d)
  bash "$(dirname "$0")/splash-mark.sh" "$site" "$stmp/good" "$sdp" "$scanvas" "$scover" > /dev/null
  for kind in good bad; do
    mkdir -p "$stmp/$kind.apkdir/res"
    for d in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
      mkdir -p "$stmp/$kind.apkdir/res/drawable-$d"
      if [ "$kind" = good ]; then
        cp "$stmp/good/drawable-$d/"*.png "$stmp/$kind.apkdir/res/drawable-$d/"
      else
        # The plate: the site's own icon flattened onto an opaque ground, which is what the defect
        # looked like - the mark is right, and there is something behind it.
        for f in splash_mark splash_icon; do
          "$MAGICK" "$stmp/good/drawable-$d/$f.png" -background '#1A5CC0' -alpha remove -alpha off \
            "PNG24:$stmp/$kind.apkdir/res/drawable-$d/$f.png"
        done
      fi
    done
    ( cd "$stmp/$kind.apkdir" && zip -qr "$stmp/$kind.apk" . )
  done
  if ! SPLASH_RES="$stmp/good" "$0" "$stmp/good.apk" "$site" "$sdp" "$scanvas" "$scover" > "$stmp/good.log" 2>&1; then
    echo "SELFTEST FAIL: the gate rejects a strip cut from the site's own icon. The gate is broken;"
    echo "               do not fail a build for it. Its own verdict on that strip:"
    tail -4 "$stmp/good.log"; exit 1
  fi
  if SPLASH_RES="$stmp/bad" "$0" "$stmp/bad.apk" "$site" "$sdp" "$scanvas" "$scover" > "$stmp/bad.log" 2>&1; then
    echo "SELFTEST FAIL: the gate accepts a plated mark, so it is not judging the shape. The gate is"
    echo "               broken; do not fail a build for it."
    exit 1
  fi
  echo "SELFTEST PASS: this gate passes a strip cut from the site's own icon and fails a plated one."
  exit 0
fi
apk=${1:?apk}; site=${2:?site icon}; dp=${3:-108}; canvas_dp=${4:-288}; cover_dp=${5:-$dp}
RES=${SPLASH_RES:-}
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

best_at() { # <px> -> path of the APK asset at that size that best matches the site icon, or empty
  local want=$1 best=0 bestfile=""
  while read -r size path; do
    [ "$size" = "${want}x${want}" ] || continue
    local v
    v=$(iou "$path" "$site")
    awk -v v="$v" -v b="$best" 'BEGIN{exit !(v+0 > b+0)}' && { best=$v; bestfile=$path; }
  done < "$tmp/by-size.txt"
  printf '%s' "$bestfile"
}

FAILED=0
for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  d=${pair%%:*}; sc=${pair##*:}
  inkpx=$(awk -v s="$sc" -v v="$cover_dp" 'BEGIN{printf "%d", v*s + 0.5}')
  cvpx=$(awk -v s="$sc" -v v="$canvas_dp" 'BEGIN{printf "%d", v*s + 0.5}')
  for want in "$inkpx" "$cvpx"; do
    got=$(best_at "$want")
    if [ -z "$got" ]; then
      echo "FAIL: the APK carries no ${want}x${want} PNG, which is the $d opening mark the cut writes"
      FAILED=$((FAILED+1)); continue
    fi
    if [ -n "$RES" ]; then
      # Which of the two files the cut writes is this? The ink-sized one is splash_mark.
      ref="$RES/drawable-$d/splash_mark.png"
      [ "$want" = "$cvpx" ] && ref="$RES/drawable-$d/splash_icon.png"
      if [ ! -f "$ref" ]; then
        echo "FAIL: the cut wrote no $ref to compare the APK against"
        FAILED=$((FAILED+1)); continue
      fi
      v=$(iou "$got" "$ref")
      echo "  $d ${want}px: the APK's $(basename "$got") against the cut's $(basename "$ref"): overlap $v"
      awk -v v="$v" -v l="$d ${want}px" 'BEGIN{ if (v+0 < 0.98) { printf "FAIL: the APK'"'"'s %s asset is not the mark the cut wrote (%s); the build did not pick up the cut, or something else is in the tree\n", l, v; exit 1 } }' \
        || FAILED=$((FAILED+1))
    else
      v=$(iou "$got" "$site")
      echo "  $d ${want}px asset ($(basename "$got")) against the site icon: overlap $v"
      awk -v v="$v" -v l="$d ${want}px" 'BEGIN{ if (v+0 < 0.90) { printf "FAIL: the %s asset overlaps the site icon only %s - it is not the site'"'"'s own mark, or there is something behind it\n", l, v; exit 1 } }' \
        || FAILED=$((FAILED+1))
    fi
  done
done

# The second proof: the mark the cut wrote is the site's own. Judged at the largest size, where a
# soft edge costs least.
if [ -n "$RES" ] && [ -f "$RES/drawable-xxxhdpi/splash_mark.png" ]; then
  v=$(iou "$RES/drawable-xxxhdpi/splash_mark.png" "$site")
  echo "  the cut's xxxhdpi mark against the site icon: overlap $v"
  awk -v v="$v" 'BEGIN{ if (v+0 < 0.90) { printf "FAIL: the mark the cut wrote overlaps the site icon only %s - it is not the site'"'"'s own mark, or there is something behind it\n", v; exit 1 } }' \
    || FAILED=$((FAILED+1))
fi

[ "$FAILED" = 0 ] || { echo "FAIL: $FAILED opening-mark check(s) failed"; exit 1; }
echo "PASS: the APK carries the cut mark at every density, and the cut mark is the site's own, nothing behind it"
