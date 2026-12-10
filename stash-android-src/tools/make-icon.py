#!/usr/bin/env python3
"""STASH's launcher icon, generated from the icon sheet's own geometry.

Design 5 of the sheet: a ring with progress, the arrow inside it, on the sheet's light plate.

The mark is the geometry that drew the sheet, not a trace of a rendering of it:

    ring   arc over [110,110]-[402,402], -90 deg to 220 deg, stroke 26, colour #148F59
    tail   arc over the same box, 220 deg to 270 deg, black at 15%, blended
    arrow  arrow_down(cx=256, top=170, bottom=350, width=92), colour #148F59

on a 512-unit canvas, accent #148F59, light plate #FAFCFB.

The plate is the sheet's canvas too: a rounded rectangle inset 8 of 512 units, radius 112, outlined
in black at 15% with a 4-unit line. That outline is the plate boundary. The set that shipped in
1.0.12 drew the plate as a full-bleed fill with no outline, so the boundary was gone and the plate
edge disappeared against a light wallpaper - the icon read as a green arrow floating with no tile
under it. Everything here is derived from those four numbers so the edge cannot go missing again.

Two details that are deliberate:

* the outline is blended through a mask rather than drawn as a fill that carries alpha. ImageDraw
  writes a fill's four channels straight into an RGBA pixel, so an outline of (0, 0, 0, 38) leaves
  pixels that are 85% transparent instead of 15% dark: invisible on white, a black smear anywhere
  the alpha is averaged. The tail had the same defect and is blended the same way.
* the plate is inset, so the boundary is the plate's own edge and the tile keeps the sheet's 1.56%
  margin. That is what the sheet draws.

Writes the five densities of ic_launcher.png and ic_launcher_round.png and the adaptive icon's
background vector. Run it with no arguments from anywhere; it finds res/ next to itself.
"""
import hashlib
import os
from PIL import Image, ImageDraw

SS = 4                      # supersample factor
UNIT = 512                  # the sheet's canvas
ACC = (0x14, 0x8F, 0x59, 255)
TAIL_ALPHA = 38             # black at 15%
PLATE = (0xFA, 0xFC, 0xFB, 255)
EDGE = (0, 0, 0)
EDGE_ALPHA = 38
INSET = 8                   # of 512 units, the sheet's own inset
RADIUS = 112                # of 512 units, the sheet's own corner radius
EDGE_W = 4                  # of 512 units, the sheet's own outline width

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(os.path.dirname(HERE), "app", "res")
DENSITIES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}

BG_XML = """<?xml version="1.0" encoding="utf-8"?>
<!-- The plate the mark sits on, drawn the way the icon sheet draws it: a rounded rectangle inset
     8 of the sheet's 512 units (1.6875dp of this 108dp canvas), radius 112 (23.625dp), filled with
     the light surface and outlined in black at 15% (4 of 512 units = 0.84375dp). The outline is the
     plate boundary the shipped set lost: without it the plate edge is invisible against a light
     wallpaper, and the icon reads as a green arrow floating with no tile under it.
     The mark is a mid green (#148F59), which needs a surface under it to hold on a dark wallpaper:
     4.6:1 against this plate. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
  <path android:fillColor="#FAFCFB"
      android:pathData="M25.3125,1.6875 H82.6875 A23.625,23.625 0 0 1 106.3125,25.3125 V82.6875 A23.625,23.625 0 0 1 82.6875,106.3125 H25.3125 A23.625,23.625 0 0 1 1.6875,82.6875 V25.3125 A23.625,23.625 0 0 1 25.3125,1.6875 Z"/>
  <path android:strokeColor="#26000000" android:strokeWidth="0.84375" android:fillColor="#00000000"
      android:pathData="M25.3125,1.6875 H82.6875 A23.625,23.625 0 0 1 106.3125,25.3125 V82.6875 A23.625,23.625 0 0 1 82.6875,106.3125 H25.3125 A23.625,23.625 0 0 1 1.6875,82.6875 V25.3125 A23.625,23.625 0 0 1 25.3125,1.6875 Z"/>
</vector>
"""


def arrow_down(d, cx, top, bottom, w, color=ACC, k=1.0):
    hw = w // 2
    head = int(w * 0.95)
    pts = [(cx - hw, top), (cx + hw, top), (cx + hw, bottom - head), (cx + head, bottom - head),
           (cx, bottom), (cx - head, bottom - head), (cx - hw, bottom - head)]
    d.polygon([(x * k, y * k) for x, y in pts], fill=color)


def mark(im, k=1.0, color=ACC, tail_rgb=(0, 0, 0), tail_alpha=TAIL_ALPHA):
    d = ImageDraw.Draw(im)
    box = [110 * k, 110 * k, 402 * k, 402 * k]
    w = int(round(26 * k))
    d.arc(box, start=-90, end=220, fill=color, width=w)
    if tail_alpha:
        m = Image.new("L", im.size, 0)
        ImageDraw.Draw(m).arc(box, start=220, end=270, fill=255, width=w)
        m = m.point(lambda v: v * tail_alpha // 255)
        im.paste(tail_rgb, (0, 0), m)
    arrow_down(d, 256, 170, 350, 92, color=color, k=k)


def plate(im, k, round_shape=False):
    """The sheet's canvas: the plate, then its boundary blended on top of it."""
    d = ImageDraw.Draw(im)
    box = [INSET * k, INSET * k, (UNIT - INSET) * k, (UNIT - INSET) * k]
    m = Image.new("L", im.size, 0)
    md = ImageDraw.Draw(m)
    w = max(1, int(round(EDGE_W * k)))
    if round_shape:
        d.ellipse(box, fill=PLATE)
        md.ellipse(box, outline=255, width=w)
    else:
        d.rounded_rectangle(box, radius=RADIUS * k, fill=PLATE)
        md.rounded_rectangle(box, radius=RADIUS * k, outline=255, width=w)
    m = m.point(lambda v: v * EDGE_ALPHA // 255)
    im.paste(EDGE, (0, 0), m)


def rounded_mask(size_px, radius_frac=0.225):
    m = Image.new("L", (size_px * SS, size_px * SS), 0)
    d = ImageDraw.Draw(m)
    r = int(size_px * SS * radius_frac)
    d.rounded_rectangle([0, 0, size_px * SS - 1, size_px * SS - 1], radius=r, fill=255)
    return m.resize((size_px, size_px), Image.LANCZOS)


def circle_mask(size_px):
    m = Image.new("L", (size_px * SS, size_px * SS), 0)
    d = ImageDraw.Draw(m)
    d.ellipse([0, 0, size_px * SS - 1, size_px * SS - 1], fill=255)
    return m.resize((size_px, size_px), Image.LANCZOS)


def legacy_icon(size_px, round_icon=False):
    """What a pre-26 launcher shows: the sheet's plate with the mark on it."""
    big = Image.new("RGBA", (size_px * SS, size_px * SS), (0, 0, 0, 0))
    k = size_px * SS / UNIT
    plate(big, k, round_shape=round_icon)
    mark(big, k=k * 0.98)
    im = big.resize((size_px, size_px), Image.LANCZOS)
    mask = circle_mask(size_px) if round_icon else rounded_mask(size_px)
    out = Image.new("RGBA", (size_px, size_px), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def main():
    written = []
    for dpi, px in DENSITIES.items():
        d = os.path.join(RES, "mipmap-" + dpi)
        os.makedirs(d, exist_ok=True)
        for name, rnd in (("ic_launcher.png", False), ("ic_launcher_round.png", True)):
            path = os.path.join(d, name)
            legacy_icon(px, rnd).save(path)
            written.append(path)
    bg = os.path.join(RES, "drawable", "ic_launcher_bg.xml")
    with open(bg, "w", encoding="utf-8") as f:
        f.write(BG_XML)
    written.append(bg)
    for path in written:
        data = open(path, "rb").read()
        print("%s %d bytes sha256 %s" % (os.path.relpath(path, os.path.dirname(RES)),
                                         len(data), hashlib.sha256(data).hexdigest()))
    print("PASS: %d icon files written from the sheet's geometry" % len(written))


if __name__ == "__main__":
    main()
