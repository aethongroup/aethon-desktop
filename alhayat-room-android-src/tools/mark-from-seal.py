#!/usr/bin/env python3
"""The app's mark, taken from the owner's own cut - never drawn, never scaled up.

On 2026-12-25 the owner sent the centre's seal and said the app's mark is the emblem without the outer
circle: the fist and pen over the open book inside the laurel wreath, no ring of words around it. He cut it
himself, out of his own picture, and that cut is the artwork - this script does not crop a ring out of the
seal any more, because the ring is already gone from the file it reads.

ONE MASTER, ONE RENDERER PER DESTINATION. The master is brand/icons/alhayat/source-mark.png, and the launcher
set for both Al-Hayat trees is written by tools/brand/make-icons.py from that same file. This script writes
only the marks the page and the app draw inside themselves (296px), so the launcher cannot be built twice by
two different pieces of arithmetic - which is how the room's mipmaps and its page mark would drift apart the
first time someone ran one of them.

The one rule that makes a downscale legitimate: it is never used above the size of its source. Every surface
here is at or under the master's own width, and the script refuses, by name, to write anything larger - a
future 1024px tile fails here with a sentence instead of getting a blurry emblem, which is how a downscale
turns into a redraw without anyone deciding to redraw anything.

    python3 tools/mark-from-seal.py --check          # is every emitted size inside the source?
    python3 tools/mark-from-seal.py                  # write the mark at every size the app draws
"""
import argparse
import math
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)                       # alhayat-room-android-src
SEAL = os.path.join(os.path.dirname(ROOT), 'brand', 'icons', 'alhayat', 'source-mark.png')  # the owner's cut
SOURCE_MAX = 464                                   # the master's own width; nothing may be drawn above it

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
    # The room's own web tree, which is the surface a person actually looks at: the page header, the sign-in
    # header and the opening frame all draw one of these three. The path here used to name page/brand/, which
    # no file in this tree reads and no commit ever held - so the tool wrote a directory nobody served while
    # the files the page really loads kept the old mark.
    # 463 is the master's own width: the file was 512 before and nothing draws it above 296, so it is
    # written at the size of the artwork rather than padded or upscaled to keep a number in a filename.
    ('../alhayat-room/app/brand/alhayat-mark.png', 463, 'mark'),
    ('../alhayat-room/app/brand/alhayat-mark-148.png', 148, 'mark'),
    ('../alhayat-room/app/brand/alhayat-mark-96.png', 96, 'mark'),
    # The trial page is a link the owner opens, so it carries the same mark: a page still showing the old
    # seal is the same defect wherever it is served.
    ('../alhayat-trials/dir7/brand/alhayat-mark-148.png', 148, 'mark'),
    ('../alhayat-trials/dir7/brand/alhayat-mark-96.png', 96, 'mark'),
]
# The launcher set - foreground, monochrome, legacy and round, five densities - is written by
# tools/brand/make-icons.py from the same master. It used to be written here as well, and two tools writing
# the same files from different arithmetic is how a tile and a page end up showing different marks.


def emblem(seal_path=SEAL):
    """The owner's cut, trimmed to the artwork's own bounding box, with its white ground made transparent.

    There is no ring to remove: the file he sent has none. What is left is the seal's own habit of carrying a
    white ground, which is ground and not ink, so it goes transparent rather than sitting as a white box on a
    dark surface.
    """
    src = Image.open(seal_path).convert('RGBA')
    out = src.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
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
        print('COULD-NOT-RUN: no mark at %s, so nothing was written' % args.seal)
        return 3

    seal = Image.open(args.seal)
    source = min(seal.size)
    bad = [(p, s) for p, s, _k in OUTPUTS if s > source]
    if bad:
        for p, s in bad:
            print('FAIL: %s wants the mark at %dpx and the master it comes from is %dpx. This mark is the owner\'s'
                  ' own cut, so drawing it larger would invent pixels - the fix is a larger source, not a'
                  ' bigger upscale.' % (p, s, source))
        return 1
    if args.check:
        biggest = max(s for _, s, _k in OUTPUTS)
        print('ok: the largest surface that draws the mark is %dpx, and the master is %dpx - every use is a downscale'
              % (biggest, source))
        return 0

    mark = emblem(args.seal)
    print('emblem: %dx%d trimmed from the %dpx master' % (mark.size[0], mark.size[1], source))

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
