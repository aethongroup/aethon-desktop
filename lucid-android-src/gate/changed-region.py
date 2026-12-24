#!/usr/bin/env python3
"""Where the screen changed between two raw screencaps, and on which side.

WHY. Run 51583107466 (2026-12-24) counted a tap on the settings button as a sent message because the screen
changed by 74.8%. A percentage of the screen is a measurement of the screen; it cannot tell a message bubble
from a panel. This does not either - but the gate asks it a question a panel cannot answer: where, above the
composer, did pixels change, and is that on the side this locale puts the sender's own messages? A bubble
appearing is a change in the message area on the sending side; a panel replaces the whole screen.

Raw frames rather than PNGs, so nothing but the standard library is needed on the runner:
`adb exec-out screencap` writes a 12-byte header (width, height, format) and then RGBA_8888 pixels.

usage: changed-region.py BEFORE.raw AFTER.raw ABOVE_Y
  prints "N CX CY LEFT_FRAC" - changed sample count, the centroid, and the fraction of them left of centre -
  or "NONE" when nothing above ABOVE_Y changed, or "UNREADABLE <why>" when a frame could not be read.
"""
import sys

try:
    a = open(sys.argv[1], "rb").read()
    b = open(sys.argv[2], "rb").read()
    above = int(sys.argv[3])
except (OSError, IndexError, ValueError) as e:
    print("UNREADABLE %s" % (e,))
    raise SystemExit

if len(a) != len(b) or len(a) < 64:
    print("UNREADABLE the two frames are not the same size, so nothing is comparable")
    raise SystemExit

import struct
w, h = struct.unpack("<II", a[0:8])
step = 4 * 13          # every 13th pixel: ~160k samples on a 1080x1920 frame
pa, pb = a[12:], b[12:]
n = 0
sx = sy = left = 0
for i in range(0, len(pa) - 4, step):
    if (abs(pa[i] - pb[i]) > 8 or abs(pa[i + 1] - pb[i + 1]) > 8
            or abs(pa[i + 2] - pb[i + 2]) > 8):
        p = i // 4
        x, y = p % w, p // w
        if y >= above:
            continue
        n += 1
        sx += x
        sy += y
        if x < w // 2:
            left += 1
if n == 0:
    print("NONE")
    raise SystemExit
print("%d %d %d %.2f" % (n, sx // n, sy // n, left / float(n)))
