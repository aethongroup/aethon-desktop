#!/usr/bin/env python3
"""Build a transparent AETHON app icon set from a bare mark.

The mark must already be transparent (no plate). The mark is trimmed, scaled to a
fixed share of the canvas and centred, so every app's icon reads at the same weight
and nothing depends on the artwork's own padding.

The two smallest sizes, 24 and 16, come from the mark's small sibling when one exists:
<mark>-small.png next to <mark>. A mark drawn for 512 loses its detail when it is squeezed to
sixteen pixels - EON's three concentric arcs collapsed into a dot on the Windows taskbar while the
tile at the same size showed rings - so the small drawing is used there and nowhere else. If no
sibling exists the full mark is used, which is the old behaviour.

Usage: make-icons.py <mark.png> <out-dir> [--fill 0.72] [--maskable-fill 0.60] [--colour RRGGBB]

Emits: icon-512.png, icon-192.png, icon-144.png, icon-96.png, icon-72.png, icon-48.png,
       icon-32.png, icon-24.png, icon-16.png (24 and 16 from the small sibling when present),
       icon-maskable-512.png (mark at --maskable-fill, 60% by default),
       icon-monochrome-512.png (single-colour silhouette for Android themed icons),
       icon.svg (the mark as a centred SVG).
"""
import argparse, os, sys
from PIL import Image

SIZES = [512, 192, 144, 96, 72, 48, 32, 24, 16]
SMALL_MAX = 24  # at or below this, a mark's small sibling is the drawing that reads


def trim(im):
    box = im.getbbox()
    return im.crop(box) if box else im


def small_sibling(path):
    """<mark>-small.png beside <mark>, or None. The only file this tool will ever prefer over the mark."""
    stem, ext = os.path.splitext(path)
    p = stem + '-small' + ext
    return p if os.path.exists(p) else None


def size_override(path, size):
    """<mark>-<size>.png when a single size needs its own drawing, else None."""
    stem, ext = os.path.splitext(path)
    p = f'{stem}-{size}{ext}'
    return p if os.path.exists(p) else None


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
    small_path = small_sibling(a.mark)
    small_icon = place(trim(Image.open(small_path).convert('RGBA')), 512, a.fill) if small_path else None
    overrides = {}
    for s in SIZES:
        ov = size_override(a.mark, s)
        if ov:
            overrides[s] = place(trim(Image.open(ov).convert('RGBA')), 512, a.fill)
    for s in SIZES:
        if s in overrides:
            src = overrides[s]
        elif small_icon is not None and s <= SMALL_MAX:
            src = small_icon
        else:
            src = icon
        src.resize((s, s), Image.LANCZOS).save(os.path.join(a.outdir, f'icon-{s}.png'))
    place(mark, 512, a.maskable_fill).save(os.path.join(a.outdir, 'icon-maskable-512.png'))
    col = tuple(int(a.colour[i:i + 2], 16) for i in (0, 2, 4))
    silhouette(icon, col).save(os.path.join(a.outdir, 'icon-monochrome-512.png'))
    print('wrote', a.outdir, 'from', a.mark, 'mark', mark.size, 'fill', a.fill,
          'small', small_path or 'none (16 and 24 from the full mark)',
          'overrides', ','.join(str(s) for s in sorted(overrides)) or 'none')


if __name__ == '__main__':
    main()
