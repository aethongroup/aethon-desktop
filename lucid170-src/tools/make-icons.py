#!/usr/bin/env python3
"""Regenerate LUCID launcher icons and splash screens from www/icon-1024.png.

Run from the project root:  python3 tools/make-icons.py
Needs Pillow.
"""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
SRC = os.path.join(ROOT, 'www', 'icon-1024.png')
BG = (6, 6, 13, 255)          # #06060D
GLOW = (124, 92, 255, 90)     # accent #7C5CFF

src = Image.open(SRC).convert('RGBA')


def orb(size):
    return src.resize((size, size), Image.LANCZOS)


def tile(size, orb_ratio=0.84, circle=False, radius_ratio=0.22):
    mask = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(mask)
    if circle:
        d.ellipse((0, 0, size - 1, size - 1), fill=255)
    else:
        d.rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * radius_ratio), fill=255)
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    im.paste(Image.new('RGBA', (size, size), BG), (0, 0), mask)
    o = int(size * orb_ratio)
    im.alpha_composite(orb(o), ((size - o) // 2, (size - o) // 2))
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def foreground(size, ratio=0.667):
    """Adaptive icon foreground: the mark inside the 66dp safe zone of 108dp."""
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    o = int(size * ratio)
    im.alpha_composite(orb(o), ((size - o) // 2, (size - o) // 2))
    return im


def splash(w, h):
    im = Image.new('RGBA', (w, h), BG)
    o = int(min(w, h) * 0.34)
    cx, cy = w // 2, h // 2
    glow = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((cx - o, cy - o, cx + o, cy + o), fill=GLOW)
    glow = glow.filter(ImageFilter.GaussianBlur(int(min(w, h) * 0.06)))
    im = Image.alpha_composite(im, glow)
    im.alpha_composite(orb(o), (cx - o // 2, cy - o // 2))
    return im.convert('RGB')


def main():
    for name, mult in {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}.items():
        base = int(48 * mult)
        d = os.path.join(RES, 'mipmap-' + name)
        os.makedirs(d, exist_ok=True)
        tile(base).save(os.path.join(d, 'ic_launcher.png'))
        tile(base, circle=True).save(os.path.join(d, 'ic_launcher_round.png'))
        foreground(int(108 * mult)).save(os.path.join(d, 'ic_launcher_foreground.png'))
    tile(512, orb_ratio=0.9).save(os.path.join(RES, 'ic_launcher-playstore.png'))

    sizes = {
        'drawable': (480, 320),
        'drawable-port-mdpi': (320, 480), 'drawable-port-hdpi': (480, 800),
        'drawable-port-xhdpi': (720, 1280), 'drawable-port-xxhdpi': (960, 1600),
        'drawable-port-xxxhdpi': (1280, 1920),
        'drawable-land-mdpi': (480, 320), 'drawable-land-hdpi': (800, 480),
        'drawable-land-xhdpi': (1280, 720), 'drawable-land-xxhdpi': (1600, 960),
        'drawable-land-xxxhdpi': (1920, 1280),
    }
    for folder, (w, h) in sizes.items():
        d = os.path.join(RES, folder)
        os.makedirs(d, exist_ok=True)
        splash(w, h).save(os.path.join(d, 'splash.png'), optimize=True)
    print('icons + splash regenerated in', RES)


if __name__ == '__main__':
    main()
