#!/usr/bin/env python3
"""Rebuild Sentrix's Android marks and launcher icons from the brand source mark.

The app was carrying two drawings: the launcher icon and both splash marks were an older
three-lobe loop, while the site, the web console and brand/icons/sentrix were the infinity
ribbon the user picked (option 9, 2026-12-05). The opening cover drew the loop and the page
under it drew the ribbon, so the handover changed the drawing of the mark.

Every file below is generated from brand/icons/sentrix/source-mark.png, trimmed of its own
padding and then contained (never stretched) in the box each slot needs:

  drawable-*/splash_mark.png    square canvas, mark spanning the full width - the cover's mark
  drawable-*/splash_icon.png    288 dp canvas, mark at 0.398 of it - the Android 12+ slot
  mipmap-*/ic_launcher.png      legacy icon, mark contained in 0.88 of the canvas
  mipmap-*/ic_launcher_foreground.png   adaptive foreground, 0.60 (inside the safe zone)
  mipmap-*/ic_launcher_monochrome.png   the same shape as a white silhouette

Usage: python3 sxa229/make-mark.py <source-mark.png> [<app-dir>]
"""
import os
import sys
from PIL import Image

SPLASH_MARK = {"mdpi": 107, "hdpi": 160, "xhdpi": 213, "xxhdpi": 320, "xxxhdpi": 426}
SPLASH_ICON = {"mdpi": 288, "hdpi": 432, "xhdpi": 576, "xxhdpi": 864, "xxxhdpi": 1152}
LAUNCHER = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
FOREGROUND = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}


def contained(mark, canvas, fill):
    """Mark scaled to fit inside a square of `fill` x canvas, centred, never stretched."""
    box = max(1, int(round(canvas * fill)))
    w, h = mark.size
    scale = min(box / w, box / h)
    new = mark.resize((max(1, int(round(w * scale))), max(1, int(round(h * scale)))), Image.LANCZOS)
    out = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    out.paste(new, ((canvas - new.size[0]) // 2, (canvas - new.size[1]) // 2), new)
    return out


def silhouette(icon):
    """One colour, alpha kept: what Android's themed icons want."""
    out = Image.new("RGBA", icon.size, (255, 255, 255, 0))
    src = icon.load()
    dst = out.load()
    for y in range(icon.size[1]):
        for x in range(icon.size[0]):
            a = src[x, y][3]
            if a > 0:
                dst[x, y] = (255, 255, 255, a)
    return out


def main():
    src = sys.argv[1]
    app = sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(os.path.abspath(__file__))
    im = Image.open(src).convert("RGBA")
    bb = im.getbbox()
    if not bb:
        raise SystemExit("the source mark is empty")
    mark = im.crop(bb)
    print("source %s, ink %dx%d" % (src, mark.size[0], mark.size[1]))

    for dpi, px in SPLASH_MARK.items():
        p = os.path.join(app, "res", "drawable-" + dpi, "splash_mark.png")
        contained(mark, px, 1.0).save(p)
        print("wrote", p, px)

    for dpi, px in SPLASH_ICON.items():
        p = os.path.join(app, "res", "drawable-" + dpi, "splash_icon.png")
        contained(mark, px, 0.398).save(p)
        print("wrote", p, px)

    for dpi, px in LAUNCHER.items():
        p = os.path.join(app, "res", "mipmap-" + dpi, "ic_launcher.png")
        contained(mark, px, 0.88).save(p)
        print("wrote", p, px)

    for dpi, px in FOREGROUND.items():
        fg = contained(mark, px, 0.60)
        p = os.path.join(app, "res", "mipmap-" + dpi, "ic_launcher_foreground.png")
        fg.save(p)
        print("wrote", p, px)
        p = os.path.join(app, "res", "mipmap-" + dpi, "ic_launcher_monochrome.png")
        silhouette(fg).save(p)
        print("wrote", p, px)


if __name__ == "__main__":
    main()
