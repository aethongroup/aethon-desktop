#!/usr/bin/env python3
"""Prove icon-check.py's thresholds on synthetic screens, before any emulator boots.

The checker judges a screenshot, so the only way to know it fails the things it is meant to fail is to
draw those things and hand them over. Each case here is a screen with one mark on it, drawn at the sizes
a phone can show the launcher icon at, and the expected verdict:

    good      the vessel, as the foreground vector states it                 -> 0
    closed    the same outline with the mouth filled in                       -> 1
    holed     the mouth closed over and punched through the middle instead     -> 1
    square    a plain rectangle: no mouth, no taper                            -> 1
    ring      the mark this icon replaced, an annulus                          -> 1
    blank     a plate with no mark on it at all                                -> 3

A check proved at one size is proved for one size, so every case is drawn at five.

Nothing here needs anything but the standard library and Pillow, which the workflow installs for the
generator anyway.
"""
import math
import os
import subprocess
import sys
import tempfile
from PIL import Image, ImageDraw

ACCENT = (0x14, 0x8F, 0x59)
SIZES = (72, 96, 144, 192, 288)
SCREEN = 900
PLATE = (238, 238, 238)

# the vessel, on its own 96-unit grid, exactly as the foreground vector draws it
GRID = (8, 10, 88, 88)
CURVES = [((30, 10), (30, 32), (38, 44), (48, 44)), ((48, 44), (58, 44), (66, 32), (66, 10)),
          ((88, 44), (88, 74), (70, 88), (48, 88)), ((48, 88), (26, 88), (8, 74), (8, 44))]


def bezier(p0, p1, p2, p3, n=40):
    out = []
    for i in range(1, n + 1):
        t = i / float(n)
        u = 1 - t
        out.append((u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0],
                    u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]))
    return out


def vessel(px, cx, cy):
    """The vessel's outline in pixels, `px` wide, centred on (cx, cy)."""
    x0, y0, x1, y1 = GRID
    s = px / float(x1 - x0)
    ox, oy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    T = lambda p: (cx + (p[0] - ox) * s, cy + (p[1] - oy) * s)
    pts = [T((x0, y0)), T((30, 10))]
    pts += [T(q) for q in bezier(*CURVES[0])]
    pts += [T(q) for q in bezier(*CURVES[1])]
    pts += [T((x1, 10)), T((x1, 44))]
    pts += [T(q) for q in bezier(*CURVES[2])]
    pts += [T(q) for q in bezier(*CURVES[3])]
    return pts


def screen(variant, px):
    im = Image.new("RGB", (SCREEN, SCREEN), PLATE)
    d = ImageDraw.Draw(im)
    cx = cy = SCREEN / 2.0
    if variant == "blank":
        return im
    if variant == "good":
        d.polygon(vessel(px, cx, cy), fill=ACCENT)
    elif variant == "closed":
        d.polygon(vessel(px, cx, cy), fill=ACCENT)
        d.rectangle([cx - px * 0.5, cy - px * 0.5, cx + px * 0.5, cy - px * 0.06], fill=ACCENT)
    elif variant == "holed":
        d.polygon(vessel(px, cx, cy), fill=ACCENT)
        d.rectangle([cx - px * 0.5, cy - px * 0.5, cx + px * 0.5, cy - px * 0.06], fill=ACCENT)
        d.ellipse([cx - px * 0.16, cy - px * 0.22, cx + px * 0.16, cy + px * 0.10], fill=PLATE)
    elif variant == "square":
        d.rectangle([cx - px * 0.5, cy - px * 0.45, cx + px * 0.5, cy + px * 0.45], fill=ACCENT)
    elif variant == "ring":
        r = px / 2.0
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=ACCENT, width=max(2, int(px * 0.09)))
    else:
        raise SystemExit("unknown variant " + variant)
    return im


CASES = [("good", 0, "the vessel passes"), ("closed", 1, "a closed mouth fails"),
         ("holed", 1, "a hole instead of an open mouth fails"), ("square", 1, "a rectangle fails"),
         ("ring", 1, "the mark it replaced fails"), ("blank", 3, "a screen with no mark is unreadable")]

CHECK = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "icon-check.py")
tmp = tempfile.mkdtemp(prefix="icon-selftest-")
BAD = 0
for variant, want, why in CASES:
    for px in SIZES:
        path = os.path.join(tmp, "%s-%d.png" % (variant, px))
        screen(variant, px).save(path)
        r = subprocess.run([sys.executable, CHECK, path], capture_output=True, text=True)
        ok = (r.returncode == want)
        print("%-4s %3dpx -> exit %d (want %d) %s" % (variant, px, r.returncode, want, "ok" if ok else "WRONG"))
        if not ok:
            BAD += 1
            print((r.stdout or "") + (r.stderr or ""))

print("=== %d case(s) did not give the verdict they should" % BAD if BAD else
      "=== every case gave the verdict it should (%d screens)" % (len(CASES) * len(SIZES)))
sys.exit(1 if BAD else 0)
