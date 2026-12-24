#!/usr/bin/env python3
"""The composer's top or bottom edge, in device pixels, as the PAGE itself reports it right now.

WHY THE PAGE AND NOT THE FILE. composer-rect.json is a record of where the composer sat when it was measured -
with the keyboard DOWN, at the bottom of the screen. The keyboard check compares the composer's bottom edge with
the keyboard's top edge in a frame where the keyboard is UP, and the composer has been lifted for it; the file's
number is the unlifted one. Run 51604523721 (2026-12-24) made that mistake visible: composer_bottom_px started
returning the file's value instead of nothing, and the check reported "the composer is UNDER the keyboard - its
own rect ends at device y 1628, below the keyboard's top edge at 1048" about a frame in which the composer was
plainly above the keys. The page reports its own live rect (probe=rect ... composer=l,t,r,b, re-sent whenever the
layout can have changed), and that is the only number that belongs in a comparison with a live frame.

usage: composer-edge.py "<probe=rect line>" <density-dpi> <top|bottom> [origin-y]
  prints the device y on stdout; exits 3 with the reason on stderr when the page has not said
"""
import re
import sys


def refuse(why):
    sys.stderr.write(why + "\n")
    raise SystemExit(3)


def main():
    if len(sys.argv) < 4:
        refuse("usage: composer-edge.py \"<probe=rect line>\" <density-dpi> <top|bottom> [origin-y]")
    line = sys.argv[1] or ""
    try:
        dens = float(sys.argv[2] or 160)
    except ValueError:
        refuse("the density handed to this check (%r) is not a number" % (sys.argv[2],))
    edge = sys.argv[3]
    try:
        origin = int(float(sys.argv[4] or 0))
    except ValueError:
        origin = 0
    if not line.strip():
        refuse("the page has not reported where its own composer is (no probe=rect line in the log)")
    m = re.search(r"composer=([^\s]+)", line)
    if not m:
        refuse("the page's rect line carries no composer= field (%r)" % line)
    box = m.group(1)
    if box == "none":
        refuse("the page reports its composer with no box at all (composer=none), so its edge cannot be read")
    parts = box.split(",")
    if len(parts) != 4:
        refuse("the page reports its composer's box as %r, which is not four numbers" % box)
    try:
        top, bottom = float(parts[1]), float(parts[3])
    except ValueError:
        refuse("the page's composer box %r does not hold two numbers for its top and bottom" % box)
    if edge == "top":
        print(int(round(top * (dens / 160.0))) + origin)
    elif edge == "bottom":
        print(int(round(bottom * (dens / 160.0))) + origin)
    else:
        refuse("edge must be top or bottom, not %r" % edge)


main()
