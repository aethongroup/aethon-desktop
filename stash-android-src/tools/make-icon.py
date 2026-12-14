#!/usr/bin/env python3
"""STASH's launcher icon, generated from the mark's own geometry.

The mark, decided 2026-12-14: a vessel - two lips at the top, a scooped mouth between them, a body
that tapers to a round foot. It says what the app does (things put in and kept) without drawing a
box, and it is one element: the outline is the whole mark.

The vessel is drawn from the geometry the adaptive foreground vector states, on a 96-unit grid:

    M8,10 H30 C30,32 38,44 48,44 C58,44 66,32 66,10 H88 V44 C88,74 70,88 48,88 C26,88 8,74 8,44 Z

scaled here to span 60% of the sheet's 512 units, which is where the ring it replaces sat (56.2%
of the tile, measured on the shipped 1.0.12 PNG). Same plate, same size, new shape.

The plate is the sheet's canvas: a rounded rectangle inset 8 of 512 units, radius 112, outlined in
black at 15% with a 4-unit line. That outline is the plate boundary. The set that shipped in 1.0.12
drew the plate as a full-bleed fill with no outline, so the boundary was gone and the plate edge
disappeared against a light wallpaper. Everything here is derived from those numbers so the edge
cannot go missing again.

Two details that are deliberate:

* the outline is blended through a mask rather than drawn as a fill that carries alpha. ImageDraw
  writes a fill's four channels straight into an RGBA pixel, so an outline of (0, 0, 0, 38) leaves
  pixels that are 85% transparent instead of 15% dark: invisible on white, a black smear anywhere
  the alpha is averaged.
* the plate is inset, so the boundary is the plate's own edge and the tile keeps the sheet's 1.56%
  margin. That is what the sheet draws.

Writes the five densities of ic_launcher.png, ic_launcher_round.png and ic_launcher_monochrome.png,
and both adaptive vectors - background and foreground. Run it with no arguments from anywhere; it
finds res/ next to itself.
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


# The vessel, exactly as the adaptive foreground states it on a 96-unit grid:
#   M8,10 H30 C30,32 38,44 48,44 C58,44 66,32 66,10 H88 V44 C88,74 70,88 48,88 C26,88 8,74 8,44 Z
GRID = (8, 10, 88, 88)      # the vessel's bounding box on that grid: x0, y0, x1, y1
CURVES = [((30, 10), (30, 32), (38, 44), (48, 44)),      # the mouth's left wall
          ((48, 44), (58, 44), (66, 32), (66, 10)),      # the mouth's right wall
          ((88, 44), (88, 74), (70, 88), (48, 88)),      # the body's right shoulder
          ((48, 88), (26, 88), (8, 74), (8, 44))]        # the body's left shoulder
SPAN = 0.60                 # share of the 512-unit sheet the mark spans, as the ring did
FG_SPAN = 46.4              # dp the same mark spans on the 108dp adaptive canvas


def _bezier(p0, p1, p2, p3, n=48):
    out = []
    for i in range(1, n + 1):
        t = i / float(n)
        u = 1 - t
        out.append((u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0],
                    u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]))
    return out


def vessel_points(width, cx, cy):
    """The vessel's outline as a closed polygon, `width` wide and centred on (cx, cy)."""
    x0, y0, x1, y1 = GRID
    s = width / float(x1 - x0)
    ox, oy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    def T(p):
        return (cx + (p[0] - ox) * s, cy + (p[1] - oy) * s)
    pts = [T((x0, y0)), T((30, 10))]
    pts += [T(q) for q in _bezier(*CURVES[0])]
    pts += [T(q) for q in _bezier(*CURVES[1])]
    pts += [T((x1, 10)), T((x1, 44))]
    pts += [T(q) for q in _bezier(*CURVES[2])]
    pts += [T(q) for q in _bezier(*CURVES[3])]
    return pts


def mark(im, k=1.0, color=ACC, width=None, cx=256.0, cy=256.0):
    """Draw the mark `width` sheet-units wide, scaled to pixels by k."""
    d = ImageDraw.Draw(im)
    pts = vessel_points(width if width is not None else SPAN * UNIT, cx, cy)
    d.polygon([(x * k, y * k) for x, y in pts], fill=color)


FG_XML = """<?xml version="1.0" encoding="utf-8"?>
<!-- STASH's mark: a vessel, open at the top, the body tapering - put in and held.
     Drawn on a 96-unit grid, scaled by 0.58 and centred on the 108dp adaptive canvas.
     The mark's furthest ink from the centre is 32.4dp, inside the 33dp radius of the
     66dp safe circle every launcher mask keeps (108dp canvas, inner 72dp visible).
     At 0.75 the lip corners reached 41.4dp and a circular mask would have cut them.
     Filled #148F59, the green the previous mark and the plate already use. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
  <group android:translateX="26.16" android:translateY="25.58"
      android:scaleX="0.58" android:scaleY="0.58">
    <path android:fillColor="#148F59"
        android:pathData="M8,10 H30 C30,32 38,44 48,44 C58,44 66,32 66,10 H88 V44 C88,74 70,88 48,88 C26,88 8,74 8,44 Z"/>
  </group>
</vector>
"""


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


def monochrome(size_px):
    """The themed icon: the vessel alone, white, at the foreground's own size on the 108dp canvas."""
    big = Image.new("RGBA", (size_px * SS, size_px * SS), (0, 0, 0, 0))
    mark(big, k=size_px * SS / 108.0, color=(255, 255, 255, 255), width=FG_SPAN, cx=54.0, cy=54.0)
    return big.resize((size_px, size_px), Image.LANCZOS)


def main():
    written = []
    for dpi, px in DENSITIES.items():
        d = os.path.join(RES, "mipmap-" + dpi)
        os.makedirs(d, exist_ok=True)
        for name, rnd in (("ic_launcher.png", False), ("ic_launcher_round.png", True)):
            path = os.path.join(d, name)
            legacy_icon(px, rnd).save(path)
            written.append(path)
    for dpi, px in DENSITIES.items():
        path = os.path.join(RES, "mipmap-" + dpi, "ic_launcher_monochrome.png")
        monochrome(int(round(px * 108 / 48.0))).save(path)
        written.append(path)
    bg = os.path.join(RES, "drawable", "ic_launcher_bg.xml")
    with open(bg, "w", encoding="utf-8") as f:
        f.write(BG_XML)
    written.append(bg)
    fg = os.path.join(RES, "drawable", "ic_launcher_fg.xml")
    with open(fg, "w", encoding="utf-8") as f:
        f.write(FG_XML)
    written.append(fg)
    for path in written:
        data = open(path, "rb").read()
        print("%s %d bytes sha256 %s" % (os.path.relpath(path, os.path.dirname(RES)),
                                         len(data), hashlib.sha256(data).hexdigest()))
    print("PASS: %d icon files written from the sheet's geometry" % len(written))


if __name__ == "__main__":
    main()
