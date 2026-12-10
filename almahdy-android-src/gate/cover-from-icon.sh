#!/usr/bin/env bash
# RETIRED 2026-12-10. This script refuses to run.
#
# It was written when the app was blue everywhere and mark-512.png was the old one-tone brown mark:
# its job was to cut the cover from the blue icon, and to fail if the cover carried the brown mark's
# colour. Both halves of that premise are now inverted. The store's mark is the brown one, and the
# platform splash, the SDK<31 cover, the launcher tile and the page's opening all draw it.
#
# It is worse than unused: it writes drawable-<d>/splash_mark.png and splash_icon.png from an
# untrimmed source at the size it is given, so any run of it overwrites mark.sh's cover - which is
# now cut at a size of its own (72.3 dp, because the cover is drawn 1:1 in pixels and the 288 dp
# canvas the system scales is not) - with a copy at the canvas's size, 32 px too wide on the device.
#
# mark.sh owns every one of those files now and checks each one: size, transparent corner, one solid
# colour. If the cover ever has to come from somewhere else, that is a new decision with a new
# reason, not a re-run of this.
cat <<'MSG'
REFUSED: cover-from-icon.sh is retired (2026-12-10).
  The app's mark is brown, the cover, the platform splash, the launcher tile and the page all draw
  it, and mark.sh cuts them at their own sizes (cover 72.3 dp of ink, splash canvas 83 dp of ink).
  Running this script would overwrite the cover with an untrimmed copy at the canvas's size.
  Use: bash gate/mark.sh <mark.png> <res-dir> 83 288 72.3
MSG
exit 1

set -euo pipefail
MAGICK=$(command -v magick || command -v convert) || { echo "COULD-NOT-RUN: no ImageMagick, so the cover was not measured"; exit 3; }
src=${1:?icon}; res=${2:?res dir}; dp=${3:-83}; canvas_dp=${4:-288}; mark=${5:-}
tmp=$(mktemp -d)

dims() { local got; got=$("$MAGICK" identify -format '%wx%h' "$1"); [ "$got" = "$3x$4" ] || { echo "FAIL: $2 is $got, expected $3x$4"; exit 1; }; }
dominant() { # the most frequent fully opaque colour, as R,G,B
  "$MAGICK" "$1" txt:- | awk -F'[(,)]' '
    /^[0-9]+,[0-9]+:/ {
      split($0, a, ": "); sub(/^\(/, "", a[2]); split(a[2], c, ",");
      if (c[4] + 0 != 255) next;
      k = (c[1]+0) "," (c[2]+0) "," (c[3]+0); cnt[k]++
    }
    END { best = -1; for (k in cnt) if (cnt[k] > best) { best = cnt[k]; dom = k } print dom }'
}
not_the_mark() { # <cover> <mark> <label>: the cover must not be the old one-tone mark's colour
  local a b ar ag ab br bg bb
  a=$(dominant "$1"); b=$(dominant "$2")
  ar=${a%%,*}; rest=${a#*,}; ag=${rest%%,*}; ab=${rest##*,}
  br=${b%%,*}; rest=${b#*,}; bg=${rest%%,*}; bb=${rest##*,}
  awk -v ar="$ar" -v ag="$ag" -v ab="$ab" -v br="$br" -v bg="$bg" -v bb="$bb" -v l="$3" 'BEGIN{
    d1=ar-br; if(d1<0)d1=-d1; d2=ag-bg; if(d2<0)d2=-d2; d3=ab-bb; if(d3<0)d3=-d3;
    if (d1<=16 && d2<=16 && d3<=16) { printf "FAIL: %s is rgb(%.0f,%.0f,%.0f), the colour of the old one-tone mark - the cover is being cut from the wrong file\n", l, ar,ag,ab; exit 1 }
  }'
}

echo "cover source: $src $("$MAGICK" identify -format '%wx%h' "$src") md5 $(md5sum "$src" | cut -d' ' -f1)"
[ "$("$MAGICK" "$src" -format '%[fx:mean]' info:)" != "0" ] || { echo "FAIL: the cover source is blank"; exit 1; }

for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  d=${pair%%:*}; s=${pair##*:}
  inkpx=$(awk -v s="$s" -v dp="$dp" 'BEGIN{printf "%d", dp*s + 0.5}')
  cvpx=$(awk -v s="$s" -v c="$canvas_dp" 'BEGIN{printf "%d", c*s + 0.5}')
  mkdir -p "$res/drawable-$d"

  p="$res/drawable-$d/splash_mark.png"
  "$MAGICK" "$src" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${inkpx}x${inkpx}" "PNG32:$p"
  dims "$p" "splash_mark $d" "$inkpx" "$inkpx"
  [ -z "$mark" ] || not_the_mark "$p" "$mark" "splash_mark $d"

  p="$res/drawable-$d/splash_icon.png"
  "$MAGICK" "$src" -resize "${inkpx}x${inkpx}" -background none -gravity center -extent "${cvpx}x${cvpx}" "PNG32:$p"
  dims "$p" "splash_icon $d" "$cvpx" "$cvpx"
  [ -z "$mark" ] || not_the_mark "$p" "$mark" "splash_icon $d"
  echo "  $d: cover ${inkpx}px of the icon, canvas ${cvpx}px, $(dominant "$p")"
done
if [ -n "$mark" ]; then
  echo "PASS: the opening mark and cover are cut from the app's own icon, and none of them carries the colour of the old one-tone mark"
else
  echo "PASS: the opening mark and cover are cut from the app's own icon"
fi
