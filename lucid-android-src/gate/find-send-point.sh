#!/usr/bin/env bash
# Where the send control is in a frame, found rather than assumed.
#
# WHY. The gate tapped a coordinate recorded in composer-rect.json, and that record is a
# left-to-right measurement: on 2026-12-22 an Arabic run looked for the send button on the right of the
# composer row, found 0% accent fill where the button no longer is, and reported the send control
# missing. The check was right and the point was wrong. Mirroring the recorded x would need the row's
# padding to mirror exactly too, which is an assumption about a layout this gate does not own - so the
# gate looks for the control instead. The send button is the accent-filled circle in the composer row,
# and where it is on the row is the app's business, in any direction.
#
# usage: find-send-point.sh FRAME TOP BOTTOM [DPR]
#   TOP/BOTTOM are device pixels: the composer row, from the rect the gate already has, offset by the
#   WebView origin. DPR is the device's density scale (2.628 for a 420 dpi pixel_6).
#
# prints "X Y SHARE" on stdout - the centre of the control in device pixels and how filled its box is -
# or nothing on stdout with the reason on stderr:
#   exit 3  it could not look (no ImageMagick, an empty band, an unreadable frame)
#   exit 1  it looked and there is no accent circle in the band
#   exit 4  it looked and found two equally filled ones, so it cannot say which is the send button
set -uo pipefail
FRAME=${1:?usage: find-send-point.sh FRAME TOP BOTTOM [DPR]}
TOP=${2:?top}
BOT=${3:?bottom}
DPR=${4:-2.628}
MAGICK=$(command -v magick || command -v convert || true)
if [ -z "$MAGICK" ]; then
  echo "COULD-NOT-RUN: no ImageMagick on this runner, so nothing was sampled" >&2
  exit 3
fi
H=$(( BOT - TOP ))
if [ "$H" -le 0 ]; then
  echo "COULD-NOT-RUN: the composer band is ${H} px tall (top ${TOP}, bottom ${BOT}), so there is nothing to sample" >&2
  exit 3
fi
if [ ! -s "$FRAME" ]; then
  echo "COULD-NOT-RUN: the frame at $FRAME is missing or empty" >&2
  exit 3
fi

out=$("$MAGICK" "$FRAME" -crop "x${H}+0+${TOP}" +repage -alpha off txt:- 2>/dev/null \
  | awk -v dpr="$DPR" -v top="$TOP" -v h="$H" '
    function h2d(s,   i,c,v) { v=0; for (i=1; i<=length(s); i++) { c=index("0123456789abcdef", tolower(substr(s,i,1))); v=v*16+(c-1) } return v }
    NR == 1 { next }
    {
      # "x,y: (r,g,b)  #RRGGBB  srgb(...)"
      split($1, xy, ",")
      x = xy[1] + 0
      hex = $3
      # Q16 writes #RRRRGGGGBBBB and Q8 writes #RRGGBB; the high byte of each channel is the colour.
      if (length(hex) != 13 && length(hex) != 7) next
      if (length(hex) == 13) { r = h2d(substr(hex,2,2)); g = h2d(substr(hex,6,2)); b = h2d(substr(hex,10,2)) }
      else { r = h2d(substr(hex,2,2)); g = h2d(substr(hex,4,2)); b = h2d(substr(hex,6,2)) }
      tot[x]++
      y = xy[2] + 0
      if (b - r > 25 && b > 60 && b > g + 25) {
        acc[x]++
        if (!(x in accf)) accf[x] = y
        accl[x] = y
      }
      if (x > maxx) maxx = x
    }
    END {
      # A run of columns where the column is mostly accent: a filled circle, not a ring or a glyph.
      #
      # RELATIVE TO THE FILLED-EST COLUMN, NOT TO THE BAND. This said share >= 0.5 of the band height,
      # which is right only when the band is about as tall as the control. The composer is a textarea: it
      # grows with the text, and on run 51075601102 the send control sat at device y 1710 while the
      # recorded band ended at 1606 - so the band has to run to the bottom of the screen, and then a
      # 140-pixel circle in a 450-pixel band never reaches half of any column and the check reports no
      # control in a frame that plainly has one. A filled circle is the thing whose middle columns hold
      # the most accent pixels, so the run is measured against that maximum; the voice button beside it is
      # a glyph, whose columns hold a fraction of it, and the fill share below still separates them.
      maxacc = 0
      for (i = 0; i <= maxx; i++) if (acc[i] + 0 > maxacc) maxacc = acc[i] + 0
      bestx = -1; bestshare = 0; second = 0; secondx = -1; runstart = -1
      for (i = 0; i <= maxx + 1; i++) {
        on = (maxacc > 0 && i <= maxx && (acc[i] + 0) >= 0.30 * maxacc)
        if (on && runstart < 0) runstart = i
        if ((!on) && runstart >= 0) {
          w = i - runstart
          # How much of the candidate run own box is accent: a filled circle is about 0.79 of its
          # bounding square, a glyph or a ring is a fraction of that. This is what separates the send
          # button from the voice button beside it - both are violet, and only one is filled.
          y0 = -1; y1 = -1; sum = 0
          for (j = runstart; j < i; j++) {
            sum += acc[j]
            if (j in accf) { if (y0 < 0 || accf[j] < y0) y0 = accf[j]; if (accl[j] > y1) y1 = accl[j] }
          }
          hgt = (y0 >= 0 && y1 >= y0) ? (y1 - y0 + 1) : 0
          s = (hgt > 0 && w > 0) ? sum / (w * hgt) : 0
          cx = runstart + (w - 1) / 2
          if (w >= 20 * dpr && w <= 70 * dpr && s > 0.60) {
            if (s > bestshare) { second = bestshare; secondx = bestx; bestshare = s; bestx = cx }
            else if (s > second) { second = s; secondx = cx }
          }
          runstart = -1
        }
      }
      if (bestx < 0) { print "NONE"; exit 0 }
      if (secondx >= 0 && bestshare - second < 0.05) { printf "AMBIGUOUS %.2f %.2f\n", bestshare, second; exit 0 }
      printf "FOUND %d %d %.2f\n", int(bestx + 0.5), top + int(h / 2), bestshare
    }')

case "${out%% *}" in
  FOUND)     echo "${out#FOUND }" ;;
  NONE)
    echo "the composer row holds no accent-filled circle between device y ${TOP} and ${BOT}, so the send control is not on the row this frame shows" >&2
    exit 1 ;;
  AMBIGUOUS)
    echo "two accent-filled circles in the composer row are filled to within 0.05 of each other (${out#AMBIGUOUS }), so this cannot say which is the send button; refusing rather than tapping one of them" >&2
    exit 4 ;;
  *)
    echo "COULD-NOT-RUN: the frame at $FRAME could not be sampled (${out:-no output})" >&2
    exit 3 ;;
esac
