#!/usr/bin/env python3
"""Build a product's Android launcher set from the approved mark.

    python3 tools/android/make-launcher-icons.py --mark ident-web/icon-512.png \
        --res android/sentrix/res [--ground '#06070D']

Why this exists: IDENT's mark became the ribbon, the web icons and the console were redrawn, and the
launcher set under android/sentrix/res stayed on the old clover for a whole day - so the published APK
carried a mark the product no longer uses, and it was the tree's fault rather than the build's (measured
2026-12-15: the APK's mipmap foreground was pixel-identical to the tree's). A mark is one file; a launcher
is five densities times four shapes, and by hand that is the step that gets skipped.

What it writes, for every density that already exists in --res:
  mipmap-<d>/ic_launcher_foreground.png  108dp canvas, transparent, the mark inside the 66% safe zone
  mipmap-<d>/ic_launcher_monochrome.png  the same silhouette in white, for Android 13 themed icons
  mipmap-<d>/ic_launcher.png             the legacy square icon on the ground colour
  mipmap-<d>/ic_launcher_round.png       the legacy round icon on the ground colour
  drawable-<d>/splash_mark.png           the mark alone, at the size that file already had

The safe zone is the point of the first one: an adaptive foreground is a 108dp square of which the launcher
shows a shape - a circle on most phones - no larger than 72dp across, so the mark is drawn inside a circle of
that diameter. A ribbon laid across the full canvas is a ribbon with its ends cut off.
"""
import argparse
import os
import sys

from PIL import Image, ImageDraw

DENSITIES = {           # density: (scale of 108dp foreground, legacy icon px, legacy round px)
    "mdpi": (108, 48, 48),
    "hdpi": (162, 72, 72),
    "xhdpi": (216, 96, 96),
    "xxhdpi": (324, 144, 144),
    "xxxhdpi": (432, 192, 192),
}
SPLASH = {"mdpi": 107, "hdpi": 160, "xhdpi": 213, "xxhdpi": 266, "xxxhdpi": 320}


def hex_rgba(s):
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), 255)


def fit(mark, box_w, box_h):
    """Scale the mark to sit inside box_w x box_h, keeping its aspect."""
    w, h = mark.size
    k = min(box_w / w, box_h / h)
    return mark.resize((max(1, int(w * k)), max(1, int(h * k))), Image.LANCZOS)


def centred(canvas_size, piece):
    out = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    out.alpha_composite(piece, ((canvas_size - piece.width) // 2, (canvas_size - piece.height) // 2))
    return out


def safe_zone_piece(mark, canvas, fill=1.0):
    """The mark inside the adaptive icon's safe zone, with a margin so a circular mask never clips it.

    An adaptive foreground is a 108dp square and the launcher draws a shape inside it; the circle Google's
    guidance keeps everything inside is 66dp across, so its radius is a third of the canvas. A rectangle
    w x h fits that circle when (w/2)^2 + (h/2)^2 <= r^2, which for a ribbon whose width is `ratio` times its
    height gives the height below. The first version of this function wrote 36 where it meant 36dp and
    compared it with a canvas in pixels, so a 432px canvas got a 36px radius and the ribbon came out a
    thumbnail in a black field (seen in the sheet at 192px, 2026-12-15).
    """
    ratio = mark.width / float(mark.height)
    r = canvas * (33.0 / 108.0)
    h = (2.0 * r) / ((ratio ** 2 + 1.0) ** 0.5)
    w = h * ratio
    return fit(mark, w * 0.95 * fill, h * 0.95 * fill)


def silhouette(piece):
    out = Image.new("RGBA", piece.size, (255, 255, 255, 0))
    alpha = piece.getchannel("A")
    white = Image.new("RGBA", piece.size, (255, 255, 255, 255))
    out.paste(white, (0, 0), alpha)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mark", required=True)
    ap.add_argument("--res", required=True)
    ap.add_argument("--fill", type=float, default=1.0,
                    help="multiplies the safe-zone fit; 1.0 keeps the mark inside the 66dp circle, above 1.0 fills more of the canvas")
    ap.add_argument("--ground", default="#06070D",
                    help='"none" leaves the legacy icons free of a plate, for a product whose mark carries its own ground')
    args = ap.parse_args()

    src = Image.open(args.mark).convert("RGBA")
    bbox = src.getbbox()
    if not bbox:
        sys.exit("FAIL: the mark %s is empty - every pixel is transparent" % args.mark)
    mark = src.crop(bbox)
    ground = None if args.ground.strip().lower() == "none" else hex_rgba(args.ground)
    print("mark %s: %dx%d content %dx%d" % (args.mark, src.width, src.height, mark.width, mark.height))

    written = 0
    for d, (fg_px, legacy_px, round_px) in DENSITIES.items():
        mip = os.path.join(args.res, "mipmap-" + d)
        if not os.path.isdir(mip):
            print("  %-8s skipped: no mipmap-%s in this tree" % (d, d))
            continue

        fg = centred(fg_px, safe_zone_piece(mark, fg_px, args.fill))
        fg.save(os.path.join(mip, "ic_launcher_foreground.png"))
        silhouette(fg).save(os.path.join(mip, "ic_launcher_monochrome.png"))

        # Legacy icons: the mark on the ground, a rounded square and a circle.
        inner = fit(mark, legacy_px * 0.80, legacy_px * 0.70)
        square = Image.new("RGBA", (legacy_px, legacy_px), (0, 0, 0, 0))
        mask = Image.new("L", (legacy_px, legacy_px), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, legacy_px - 1, legacy_px - 1),
                                               radius=int(legacy_px * 0.22), fill=255)
        if ground is not None:
            plate = Image.new("RGBA", (legacy_px, legacy_px), ground)
            square.paste(plate, (0, 0), mask)
        square.alpha_composite(inner, ((legacy_px - inner.width) // 2, (legacy_px - inner.height) // 2))
        square.save(os.path.join(mip, "ic_launcher.png"))

        circle = Image.new("RGBA", (round_px, round_px), (0, 0, 0, 0))
        cmask = Image.new("L", (round_px, round_px), 0)
        ImageDraw.Draw(cmask).ellipse((0, 0, round_px - 1, round_px - 1), fill=255)
        if ground is not None:
            cplate = Image.new("RGBA", (round_px, round_px), ground)
            circle.paste(cplate, (0, 0), cmask)
        cinner = fit(mark, round_px * 0.72, round_px * 0.62)
        circle.alpha_composite(cinner, ((round_px - cinner.width) // 2, (round_px - cinner.height) // 2))
        circle.save(os.path.join(mip, "ic_launcher_round.png"))

        written += 4
        print("  %-8s foreground %dpx, legacy %dpx, round %dpx" % (d, fg_px, legacy_px, round_px))

        drw = os.path.join(args.res, "drawable-" + d)
        if os.path.isdir(drw) and os.path.exists(os.path.join(drw, "splash_mark.png")):
            old = Image.open(os.path.join(drw, "splash_mark.png"))
            size = max(old.size)
            piece = fit(mark, size * 0.96, size * 0.96)
            splash = Image.new("RGBA", old.size, (0, 0, 0, 0))
            splash.alpha_composite(piece, ((old.width - piece.width) // 2, (old.height - piece.height) // 2))
            splash.save(os.path.join(drw, "splash_mark.png"))
            written += 1
            print("  %-8s splash_mark %s" % (d, old.size))

    print("wrote %d file(s) under %s" % (written, args.res))


if __name__ == "__main__":
    main()
