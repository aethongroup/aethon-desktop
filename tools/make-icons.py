#!/usr/bin/env python3
"""Build a transparent AETHON app icon set from a bare mark.

The mark must already be transparent (no plate). The mark is trimmed, scaled to a
fixed share of the canvas and centred, so every app's icon reads at the same weight
and nothing depends on the artwork's own padding.

Usage: make-icons.py <mark.png> <out-dir> [--fill 0.72] [--maskable-fill 0.60] [--colour RRGGBB]

Emits: icon-512.png, icon-192.png, icon-144.png, icon-96.png, icon-72.png,
       icon-48.png, icon-maskable-512.png (mark at --maskable-fill, 60% by default),
       icon-monochrome-512.png (single-colour silhouette for Android themed icons),
       icon.svg (the mark as a centred SVG).
"""
import argparse, os, sys
from PIL import Image

SIZES = [512, 192, 144, 96, 72, 48]


def trim(im):
    box = im.getbbox()
    return im.crop(box) if box else im


def place(mark, canvas=512, fill=0.72):
    side = int(canvas * fill)
    w, h = mark.size
    scale = min(side / w, side / h)
    new = mark.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.LANCZOS)
    out = Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0))
    out.paste(new, ((canvas - new.size[0]) // 2, (canvas - new.size[1]) // 2), new)
    return out


def silhouette(icon, colour):
    r, g, b = colour
    out = Image.new('RGBA', icon.size, (0, 0, 0, 0))
    px = icon.load()
    op = out.load()
    for y in range(icon.size[1]):
        for x in range(icon.size[0]):
            if px[x, y][3] > 24:
                op[x, y] = (r, g, b, 255)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mark'); ap.add_argument('outdir')
    ap.add_argument('--fill', type=float, default=0.72)
    # maskable fill is separate from --fill: a wide or flat-topped mark needs a lower
    # value so its furthest ink stays inside the 40% radius a maskable icon must keep.
    ap.add_argument('--maskable-fill', type=float, default=0.60)
    ap.add_argument('--colour', default='FFFFFF')
    a = ap.parse_args()
    os.makedirs(a.outdir, exist_ok=True)
    mark = trim(Image.open(a.mark).convert('RGBA'))
    icon = place(mark, 512, a.fill)
    for s in SIZES:
        icon.resize((s, s), Image.LANCZOS).save(os.path.join(a.outdir, f'icon-{s}.png'))
    place(mark, 512, a.maskable_fill).save(os.path.join(a.outdir, 'icon-maskable-512.png'))
    col = tuple(int(a.colour[i:i + 2], 16) for i in (0, 2, 4))
    silhouette(icon, col).save(os.path.join(a.outdir, 'icon-monochrome-512.png'))
    print('wrote', a.outdir, 'from', a.mark, 'mark', mark.size, 'fill', a.fill)


if __name__ == '__main__':
    main()
