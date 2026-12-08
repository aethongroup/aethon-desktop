#!/usr/bin/env python3
"""
The launcher icon is the ORION mark alone: the four orbs on a transparent field,
with no plate, tile or disc behind them. The adaptive icon's background layer
stays transparent and both the legacy mipmaps and the adaptive foreground carry
the mark alone, with the foreground inset into the 66/108 safe zone so no
launcher mask eats it.

The art is the mark the web tree ships, orion-mark-1024.png - the same four orbs
the dock and the About row draw. The dark glass tile that older art carried is
gone from every surface, so the file beside this script (tools/orion-mark-1024.png)
is no longer the source: rendering from it puts the plate back.

Usage: python3 tools/make-android-icons.py /path/to/orion-mark-1024.png
       (or set ORION_MARK)
"""
import os, sys
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(HERE, 'app', 'src', 'main', 'res')
LEGACY = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
ADAPTIVE = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
GLYPH = 0.80        # legacy icon: mark occupies 80% of the canvas
SAFE = 66.0 / 108.0  # adaptive foreground: 66dp safe zone inside 108dp


def mark(path):
    im = Image.open(path).convert('RGBA')
    a = im.split()[3].point(lambda v: 255 if v > 40 else 0)
    return im.crop(a.getbbox())


def render(src, size, frac):
    box = int(round(size * frac))
    k = box / float(max(src.size))
    small = src.resize((max(1, round(src.width * k)), max(1, round(src.height * k))), Image.LANCZOS)
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    canvas.paste(small, ((size - small.width) // 2, (size - small.height) // 2), small)
    return canvas


def main():
    src = mark(sys.argv[1] if len(sys.argv) > 1 else os.environ['ORION_MARK'])
    n = 0
    for d, s in LEGACY.items():
        render(src, s, GLYPH).save(os.path.join(RES, 'mipmap-' + d, 'ic_launcher.png'), optimize=True)
        n += 1
        # The round variant is the same mark on the same transparent field: a circular launcher mask
        # crops it, and pre-26 launchers draw this file as-is, so a disc drawn here is a plate there.
        render(src, s, GLYPH).save(os.path.join(RES, 'mipmap-' + d, 'ic_launcher_round.png'), optimize=True)
        n += 1
    for d, s in ADAPTIVE.items():
        render(src, s, SAFE).save(os.path.join(RES, 'mipmap-' + d, 'ic_launcher_foreground.png'), optimize=True)
        n += 1
    print('make-android-icons: %d files, mark %dx%d, legacy %.0f%%, adaptive safe zone %.1f%%'
          % (n, src.width, src.height, GLYPH * 100, SAFE * 100))


if __name__ == '__main__':
    main()
