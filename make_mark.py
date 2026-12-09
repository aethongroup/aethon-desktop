"""Nur brand mark: one drawing, every size.

The drawing is the one the user picked (design/icon-07.png): three nested
mihrab arches, cream ground, deep green stroke, stroke width 3.6% of the
canvas, arch centreline tops at 20/26/32, one baseline at 82.

Rules it follows (RULES.md, "Icon rule from main"):
  * the drawing is never redrawn and the stroke is never thickened;
  * the full-bleed icons carry the mark at 1.0 of the canvas, exactly as in
    the picked cell (the shipped ones had it at 0.92, which is why they
    measured 29.6/255 away from the cell);
  * only the platform-masked icons (maskable, adaptive foreground) shrink the
    mark, and only to fit their safe zone - those are not the app icon.
"""
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'icons')
CREAM = (243, 234, 215)
GREEN = (14, 59, 46)
DARK = (22, 33, 28)
GOLD = (214, 164, 100)

LW_FRAC = 0.036          # stroke, as a fraction of the mark's box
ARCHES = (               # (width, top) as fractions of the mark's box
    (0.60, 0.20),
    (0.46, 0.26),
    (0.32, 0.32),
)
BASE = 0.82              # one baseline for all three arches


def _arch(d, cx, top, w, h, colour, lw):
    """mihrab arch: semicircular head + two legs + baseline, stroke lw wide"""
    x0, x1 = cx - w / 2, cx + w / 2
    d.arc([x0, top, x1, top + w], 180, 360, fill=colour, width=lw)
    d.line([x0 + lw / 2, top + w / 2, x0 + lw / 2, top + h - lw / 2], fill=colour, width=lw)
    d.line([x1 - lw / 2, top + w / 2, x1 - lw / 2, top + h - lw / 2], fill=colour, width=lw)
    d.line([x0 + lw / 2, top + h - lw / 2, x1 - lw / 2, top + h - lw / 2], fill=colour, width=lw)


def icon(size, frac=1.0, bg=CREAM, stroke=GREEN, ss=4):
    n = size * ss
    im = Image.new('RGBA', (n, n), (bg + (255,)) if bg else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    se = n * frac
    off = (n - se) / 2
    cx = n / 2
    lw = max(1, int(se * LW_FRAC))
    for w, top in ARCHES:
        _arch(d, cx, off + se * top, se * w, se * (BASE - top), stroke, lw)
    return im.resize((size, size), Image.LANCZOS)


def svg(bg, stroke, rx=0):
    """same geometry as the raster, in a 100-unit box"""
    lw = 3.58
    parts = []
    for w, top in ARCHES:
        x0, x1 = 50 - w * 100 / 2, 50 + w * 100 / 2
        cy = top * 100 + w * 100 / 2          # arc centre
        r = w * 100 / 2 - lw / 2              # centreline radius (stroke grows inward)
        base = BASE * 100 - lw / 2            # baseline centreline
        parts.append(
            '<path d="M%.2f %.2f A%.2f %.2f 0 0 1 %.2f %.2f L%.2f %.2f L%.2f %.2f Z" '
            'fill="none" stroke="%s" stroke-width="%.2f"/>'
            % (x0 + lw / 2, cy, r, r, x1 - lw / 2, cy,
               x1 - lw / 2, base, x0 + lw / 2, base, stroke, lw))
    rect = '<rect width="100" height="100"%s fill="%s"/>' % (
        ' rx="%d"' % rx if rx else '', bg)
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">%s%s</svg>' % (rect, ''.join(parts))


def main():
    os.makedirs(OUT, exist_ok=True)
    wrote = []

    def save(name, im, mode='RGB'):
        p = os.path.join(OUT, name)
        (im.convert(mode) if mode else im).save(p)
        wrote.append(name)

    # the app icon: the picked drawing at full size
    save('icon-1024.png', icon(1024))
    save('icon-512.png', icon(512))
    save('icon-192.png', icon(192))
    save('apple-touch-icon-180.png', icon(180))
    save('favicon-32.png', icon(32))
    save('icon-192-dark.png', icon(192, bg=DARK, stroke=GOLD))

    # platform-masked: the mark shrinks to fit the safe zone, nothing else changes
    save('icon-maskable-512.png', icon(512, 0.62))
    save('adaptive-foreground-432.png', icon(432, 0.60, None), None)
    save('adaptive-background-432.png', Image.new('RGB', (432, 432), CREAM))
    save('adaptive-foreground-1024.png', icon(1024, 0.60, None), None)
    save('adaptive-background-1024.png', Image.new('RGB', (1024, 1024), CREAM))

    for name, text in (
            ('favicon.svg', svg('#f3ead7', '#0e3b2e', rx=22)),
            ('favicon-dark.svg', svg('#16211c', '#d6a464', rx=22))):
        with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
            f.write(text)
        wrote.append(name)

    print('wrote %d files to %s' % (len(wrote), OUT))
    print(' '.join(wrote))


if __name__ == '__main__':
    main()
