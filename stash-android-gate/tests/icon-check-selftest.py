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

Standard library only, on purpose: this runs on the runner before the emulator boots, and a dependency
that is not installed there turns a green gate into a red one for a reason that has nothing to do with
the icon - which is exactly what happened on 2026-12-14, when a version of this file imported Pillow and
the gate went red before the emulator ever started. So the PNGs are written here, in zlib and struct, and
the rasteriser is a scanline fill, which is also what keeps 480-pixel screens cheap in plain Python.
"""
import math
import os
import struct
import subprocess
import sys
import tempfile
import zlib

ACCENT = (0x14, 0x8F, 0x59)
PLATE = (238, 238, 238)
SIZES = (72, 96, 144, 192, 288)
SCREEN = 480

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


def fill_polygon(rows, poly, colour):
    """Even-odd scanline fill of a closed polygon into a list of bytearrays (RGB)."""
    n = len(poly)
    ys = [p[1] for p in poly]
    for y in range(max(0, int(math.floor(min(ys)))), min(len(rows), int(math.ceil(max(ys))) + 1)):
        sy = y + 0.5
        xs = []
        for i in range(n):
            ax, ay = poly[i]
            bx, by = poly[(i + 1) % n]
            if (ay <= sy < by) or (by <= sy < ay):
                xs.append(ax + (sy - ay) * (bx - ax) / (by - ay))
        xs.sort()
        for i in range(0, len(xs) - 1, 2):
            for x in range(max(0, int(math.ceil(xs[i] - 0.5))),
                           min(len(rows[0]) // 3, int(xs[i + 1] + 0.5))):
                o = x * 3
                rows[y][o:o + 3] = bytes(colour)


def fill_rect(rows, x0, y0, x1, y1, colour):
    for y in range(max(0, int(y0)), min(len(rows), int(y1))):
        for x in range(max(0, int(x0)), min(len(rows[0]) // 3, int(x1))):
            o = x * 3
            rows[y][o:o + 3] = bytes(colour)


def fill_disc(rows, cx, cy, r, colour):
    for y in range(max(0, int(cy - r - 1)), min(len(rows), int(cy + r + 1))):
        for x in range(max(0, int(cx - r - 1)), min(len(rows[0]) // 3, int(cx + r + 1))):
            if math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r:
                o = x * 3
                rows[y][o:o + 3] = bytes(colour)


def fill_ring(rows, cx, cy, r_out, r_in, colour):
    for y in range(max(0, int(cy - r_out - 1)), min(len(rows), int(cy + r_out + 1))):
        for x in range(max(0, int(cx - r_out - 1)), min(len(rows[0]) // 3, int(cx + r_out + 1))):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            if r_in <= d <= r_out:
                o = x * 3
                rows[y][o:o + 3] = bytes(colour)


def screen(variant, px):
    rows = [bytearray(bytes(PLATE) * SCREEN) for _ in range(SCREEN)]
    cx = cy = SCREEN / 2.0
    if variant == "blank":
        pass
    elif variant == "good":
        fill_polygon(rows, vessel(px, cx, cy), ACCENT)
    elif variant == "closed":
        fill_polygon(rows, vessel(px, cx, cy), ACCENT)
        fill_rect(rows, cx - px * 0.5, cy - px * 0.5, cx + px * 0.5, cy - px * 0.06, ACCENT)
    elif variant == "holed":
        fill_polygon(rows, vessel(px, cx, cy), ACCENT)
        fill_rect(rows, cx - px * 0.5, cy - px * 0.5, cx + px * 0.5, cy - px * 0.06, ACCENT)
        fill_disc(rows, cx, cy - px * 0.06, px * 0.16, PLATE)
    elif variant == "square":
        fill_rect(rows, cx - px * 0.5, cy - px * 0.45, cx + px * 0.5, cy + px * 0.45, ACCENT)
    elif variant == "ring":
        fill_ring(rows, cx, cy, px / 2.0, px / 2.0 - max(2, px * 0.09), ACCENT)
    else:
        raise SystemExit("unknown variant " + variant)
    return rows


def write_png(path, rows, width):
    raw = b"".join(b"\x00" + bytes(r) for r in rows)

    def chunk(tag, body):
        return (struct.pack(">I", len(body)) + tag + body +
                struct.pack(">I", zlib.crc32(tag + body) & 0xFFFFFFFF))
    png = (b"\x89PNG\r\n\x1a\n" +
           chunk(b"IHDR", struct.pack(">IIBBBBB", width, len(rows), 8, 2, 0, 0, 0)) +
           chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(png)


CASES = [("good", 0, "the vessel passes"), ("closed", 1, "a closed mouth fails"),
         ("holed", 1, "a hole instead of an open mouth fails"), ("square", 1, "a rectangle fails"),
         ("ring", 1, "the mark it replaced fails"), ("blank", 3, "a screen with no mark is unreadable")]

CHECK = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "icon-check.py")
tmp = tempfile.mkdtemp(prefix="icon-selftest-")
BAD = 0
for variant, want, why in CASES:
    for px in SIZES:
        path = os.path.join(tmp, "%s-%d.png" % (variant, px))
        write_png(path, screen(variant, px), SCREEN)
        r = subprocess.run([sys.executable, CHECK, path], capture_output=True, text=True)
        ok = (r.returncode == want)
        print("%-6s %3dpx -> exit %d (want %d) %s" % (variant, px, r.returncode, want, "ok" if ok else "WRONG"))
        if not ok:
            BAD += 1
            print((r.stdout or "") + (r.stderr or ""))

print("=== %d case(s) did not give the verdict they should" % BAD if BAD else
      "=== every case gave the verdict it should (%d screens)" % (len(CASES) * len(SIZES)))
sys.exit(1 if BAD else 0)
