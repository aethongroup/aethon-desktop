#!/usr/bin/env python3
"""Which side the first painted ink sits on, in a strip of cold-start frames.

The app puts its account chip in the top band, so the first frame that carries any ink carries it, and
the side that ink sits on is the page's direction: right in English, left in Arabic. This measures the
pixels, not a document attribute, because a document attribute can be right while the screen is not.
"""
import sys, glob, os
from PIL import Image

def centroid(p):
    im = Image.open(p).convert('L'); w, h = im.size; px = im.load()
    for y in range(h):
        row = [x for x in range(w) if px[x, y] > 110]
        if len(row) >= 6:
            return w, h, y, sum(row) / len(row), len(row)
    return w, h, None, None, 0

def main():
    if len(sys.argv) < 2:
        print('usage: dir-of-first-ink.py <frame-dir> [--expect rtl|ltr]'); return 2
    d = sys.argv[1]
    expect = sys.argv[sys.argv.index('--expect') + 1] if '--expect' in sys.argv else None
    files = sorted(glob.glob(os.path.join(d, 'f*.png')))
    if not files:
        print(f'FAIL: no frames in {d}, so nothing was measured'); return 1
    first = None
    for f in files:
        w, h, y, cx, n = centroid(f)
        if cx is not None:
            first = (f, y, cx, w); break
    if not first:
        print(f'FAIL: none of the {len(files)} frames in {d} carried ink'); return 1
    f, y, cx, w = first
    side = 'rtl' if cx < w / 2 else 'ltr'
    print(f'{os.path.basename(f)}: first ink at y={y}, x-centroid {cx:.1f} of {w} -> {side} ({len(files)} frames)')
    if expect and side != expect:
        print(f'FAIL: expected {expect}, measured {side}'); return 1
    print(f'PASS: the first frame that carries ink is {side}')
    return 0

sys.exit(main())
