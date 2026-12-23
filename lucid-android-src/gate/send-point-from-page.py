#!/usr/bin/env python3
"""Where the send control is, as the page itself reports it.

WHY THIS EXISTS. The gate kept the send button's centre in composer-rect.json and, for a right-to-left layout,
mirrored its x (width minus x). Measured 2026-12-23, run 51253478996: composer-rect.json records the centre at
CSS 322 of 411, the mirror is CSS 89, and the tap there reached div id=app - the app's root element, no control
at all. The same at 360 CSS px, where the mirror put it at CSS 91 and the page named div id=app again. A rect
recorded from a live right-to-left session is already in the layout it will be tapped in, so mirroring a correct
coordinate is what moved it to an empty one. The frame could not settle it either: two accent-filled circles sit
in that row, lit to within 0.05 of each other, so pixels cannot say which one sends.

The page cannot be wrong about its own geometry. click-probe.js reports

  probe=rect send=<l>,<t>,<r>,<b>|none composer=<l>,<t>,<r>,<b>|none vw=<n> vh=<n>

in CSS pixels, re-sending it whenever the layout can have changed. This turns the newest such line into a tap
point in device pixels, or refuses in words the gate can print.

usage: send-point-from-page.py "<probe=rect line>" <density-dpi>
  prints "X Y" on stdout (device pixels), a human note on stderr
  exit 0  a point the page named, inside the viewport the page reported
  exit 3  it cannot say - the reason is on stderr and is printed by the gate as COULD-NOT-RUN
"""
import re
import sys


def refuse(why):
    sys.stderr.write(why + "\n")
    raise SystemExit(3)


def main():
    if len(sys.argv) < 3:
        refuse("usage: send-point-from-page.py \"<probe=rect line>\" <density-dpi>")
    line = sys.argv[1] or ""
    try:
        dens = float(sys.argv[2] or 160)
    except ValueError:
        refuse("the density handed to this check (%r) is not a number, so no CSS pixel can be turned into a "
               "device pixel" % (sys.argv[2],))
    if not line.strip():
        refuse("the page has not reported where its own controls are (no probe=rect line in the log), so this "
               "gate has no point to tap that the page agreed to")

    m = re.search(r"send=([^\s]+)", line)
    if not m:
        refuse("the page's rect line carries no send= field (%r), so where its send control is was not said" % line)
    send = m.group(1)
    if send == "none":
        refuse("the page reports its send control with no box at all (send=none), so there is nothing to tap and "
               "this is not evidence about the build")

    parts = send.split(",")
    if len(parts) != 4:
        refuse("the page reports its send control's box as %r, which is not four numbers, so its centre cannot be "
               "computed" % send)
    try:
        left, top, right, bottom = [float(p) for p in parts]
    except ValueError:
        refuse("the page reports its send control's box as %r, which is not four numbers, so its centre cannot be "
               "computed" % send)
    if right <= left or bottom <= top:
        refuse("the page reports its send control's box as %r, which is empty (right %g <= left %g or bottom %g <= "
               "top %g), so it has no centre to tap" % (send, right, left, bottom, top))

    vw = re.search(r"vw=(\d+)", line)
    vh = re.search(r"vh=(\d+)", line)
    if not vw or not vh:
        refuse("the page's rect line does not say which viewport it was read in (%r), and a point outside the "
               "visible viewport is a tap that lands on whatever is there" % line)
    width, height = int(vw.group(1)), int(vh.group(1))

    cx = (left + right) / 2.0
    cy = (top + bottom) / 2.0
    if not (0 <= cx < width and 0 <= cy < height):
        refuse("the page puts its send control's centre at CSS %.1f,%.1f but reports a %d x %d viewport, so that "
               "point is not on the screen it just described; tapping it would measure something else"
               % (cx, cy, width, height))

    dpr = dens / 160.0
    x = int(round(cx * dpr))
    y = int(round(cy * dpr))
    sys.stderr.write("the page says its send control's centre is CSS %.1f,%.1f in a %d x %d viewport, which is "
                     "device %d,%d at density %.3f\n" % (cx, cy, width, height, x, y, dpr))
    # TWO LINES: the point to tap, then the control's own box in device pixels. The gate needs both facts - the
    # point it taps, and the rect that point has to fall inside - and the second is not derivable from the first
    # once anyone changes where the tap comes from.
    print("%d %d" % (x, y))
    print("BOX %d %d %d %d" % (int(round(left * dpr)), int(round(top * dpr)),
                               int(round(right * dpr)), int(round(bottom * dpr))))


if __name__ == "__main__":
    main()
