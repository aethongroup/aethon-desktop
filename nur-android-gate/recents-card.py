#!/usr/bin/env python3
"""The card to swipe in the overview, read from the overview's own accessibility dump.

Why this exists: run 53176599302 swiped at a fixed fraction of the screen. On this launcher the card sits
right of centre, and a swipe that misses it goes home instead - which closes the overview, so the swipes
after it land on the launcher's home screen and the row reports dismissals that were never attempted. The
card's own box is in the dump; this reads it instead of guessing.

usage: recents-card.py <dump.xml> <screen-width> <screen-height>
prints "x y width height class" for the card, or nothing when the dump holds no card-shaped node.
"""

import re
import sys
import xml.etree.ElementTree as ET

BOX = re.compile(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]")


def box(text):
    m = BOX.match(text or "")
    if not m:
        return None
    x1, y1, x2, y2 = (int(v) for v in m.groups())
    return x1, y1, x2 - x1, y2 - y1


def card(dump, width, height):
    """The largest node that is neither the screen nor a control: the task card."""
    try:
        root = ET.parse(dump).getroot()
    except Exception:
        return None
    best = None
    for node in root.iter("node"):
        b = box(node.get("bounds"))
        if not b:
            continue
        x, y, w, h = b
        if w <= 0 or h <= 0:
            continue
        if w >= 0.97 * width and h >= 0.97 * height:
            continue                      # the window itself, not the card
        if w < 0.25 * width or h < 0.30 * height:
            continue                      # a button, a label, a chip
        if "WebView" in (node.get("class") or ""):
            continue                      # the page itself, never a card in the overview
        # A card is narrower than the window it floats in; a full-width box is the window. Narrow
        # candidates win over full-width ones whatever their area, then the largest of them wins.
        key = (0 if w < 0.9 * width else 1, -(w * h))
        if best is None or key < best[0]:
            best = (key, x + w // 2, y + h // 2, w, h, node.get("class") or "")
    if not best:
        return None
    return best[1], best[2], best[3], best[4], best[5]


def main(argv):
    if len(argv) != 4:
        print("usage: recents-card.py <dump.xml> <screen-width> <screen-height>", file=sys.stderr)
        return 2
    got = card(argv[1], int(argv[2]), int(argv[3]))
    if not got:
        return 1
    print("%d %d %d %d %s" % got)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
