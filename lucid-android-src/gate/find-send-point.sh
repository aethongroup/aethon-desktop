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
# --at and --frame-mean carry their own arguments; the band's two are required only for a find.
TOP=""; BOT=""
case "$FRAME" in
  --at|--frame-mean|--in-box) ;;
  *) TOP=${2:?top}; BOT=${3:?bottom} ;;
esac
DPR=${4:-2.628}
MAGICK=$(command -v magick || command -v convert || true)
if [ -z "$MAGICK" ]; then
  echo "COULD-NOT-RUN: no ImageMagick on this runner, so nothing was sampled" >&2
  exit 3
fi

# ONE PIXEL, THE SAME ACCENT TEST. usage: find-send-point.sh --at FRAME X Y
#   prints "LIT r,g,b" or "DARK r,g,b"; exits 0 when lit, 1 when not, 3 when it cannot look.
# The gate asks this about the point the PAGE gave for its own send control: the page cannot be wrong about
# its geometry, and this says whether a lit control is drawn there or the screen holds background. The colour
# rule lives here alone so the frame finder and this agree by construction rather than by two copies.
# A WHOLE BOX, THE SAME ACCENT TEST. usage: find-send-point.sh --in-box FRAME LEFT TOP RIGHT BOTTOM
#   prints "LIT <share>" or "DARK <share>"; exit 0 when at least 0.30 of the box is accent, 1 when not, 3 when
#   it cannot look.
# WHY A BOX AND NOT A POINT. Run 51587992425 (2026-12-24) sampled the exact centre of the send button the page
# had named - device 262 1599, the button's own middle - and read rgb 255,255,255, because what sits in the
# middle of that button is the WHITE arrow glyph. Three settled frames agreed, and the gate reported that the
# page and the screen disagreed about a control that was drawn exactly where the page said. A control is its
# box, not its centre pixel: the disc around the glyph is accent, and that is what this measures.
if [ "${1:-}" = "--in-box" ]; then
  _f=${2:?frame}; _l=${3:?left}; _t=${4:?top}; _r=${5:?right}; _b=${6:?bottom}
  _w=$(( _r - _l )); _h=$(( _b - _t ))
  if [ "$_w" -le 0 ] || [ "$_h" -le 0 ]; then echo "COULD-NOT-RUN: the box is ${_w}x${_h} px, so there is nothing to sample" >&2; exit 3; fi
  [ -s "$_f" ] || { echo "COULD-NOT-RUN: the frame at $_f is missing or empty" >&2; exit 3; }
  _sh=$("$MAGICK" "$_f" -crop "${_w}x${_h}+${_l}+${_t}" +repage -alpha off txt:- 2>/dev/null \
    | awk '
      function h2d(s,   i,c,v) { v=0; for (i=1; i<=length(s); i++) { c=index("0123456789abcdef", tolower(substr(s,i,1))); v=v*16+(c-1) } return v }
      NR == 1 { next }
      {
        hex = $3
        if (length(hex) == 13) { r = h2d(substr(hex,2,2)); g = h2d(substr(hex,6,2)); b = h2d(substr(hex,10,2)) }
        else if (length(hex) == 7) { r = h2d(substr(hex,2,2)); g = h2d(substr(hex,4,2)); b = h2d(substr(hex,6,2)) }
        else next
        tot++
        if (b - r > 60 && b - g > 40 && b > 140 && !(r > 230 && g > 230)) acc++
      }
      END { if (tot == 0) print "NONE"; else printf "%.2f\n", acc / tot }')
  case "$_sh" in
    ''|NONE) echo "COULD-NOT-RUN: the box at ${_l},${_t} could not be sampled in $_f" >&2; exit 3 ;;
  esac
  if awk -v s="$_sh" 'BEGIN{exit !(s >= 0.30)}'; then echo "LIT $_sh"; exit 0; fi
  echo "DARK $_sh"; exit 1
fi

# THE WHOLE FRAME IN ONE NUMBER, so a frame that is a repaint can be named as one. usage: --frame-mean FRAME
#   prints the mean channel value 0..1 (a blank white frame is near 1.0), or exits 3 naming what it could not read.
if [ "${1:-}" = "--frame-mean" ]; then
  _f=${2:?frame}
  [ -s "$_f" ] || { echo "COULD-NOT-RUN: the frame at $_f is missing or empty" >&2; exit 3; }
  _m=$("$MAGICK" "$_f" -colorspace Gray -format "%[fx:mean]" info: 2>/dev/null || true)
  [ -n "$_m" ] || { echo "COULD-NOT-RUN: the frame at $_f could not be reduced to a mean" >&2; exit 3; }
  echo "$_m"; exit 0
fi
if [ "${1:-}" = "--at" ]; then
  _f=${2:?frame}; _x=${3:?x}; _y=${4:?y}
  [ -s "$_f" ] || { echo "COULD-NOT-RUN: the frame at $_f is missing or empty, so the point was not sampled" >&2; exit 3; }
  _px=$("$MAGICK" "$_f" -crop "1x1+${_x}+${_y}" +repage -alpha off txt:- 2>/dev/null \
        | awk 'NR==2 { hex=$3; if (length(hex)==13) print substr(hex,2,2), substr(hex,6,2), substr(hex,10,2); else print substr(hex,2,2), substr(hex,4,2), substr(hex,6,2) }')
  [ -n "$_px" ] || { echo "COULD-NOT-RUN: the frame at $_f could not be sampled at ${_x},${_y}" >&2; exit 3; }
  set -- $_px
  _r=$(printf '%d' "0x$1"); _g=$(printf '%d' "0x$2"); _b=$(printf '%d' "0x$3")
  if [ $(( _b - _r )) -gt 60 ] && [ $(( _b - _g )) -gt 40 ] && [ "$_b" -gt 140 ] && ! { [ "$_r" -gt 230 ] && [ "$_g" -gt 230 ]; }; then
    echo "LIT $_r,$_g,$_b"; exit 0
  fi
  echo "DARK $_r,$_g,$_b"; exit 1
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
      # THE ACCENT TEST IS BRIGHTNESS AND HUE TOGETHER, NOT HUE ALONE, AND IT IS WRITTEN AGAINST BOTH PALETTES
      # THIS PRODUCT HAS BEEN SHIPPED IN. It was b-r>25 && b>60 && b>g+25, which the violet background of the
      # dark theme passes: on run 51583107466 (2026-12-24) that reported a 133px-wide "circle" with a fill
      # share of 1.03 at x 349-481 of the 411 frame, over background sampled at rgb 19,15,48 and 35,28,75,
      # while the button there is rgb 124,93,247. The light theme button is rgb 178,197,255 against a white
      # page (255,255,255) and light grey (239,238,245). So: blue well above red, blue clear of green, bright
      # enough to be a control, and not white - which is what a page background and a white key both are.
      if (b - r > 60 && b - g > 40 && b > 140 && !(r > 230 && g > 230)) {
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
          # A FILL SHARE ABOVE 1 IS NOT A CIRCLE, IT IS A BROKEN MEASUREMENT, AND IT IS REPORTED AS ONE.
          # Run 51583107466 printed 1.03 and the gate tapped it. Nothing that fills more than all of its own
          # box exists on a screen, so this stops here rather than passing a number that cannot be true on to
          # a coordinate.
          if (s > 1.0) { printf "IMPOSSIBLE %.2f %d %d\n", s, runstart, i - 1; exit 0 }
          if (w >= 20 * dpr && w <= 70 * dpr && s > 0.60) {
            if (s > bestshare) { second = bestshare; secondx = bestx; bestshare = s; bestx = cx; besty0 = y0; besty1 = y1 }
            else if (s > second) { second = s; secondx = cx }
          }
          runstart = -1
        }
      }
      if (bestx < 0) { print "NONE"; exit 0 }
      # THE BAND IS 0.10, NOT 0.05, AND THE MEASUREMENT IS WHY. On the 411 frame of run 51583107466 the two lit
      # circles in the composer row are the voice-call button at 0.76 and the send button at 0.70 - 0.06 apart,
      # so the old band called them distinguishable and tapped the call button. They are not distinguishable
      # by fill: the call button is a solid disc with a glyph, the send button a disc with a ring and an arrow.
      # A frame that cannot tell two controls apart says so; the page is what names the send control.
      if (secondx >= 0 && bestshare - second < 0.10) { printf "AMBIGUOUS %.2f %.2f\n", bestshare, second; exit 0 }
      # THE CENTRE IS THE CENTRE OF THE CONTROL, NOT THE MIDDLE OF THE BAND. This printed top + h/2, the middle of
      # the sampled band, and the band runs to the bottom of the screen so a textarea that grows is inside it:
      # on run 51583107466 at 411 CSS px that put the point at device y 1691 for a button centred near 1600 -
      # 91 px below the control, on empty background. y0/y1 are the run own first and last accent rows.
      printf "FOUND %d %d %.2f\n", int(bestx + 0.5), int((besty0 + besty1) / 2 + 0.5), bestshare
    }')

case "${out%% *}" in
  FOUND)     echo "${out#FOUND }" ;;
  IMPOSSIBLE)
    echo "COULD-NOT-RUN: the candidate box at device x ${out#IMPOSSIBLE } fills more than all of itself (a share above 1.0), which cannot be a circle on a screen - the sampler is measuring the background, not a control, so no point from this frame is the centre of a control" >&2
    exit 3 ;;
  NONE)
    echo "the composer row holds no accent-filled circle between device y ${TOP} and ${BOT}, so the send control is not on the row this frame shows" >&2
    exit 1 ;;
  AMBIGUOUS)
    echo "two accent-filled circles in the composer row are filled to within 0.10 of each other (${out#AMBIGUOUS }), so pixels cannot say which is the send button; the page names the control and this tool does not guess" >&2
    exit 4 ;;
  *)
    echo "COULD-NOT-RUN: the frame at $FRAME could not be sampled (${out:-no output})" >&2
    exit 3 ;;
esac
