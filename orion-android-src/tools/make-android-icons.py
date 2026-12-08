#!/usr/bin/env python3
"""Regenerate ORION's Android launcher icons from the mark, shape only on transparency.

The user's rule (7 December): icons are the shape alone on transparency, no
background square. So the adaptive icon's background layer goes transparent and
both the legacy mipmaps and the adaptive foreground carry the mark alone, with
the foreground inset into the 66/108 safe zone so no launcher mask eats it.

The mark is the four overlapping circles on the dark glass tile (chosen 6 December).
orion-mark/orion-mark-1024.png in this repository is the twisted-ribbon mark that
was tried and dropped; rendering from it produces a different icon set, so do not.

Source: tools/orion-mark-1024.png, committed beside this script.
  md5 7f5687bb1c76187256605c18b02609ad  1024x1024  624627 bytes
That file reproduces every icon currently shipped, pixel for pixel. It is not the
file in orion-mark/: different artwork, different md5, different icons.

Usage: python3 tools/make-android-icons.py [path-to-art]   (defaults to the file above)
"""
import os, sys
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(HERE, 'app', 'src', 'main', 'res')
ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'orion-mark-1024.png')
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
    path = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('ORION_MARK', ART)
    src = mark(path)
    n = 0
    for d, s in LEGACY.items():
        render(src, s, GLYPH).save(os.path.join(RES, 'mipmap-' + d, 'ic_launcher.png'), optimize=True)
        n += 1
    for d, s in ADAPTIVE.items():
        render(src, s, SAFE).save(os.path.join(RES, 'mipmap-' + d, 'ic_launcher_foreground.png'), optimize=True)
        n += 1
    print('make-android-icons: %d files, mark %dx%d, legacy %.0f%%, adaptive safe zone %.1f%%'
          % (n, src.width, src.height, GLYPH * 100, SAFE * 100))


if __name__ == '__main__':
    main()
