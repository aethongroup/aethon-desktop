#!/usr/bin/env python3
"""Build FORGE's launcher icons from the mark the product actually has.

FORGE's mark is the letter F, option #11, which the owner chose on 2026-12-11 after rejecting the
icon before it. He overrode his own no-letterform rule for this one product, and FORGE is the only
product in the fleet where a letter is the mark. The striped hexagon this file used to call "the
product's mark" was #04 - the icon that pick replaced - and a rule about letterforms kept it in
this tree after he had already moved on.

So every icon here is derived from brand/icons/forge/source-mark.png - the chosen F - and nothing
is drawn by hand:
  ic_launcher.png            the F, contained in the square, transparent outside it
  ic_launcher_round.png      the same, for launchers that mask to a circle
  ic_launcher_foreground.png the adaptive foreground: the F inside the 66dp safe zone
  ic_launcher_monochrome.png a real silhouette of the F in one colour, for themed icons

usage: python3 forge-android-src/tools/make-icons.py
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
MARK = os.path.join(ROOT, "brand", "icons", "forge", "source-mark.png")
RES = os.path.join(ROOT, "forge-android-src", "res")

DENSITIES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}


def trimmed(img):
    box = img.getbbox()
    return img.crop(box) if box else img


def fitted(mark, canvas_px, fill):
    """The mark contained in a square canvas of canvas_px, occupying `fill` of it, centred, transparent."""
    side = int(round(canvas_px * fill))
    m = trimmed(mark)
    scale = min(side / m.width, side / m.height)
    m = m.resize((max(1, int(round(m.width * scale))), max(1, int(round(m.height * scale)))), Image.LANCZOS)
    out = Image.new("RGBA", (canvas_px, canvas_px), (0, 0, 0, 0))
    out.paste(m, ((canvas_px - m.width) // 2, (canvas_px - m.height) // 2), m)
    return out


def silhouette(mark, canvas_px, fill, colour=(255, 255, 255, 255)):
    """One colour, shape only: the mark's own alpha becomes the silhouette."""
    base = fitted(mark, canvas_px, fill)
    alpha = base.split()[3]
    out = Image.new("RGBA", (canvas_px, canvas_px), (0, 0, 0, 0))
    out.paste(Image.new("RGBA", canvas_px and (canvas_px, canvas_px), colour), (0, 0), alpha)
    return out


def main():
    mark = Image.open(MARK).convert("RGBA")
    written = []
    for name, px in DENSITIES.items():
        d = os.path.join(RES, "mipmap-" + name)
        os.makedirs(d, exist_ok=True)
        # A launcher icon is the mark, contained, with a little breathing room: 0.86 of the square.
        for f, fill in (("ic_launcher.png", 0.86), ("ic_launcher_round.png", 0.86)):
            p = os.path.join(d, f)
            fitted(mark, px, fill).save(p)
            written.append(p)
        # Adaptive layers are 108dp canvases: the foreground mark lives inside the 66dp safe zone.
        for f in ("ic_launcher_foreground.png", "ic_launcher_monochrome.png"):
            p = os.path.join(d, f)
            canvas = int(round(px * 108 / 48))
            if f == "ic_launcher_monochrome.png":
                silhouette(mark, canvas, 0.52).save(p)
            else:
                fitted(mark, canvas, 0.52).save(p)
            written.append(p)
    # The legacy root copy the manifest also points at.
    p = os.path.join(RES, "ic_launcher_monochrome.png")
    silhouette(mark, 432, 0.52).save(p)
    written.append(p)
    for p in written:
        print(p, Image.open(p).size)


if __name__ == "__main__":
    main()
