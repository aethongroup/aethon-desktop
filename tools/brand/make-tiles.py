#!/usr/bin/env python3
"""Build the opaque install tiles - PWA icons and the site's touch icon - from the owner's white tile.

Why these are not the transparent mark: an install icon is a filled square that a phone or a browser draws
with no ground of its own, so a transparent PNG becomes a black or checkerboard tile on half the launchers in
the world. The owner's own cut of the mark on white is the artwork for that surface, and every tile here is a
downscale of it.

The maskable one is the reason this is a tool and not four copies: Android masks a maskable icon to a shape -
a circle on most phones - and only the middle 80% of the tile is guaranteed to survive that mask. The
emblem sits at 43.6% of the tile's width, so it is inside the safe circle at every size, and that is asserted
here rather than assumed: a tile whose ink reaches past SAFE fails the run by name instead of shipping a mark
with its laurel cut off on a Samsung.

    python3 tools/brand/make-tiles.py --check     # is every destination inside the safe zone, write nothing
    python3 tools/brand/make-tiles.py             # write every tile
"""
import argparse
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TILE = 'brand/icons/alhayat/tile-white-1024.png'
SAFE = 0.80                      # the share of a maskable tile Android guarantees survives its mask

DESTINATIONS = [
    ('alhayat-android-src/app/src/main/assets/icons/icon-192.png', 192, 'any'),
    ('alhayat-android-src/app/src/main/assets/icons/icon-512.png', 512, 'any'),
    ('alhayat-android-src/app/src/main/assets/icons/icon-maskable-512.png', 512, 'maskable'),
    ('alhayat-room-android-src/app/src/main/assets/icons/icon-192.png', 192, 'any'),
    ('alhayat-room-android-src/app/src/main/assets/icons/icon-512.png', 512, 'any'),
    ('alhayat-room-android-src/app/src/main/assets/icons/icon-maskable-512.png', 512, 'maskable'),
    ('alhayat-site/served/apple-touch-icon.png', 180, 'any'),
]


def ink_extent(img):
    """The artwork's width as a share of the tile: the widest run of non-white pixels."""
    g = img.convert('RGB')
    w, h = g.size
    px = g.load()
    lo, hi = w, -1
    for y in range(0, h, max(1, h // 256)):
        for x in range(0, w, max(1, w // 256)):
            r, gg, b = px[x, y]
            if not (r > 240 and gg > 240 and b > 240):
                lo = min(lo, x)
                hi = max(hi, x)
    return 0.0 if hi < 0 else (hi - lo) / float(w)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true', help='verify the safe zone and the sources, write nothing')
    ap.add_argument('--tile', default=os.path.join(ROOT, TILE))
    args = ap.parse_args()

    if not os.path.exists(args.tile):
        print('COULD-NOT-RUN: no tile at %s, so no install icon was written' % args.tile)
        return 3
    tile = Image.open(args.tile).convert('RGB')
    share = ink_extent(tile)
    print('the tile is %dx%d and its ink covers %.1f%% of the width' % (tile.size[0], tile.size[1], share * 100))
    if share > SAFE:
        print('FAIL: the tile\'s ink covers %.1f%% of its width and a maskable tile may only rely on the middle'
              ' %.0f%%, so the mask would cut the mark on a launcher that draws a circle' % (share * 100, SAFE * 100))
        return 1
    if share <= 0:
        print('FAIL: the tile carries no ink, so every icon written from it would be a blank square')
        return 1
    biggest = max(s for _p, s, _k in DESTINATIONS)
    if biggest > tile.size[0]:
        print('FAIL: a destination wants %dpx and the tile is %dpx - this is a downscale, never an upscale'
              % (biggest, tile.size[0]))
        return 1
    if args.check:
        print('ok: %d destination(s), largest %dpx, every one a downscale of the %dpx tile and inside the %.0f%% safe zone'
              % (len(DESTINATIONS), biggest, tile.size[0], SAFE * 100))
        return 0

    for path, size, kind in DESTINATIONS:
        dest = os.path.join(ROOT, path)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        tile.resize((size, size), Image.LANCZOS).save(dest, optimize=True)
        got = ink_extent(Image.open(dest))
        print('  %-70s %4dpx %-8s ink %.1f%%' % (path, size, kind, got * 100))
        if kind == 'maskable' and got > SAFE:
            print('FAIL: %s came out with its ink at %.1f%%, outside the safe zone' % (path, got * 100))
            return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
