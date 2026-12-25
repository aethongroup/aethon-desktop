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
# THE OWNER CUT THE RING HIMSELF. On 2026-12-25 he sent the centre's seal with the outer circle and both
# text arcs removed and said that emblem is the app's mark, everywhere. So the emblem is the source, not the
# seal: nothing here cuts a radius any more, because cutting one would eat the wreath of a file that is
# already cut. The seal stays in the tree for the one screen that still shows the centre's full seal.
EMBLEM = os.path.join(ROOT, 'app/src/main/assets/brand/alhayat-emblem.png')
SOURCE_MAX = 512                                   # the seal's own width; nothing may be drawn above it
RING_CUT = 0                                     # 0 = the source is already ringless; the emblem is used as it is

# Every surface that draws the mark, and the size it is drawn at. 74dp at the densities the app supports
# is 148/222/296; the launcher foreground is 108..432; the page and the desktop shell use the 296 file.
# The launcher, at the sizes Android actually draws. An adaptive icon's canvas is 108dp and only the middle
# 66dp is guaranteed visible: a circular or squircle mask clips anything outside it, which is what the first
# attempt did at exactly the size nobody looks at. So the mark is drawn inside SAFE of the canvas on the
# foreground and the monochrome silhouette, and the legacy square icon carries the same mark on the app's own
# ground for launchers that have no adaptive icon at all.
SAFE = 0.51                                       # the lane's measured proportion: 220px of a 432px canvas
GROUND = (233, 237, 245, 255)                     # the light ground the app opens on
MONO = (255, 255, 255, 255)                       # themed icons tint the silhouette themselves

DENSITIES = [('mdpi', 108), ('hdpi', 162), ('xhdpi', 216), ('xxhdpi', 324), ('xxxhdpi', 432)]

OUTPUTS = [
    ('app/src/main/assets/brand/alhayat-mark.png', 296, 'mark'),
    ('page/brand/alhayat-mark.png', 296, 'mark'),
    # the web app and the desktop shell draw the mark from their own brand directory, from this same artwork
    ('../alhayat-room/app/brand/alhayat-mark.png', 296, 'mark'),
    ('../alhayat-room/app/brand/alhayat-mark-148.png', 148, 'mark'),
    ('../alhayat-room/app/brand/alhayat-mark-96.png', 96, 'mark'),
    # the PWA icons the package carries, which are the same mark on the app's own ground
    ('app/src/main/assets/icons/icon-192.png', 192, 'legacy'),
    ('app/src/main/assets/icons/icon-512.png', 512, 'legacy'),
]
for _d, _px in DENSITIES:
    OUTPUTS.append(('app/src/main/res/mipmap-%s/ic_launcher_foreground.png' % _d, _px, 'foreground'))
    OUTPUTS.append(('app/src/main/res/mipmap-%s/ic_launcher_monochrome.png' % _d, _px, 'monochrome'))
    OUTPUTS.append(('app/src/main/res/mipmap-%s/ic_launcher.png' % _d, int(round(_px * 4 / 9.0)), 'legacy'))


def emblem(seal_path=EMBLEM, cut=RING_CUT):
    """The seal with everything beyond `cut` made transparent, trimmed to the wreath's own bounding box."""
    seal = Image.open(seal_path).convert('RGBA')
    if not cut:
        box = seal.getbbox()
        return seal.crop(box) if box else seal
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
    ap.add_argument('--seal', default=EMBLEM)
    args = ap.parse_args()

    if not os.path.exists(args.seal):
        print('COULD-NOT-RUN: no seal at %s, so the mark was not cut' % args.seal)
        return 3

    seal = Image.open(args.seal)
    source = min(seal.size)
    # the size that has to fit in the source is the size the mark is DRAWN at, not the canvas it sits on: a legacy
    # tile or an adaptive foreground draws the mark at SAFE of the canvas and leaves the rest transparent.
    bad = [(p, s) for p, s, k in OUTPUTS if (s if k == 'mark' else int(round(s * SAFE))) > source]
    if bad:
        for p, s in bad:
            print('FAIL: %s wants the mark at %dpx and the seal it is cut from is %dpx. This mark is a crop of the'
                  ' centre\'s seal, so drawing it larger would invent pixels - the fix is a larger source, not a'
                  ' bigger upscale.' % (p, s, source))
        return 1
    if args.check:
        biggest = max(s for _, s, _k in OUTPUTS)
        print('ok: the largest surface that draws the mark is %dpx, and the seal is %dpx - every use is a downscale'
              % (biggest, source))
        return 0

    mark = emblem(args.seal)
    print('emblem: %dx%d cut from the %dpx seal beyond radius %d' % (mark.size[0], mark.size[1], source, RING_CUT))

    def silhouette(img):
        out = Image.new('RGBA', img.size, MONO)
        out.putalpha(img.getchannel('A'))
        return out

    for path, size, kind in OUTPUTS:
        dest = os.path.join(ROOT, path)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        if kind == 'mark':
            mark.resize((size, size), Image.LANCZOS).save(dest)
        else:
            canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0) if kind != 'legacy' else GROUND)
            inner = int(round(size * SAFE))
            piece = mark.resize((inner, inner), Image.LANCZOS)
            if kind == 'monochrome':
                piece = silhouette(piece)
            off = (size - inner) // 2
            canvas.alpha_composite(piece, (off, off))
            canvas.save(dest)
        print('  %s  %dpx  %s' % (path, size, kind))
    return 0


if __name__ == '__main__':
    sys.exit(main())
