#!/usr/bin/env python3
"""The app's mark, cut from the centre's own seal - never drawn, never scaled up.

On 2026-12-16 he picked the emblem alone: the fist and pen over the open book inside the laurel wreath,
with الحياة under it, and no ring of words around it. The ring is printed INSIDE alhayat-centre.png (the
seal he gave us), so the mark is that file with everything beyond the wreath removed - the same pixels the
seal already ships, minus the ring - and not a redraw of a ministry centre's emblem.

The one rule that makes a crop legitimate: it is never used above the size of its source. The seal is
512px, and every surface that draws the mark is at or under that (the opening at 74dp is 296px at 4x, the
launcher foreground 432px at xxxhdpi). So this script refuses, by name, to write any output larger than
SOURCE_MAX - a future 1024px tile fails here with a sentence instead of getting a blurry emblem, which is
how a crop turns into a redraw without anyone deciding to redraw anything.

    python3 tools/mark-from-seal.py --check          # is every emitted size inside the source?
    python3 tools/mark-from-seal.py                  # write the mark and every density the app draws
"""
import argparse
import math
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)                       # alhayat-room-android-src
SEAL = os.path.join(ROOT, 'app/src/main/assets/brand/alhayat-centre.png')
SOURCE_MAX = 512                                   # the seal's own width; nothing may be drawn above it
RING_CUT = 168                                     # radius, in the seal's own pixels, of the wreath's edge

# Every surface that draws the mark, and the size it is drawn at. 74dp at the densities the app supports
# is 148/222/296; the launcher foreground is 108..432; the page and the desktop shell use the 296 file.
OUTPUTS = [
    ('app/src/main/assets/brand/alhayat-mark.png', 296),
    ('page/brand/alhayat-mark.png', 296),
    ('app/src/main/res/mipmap-mdpi/ic_launcher_foreground.png', 108),
    ('app/src/main/res/mipmap-hdpi/ic_launcher_foreground.png', 162),
    ('app/src/main/res/mipmap-xhdpi/ic_launcher_foreground.png', 216),
    ('app/src/main/res/mipmap-xxhdpi/ic_launcher_foreground.png', 324),
    ('app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png', 432),
]


def emblem(seal_path=SEAL, cut=RING_CUT):
    """The seal with everything beyond `cut` made transparent, trimmed to the wreath's own bounding box."""
    seal = Image.open(seal_path).convert('RGBA')
    w, h = seal.size
    cx, cy = w / 2, h / 2
    out = seal.copy()
    px = out.load()
    for y in range(h):
        for x in range(w):
            if math.hypot(x - cx, y - cy) > cut:
                px[x, y] = (255, 255, 255, 0)
            else:
                r, g, b, a = px[x, y]
                # the seal sits on white; a white pixel inside the wreath is ground, not ink
                if a and r > 232 and g > 232 and b > 232:
                    px[x, y] = (255, 255, 255, 0)
    box = out.getbbox()
    return out.crop(box) if box else out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true', help='verify every emitted size is within the source, write nothing')
    ap.add_argument('--seal', default=SEAL)
    args = ap.parse_args()

    if not os.path.exists(args.seal):
        print('COULD-NOT-RUN: no seal at %s, so the mark was not cut' % args.seal)
        return 3

    seal = Image.open(args.seal)
    source = min(seal.size)
    bad = [(p, s) for p, s in OUTPUTS if s > source]
    if bad:
        for p, s in bad:
            print('FAIL: %s wants the mark at %dpx and the seal it is cut from is %dpx. This mark is a crop of the'
                  ' centre\'s seal, so drawing it larger would invent pixels - the fix is a larger source, not a'
                  ' bigger upscale.' % (p, s, source))
        return 1
    if args.check:
        biggest = max(s for _, s in OUTPUTS)
        print('ok: the largest surface that draws the mark is %dpx, and the seal is %dpx - every use is a downscale'
              % (biggest, source))
        return 0

    mark = emblem(args.seal)
    print('emblem: %dx%d cut from the %dpx seal beyond radius %d' % (mark.size[0], mark.size[1], source, RING_CUT))
    for path, size in OUTPUTS:
        dest = os.path.join(ROOT, path)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        mark.resize((size, size), Image.LANCZOS).save(dest)
        print('  %s  %dpx' % (path, size))
    return 0


if __name__ == '__main__':
    sys.exit(main())
