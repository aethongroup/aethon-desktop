#!/usr/bin/env python3
"""Prove icon-check.py across the range of sizes the product actually produces, not on one sample.

The checker has been wrong three times and each time the thing that caught it was running it on a known-good
image. The third time the sample that caught it was the same image at a smaller size, because a threshold in
pixels behaves differently when the thing being measured is two pixels wide. So this renders the mark at
every width an app-info screen can show it and asserts the verdict the checker must give for each: a correct
icon passes, an opaque tail fails, a missing tail fails, a ring drawn all the way round fails, and a screen
with no icon is unreadable rather than a verdict.

Nothing here needs a dependency: the PNG is written with zlib and struct, and the mark is drawn with the
design's own proportions from the vector - circle radius 146 units, stroke 26, arrow inside.

    python3 stash-android-gate/tests/icon-check-selftest.py

Exit 0 when every case gave the verdict it should, 1 when any did not.
"""
import math
import os
import struct
import subprocess
import sys
import tempfile
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
CHECKER = os.path.join(os.path.dirname(HERE), "icon-check.py")
ACCENT = (0x14, 0x8F, 0x59)
PLATE = (0xFA, 0xFC, 0xFB)
TAIL_ALPHA = 38          # 15% of 255, the alpha the vector carries (#26000000)
SIZES = (48, 72, 96, 126, 168, 192)


def arrow_polygon(cx, cy, k):
    """The design's arrow, scaled by k about the icon centre, on the sheet's 512 grid."""
    pts = [(210, 170), (302, 170), (302, 263), (343, 263), (256, 350), (169, 263), (210, 263)]
    return [(cx + (x - 256) * k, cy + (y - 256) * k) for x, y in pts]


def inside(poly, x, y):
    c = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if (y1 > y) != (y2 > y):
            xi = x1 + (y - y1) * (x2 - x1) / (y2 - y1)
            if x < xi:
                c = not c
    return c


def render(path, size, variant, pad=40):
    """One screen: the mark on the plate, centred, with the ring `size` pixels across."""
    w = h = size + 2 * pad
    cx = cy = w / 2.0
    r_out = size / 2.0
    r_in = r_out * (146 - 13) / 159.0
    arrow = arrow_polygon(cx, cy, r_out / 159.0)
    rows = []
    for y in range(h):
        row = bytearray()
        for x in range(w):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            r = math.hypot(dx, dy)
            # atan2 answers in (-180, 180] and the design's arc runs from -90 to 220, so the angles are
            # turned into [0, 360) once, here, and the arc is "270 and up, or 220 and below".
            ang = math.degrees(math.atan2(dy, dx)) % 360.0
            px = list(PLATE)
            if variant == "noicon":
                px = [245, 246, 247]
            elif r_in <= r <= r_out:
                in_arc = (ang >= 270.0) or (ang <= 220.0)
                in_gap = 220.0 < ang < 270.0
                if in_arc:
                    px = list(ACCENT)
                elif in_gap and variant in ("good", "blacktail", "fullring"):
                    if variant == "blacktail":
                        px = [0, 0, 0]
                    elif variant == "fullring":
                        px = list(ACCENT)
                    else:
                        a = TAIL_ALPHA / 255.0
                        px = [int(round(PLATE[i] * (1 - a))) for i in range(3)]
            if variant != "noicon" and r < r_in and inside(arrow, x + 0.5, y + 0.5):
                px = list(ACCENT)
            row += bytes((px[0], px[1], px[2]))
        rows.append(bytes(row))
    raw = b"".join(b"\x00" + r for r in rows)

    def chunk(typ, body):
        return struct.pack(">I", len(body)) + typ + body + struct.pack(">I", zlib.crc32(typ + body) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 6))
    png += chunk(b"IEND", b"")
    open(path, "wb").write(png)
    return path


CASES = [
    ("good", 0, "a correct icon passes"),
    ("blacktail", 1, "an opaque black tail fails"),
    ("notail", 1, "a missing tail fails"),
    ("fullring", 1, "a ring drawn all the way round fails"),
]
BAD = 0
tmp = tempfile.mkdtemp(prefix="icon-selftest-")
print("checker: %s" % CHECKER)
for size in SIZES:
    for variant, want, why in CASES:
        path = render(os.path.join(tmp, "%s-%d.png" % (variant, size)), size, variant)
        p = subprocess.run([sys.executable, CHECKER, path], capture_output=True, text=True)
        ok = p.returncode == want
        print("%s  %-9s %3d px  exit %d, wanted %d  (%s)" % ("PASS" if ok else "FAIL", variant, size, p.returncode, want, why))
        if not ok:
            BAD += 1
            for line in p.stdout.splitlines():
                if "icon:" in line:
                    print("      " + line.strip())
path = render(os.path.join(tmp, "noicon.png"), 126, "noicon")
p = subprocess.run([sys.executable, CHECKER, path], capture_output=True, text=True)
ok = p.returncode == 3
print("%s  %-9s 126 px  exit %d, wanted 3  (a screen with no icon is unreadable, not a verdict)" % ("PASS" if ok else "FAIL", "noicon", p.returncode))
if not ok:
    BAD += 1
print("=== %d case(s) did not give the verdict they should" % BAD if BAD else "=== every case gave the verdict it should")
sys.exit(1 if BAD else 0)
