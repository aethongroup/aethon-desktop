#!/usr/bin/env python3
"""How much of the screen changed between two raw screencaps, as a percentage of sampled pixels.

Raw frames rather than PNGs, so the comparison needs nothing but the standard library on the runner:
`adb exec-out screencap` writes a 12-byte header (width, height, format) and then RGBA_8888 pixels.
Sampling every 97th pixel keeps it cheap on a 1080x1920 frame, and a changed pixel means any channel
moved by more than 8, so a dithering artifact does not read as a screen change.

Usage: frame-diff.py before.raw after.raw  ->  prints a percentage like 12.3
A missing or unreadable frame prints 0, which the caller treats as "no change": an unmeasured frame
must never read as a change that did not happen.
"""
import sys

try:
    a = open(sys.argv[1], "rb").read()
    b = open(sys.argv[2], "rb").read()
except (OSError, IndexError):
    print(0)
    raise SystemExit

if len(a) != len(b) or len(a) < 64:
    print(0)
    raise SystemExit

pa, pb = a[12:], b[12:]
step = 4 * 97
diff = tot = 0
for i in range(0, len(pa) - 4, step):
    if abs(pa[i] - pb[i]) > 8 or abs(pa[i + 1] - pb[i + 1]) > 8 or abs(pa[i + 2] - pb[i + 2]) > 8:
        diff += 1
    tot += 1
print(round(100.0 * diff / max(tot, 1), 1))
