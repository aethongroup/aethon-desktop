#!/usr/bin/env python3
"""Build a product's launcher icons from the mark that product actually has.

Why one tool and not one script per product: the same four layers are needed by every Android
product, and a copy per product is how they drift apart. FORGE is the case that taught this: its
launcher went back to the striped hexagon after the owner had already replaced that icon, because
the mark was worked out from a rule about letterforms instead of read from his own pick. A
letterform is allowed in exactly one place in this fleet - FORGE, where he overrode his own
no-letterform rule on 2026-12-11 and chose F #11 from two sheets of twenty - and every other
product's mark comes from its own recorded pick. The layer that is easiest to get wrong is the
monochrome one, which several products either omit or point at the coloured file - and on a
themed-icon launcher (Android 13+) an omitted or coloured monochrome layer draws nothing or
draws the colour anyway, so a person sees an empty or wrong tile.

Every layer here is derived from one source image and nothing is drawn by hand:

  ic_launcher.png             the mark, contained in the square, transparent outside it
  ic_launcher_round.png       the same, for launchers that mask to a circle
  ic_launcher_foreground.png  the adaptive foreground, the mark inside the 66dp safe zone
  ic_launcher_monochrome.png  a one-colour silhouette taken from the mark's own alpha

The two smallest sizes a launcher ever draws come from the mark's small sibling,
brand/icons/<product>/source-mark-small.png, when one exists: at 24 and below a mark drawn for 512
loses its detail, and a product that shows rings at 48 must not show a dot at 16 on a different
surface. No Android density is that small today - the ladder starts at mdpi 48 - so this changes
nothing in the res trees yet; it makes the rule hold for the first surface that is.

The mark is the product's brand source when brand/icons/<product>/source-mark.png exists, and
otherwise the product's own shipped ic_launcher.png - which is the mark it actually uses, just
coloured. That is deliberate: this tool must not invent a mark, only place the one that exists.

usage:
  python3 tools/brand/make-icons.py --list
  python3 tools/brand/make-icons.py --product forge
  python3 tools/brand/make-icons.py --product prism --layers monochrome
  python3 tools/brand/make-icons.py --all --layers monochrome
"""
import argparse
import os
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

DENSITIES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
LAYERS = ("launcher", "round", "foreground", "monochrome")

# product -> its res tree, and the mark to derive from. "brand" means brand/icons/<p>/source-mark.png;
# "self" means the product's own ic_launcher.png in the largest density, which is the mark it ships.
PRODUCTS = {
    "forge":    {"res": "forge-android-src/res",                     "mark": "brand"},
    "ident":    {"res": "android/sentrix/res",                       "mark": "brand", "brand": "sentrix"},
    # Al-Hayat and Al-Hayat Room both carry the centre's own seal, so both derive from the
    # same brand mark rather than from whatever foreground happened to be in the tree.
    "alhayat":  {"res": "alhayat-android-src/app/src/main/res",      "mark": "brand", "brand": "alhayat"},
    "alhayat-room": {"res": "alhayat-room-android-src/app/src/main/res", "mark": "brand", "brand": "alhayat"},
    "almahdy":  {"res": "almahdy-android-src/app/src/main/res",      "mark": "self"},
    "cortex":   {"res": "cortex-android-src/app/src/main/res",       "mark": "brand"},
    "eon":      {"res": "eon-android-src/android/app/src/main/res",  "mark": "brand"},
    "lucid":    {"res": "lucid-android-src/android/app/src/main/res", "mark": "brand"},
    # Nur's launcher foreground is a flat grey disc that contains the mark; the mark itself - the mihrab
    # arch - is the splash bitmap. Taking the foreground layer gave a disc, which on a themed-icon launcher
    # is a filled circle where every other product shows its shape.
    "nur":      {"res": "nur-android-src/app/src/main/res",          "mark": "file",
                 "file": "nur-android-src/app/src/main/res/drawable-xxhdpi/splash_mark.png"},
    "orion":    {"res": "orion-android-src/app/src/main/res",        "mark": "self"},
    "prism":    {"res": "prism-android-src/app/src/main/res",        "mark": "brand"},
    "stash":    {"res": "stash-android-src/app/res",                 "mark": "vector",
                 "vector": "stash-android-src/app/res/drawable/ic_launcher_fg.xml"},
}


ANDROID = "{http://schemas.android.com/apk/res/android}"


def render_vector_drawable(path, px):
    """Rasterise the subset of Android vector drawables these product marks use.

    A mark drawn as a vector has no PNG to derive a silhouette from, and inventing one would mean drawing
    the mark again. This converts <vector>/<group>/<path> into an SVG and lets ImageMagick rasterise it.
    It refuses anything it does not understand rather than drawing a partial mark: a silhouette that is
    missing a path looks plausible and is wrong, which is the worst of both.
    """
    root = ET.parse(path).getroot()
    if root.tag != "vector":
        raise ValueError(f"{path}: root element is <{root.tag}>, not <vector>")
    vw = root.get(ANDROID + "viewportWidth")
    vh = root.get(ANDROID + "viewportHeight")
    if not vw or not vh:
        raise ValueError(f"{path}: no viewport size, so the paths have no coordinate space")
    parts, scales = [], []

    def walk(el):
        for child in el:
            tag = child.tag
            if tag == "group":
                for attr in child.attrib:
                    if attr not in (ANDROID + "scaleX", ANDROID + "scaleY", ANDROID + "translateX",
                                    ANDROID + "translateY", ANDROID + "rotation", ANDROID + "pivotX",
                                    ANDROID + "pivotY"):
                        raise ValueError(f"{path}: unsupported group attribute {attr}")
                sx = child.get(ANDROID + "scaleX", "1")
                sy = child.get(ANDROID + "scaleY", "1")
                if child.get(ANDROID + "rotation") or child.get(ANDROID + "pivotX"):
                    raise ValueError(f"{path}: group rotation is not handled")
                tx = child.get(ANDROID + "translateX", "0")
                ty = child.get(ANDROID + "translateY", "0")
                scales.append((sx, sy, tx, ty))
                walk(child)
                scales.pop()
            elif tag == "path":
                d = child.get(ANDROID + "pathData")
                if not d:
                    raise ValueError(f"{path}: a <path> with no pathData")
                fill = child.get(ANDROID + "fillColor", "#00000000")
                stroke = child.get(ANDROID + "strokeColor", "#00000000")
                sw = child.get(ANDROID + "strokeWidth", "0")
                if child.get(ANDROID + "trimPathStart") or child.get(ANDROID + "trimPathEnd"):
                    raise ValueError(f"{path}: trimmed paths are not handled")
                g = ""
                if scales:
                    sx, sy, tx, ty = scales[-1]
                    g = f' transform="translate({tx},{ty}) scale({sx},{sy})"'
                parts.append(f'<path{g} d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" '
                             f'stroke-linecap="round"/>')
            else:
                raise ValueError(f"{path}: unsupported element <{tag}>")

    walk(root)
    if not parts:
        raise ValueError(f"{path}: no paths found, so there is nothing to draw")
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{px}" height="{px}" '
           f'viewBox="0 0 {vw} {vh}">' + "".join(parts) + "</svg>")
    with tempfile.TemporaryDirectory() as td:
        sp = os.path.join(td, "mark.svg")
        op = os.path.join(td, "mark.png")
        open(sp, "w").write(svg)
        conv = "/opt/instinct/media/bin/convert" if os.path.exists("/opt/instinct/media/bin/convert") else "convert"
        r = subprocess.run([conv, "-background", "none", sp, op], capture_output=True, text=True)
        if not os.path.exists(op):
            raise ValueError(f"{path}: the vector could not be rasterised: {r.stderr.strip()[:200]}")
        return Image.open(op).convert("RGBA")


def mark_path(product):
    spec = PRODUCTS[product]
    if spec["mark"] == "vector":
        return spec["vector"]
    if spec["mark"] == "file":
        return spec["file"]
    if spec["mark"] == "brand":
        name = spec.get("brand", product)
        p = os.path.join(ROOT, "brand", "icons", name, "source-mark.png")
        if os.path.exists(p):
            return p
    # Fall back to the product's own largest shipped layer. The foreground comes first: it is the mark
    # itself on a transparent canvas, while the launcher PNG has the icon's own background baked in, and a
    # silhouette taken from that is a filled circle or a rounded square rather than the mark. Nur and Lucid
    # both rendered as plain discs before this order was fixed.
    for name in ("ic_launcher_foreground.png", "ic_launcher.png"):
        for density in ("mipmap-xxxhdpi", "mipmap-xxxhdpi-v4", "drawable-xxxhdpi"):
            p = os.path.join(ROOT, spec["res"], density, name)
            if os.path.exists(p):
                return p
    return None


def trimmed(img):
    box = img.getbbox()
    return img.crop(box) if box else img


SMALL_MAX = 24  # at or below this px size the small sibling is the drawing that reads


def small_mark_path(product):
    """brand/icons/<product>/source-mark-small.png when it exists, else None.

    A small sibling is only ever preferred over the mark for sizes at or below SMALL_MAX. It is never
    used for the large layers: the small drawing is simplified, and a simplified mark at 192 would be a
    different mark.
    """
    p = os.path.join(ROOT, "brand", "icons", PRODUCTS[product].get("brand", product),
                     "source-mark-small.png")
    return p if os.path.exists(p) else None


def size_override_path(product, px):
    """brand/icons/<product>/source-mark-<px>.png, for a size that needs its own drawing."""
    p = os.path.join(ROOT, "brand", "icons", PRODUCTS[product].get("brand", product),
                     f"source-mark-{px}.png")
    return p if os.path.exists(p) else None


def mark_for_px(mark, small, px, override=None):
    """The drawing to use at this pixel size: an exact-size override, then the small master, then the mark."""
    if override is not None:
        return override
    return small if (small is not None and px <= SMALL_MAX) else mark


def fitted(mark, canvas_px, fill):
    side = int(round(canvas_px * fill))
    m = trimmed(mark)
    scale = min(side / m.width, side / m.height)
    m = m.resize((max(1, int(round(m.width * scale))), max(1, int(round(m.height * scale)))), Image.LANCZOS)
    out = Image.new("RGBA", (canvas_px, canvas_px), (0, 0, 0, 0))
    out.paste(m, ((canvas_px - m.width) // 2, (canvas_px - m.height) // 2), m)
    return out


def silhouette(mark, canvas_px, fill, colour=(255, 255, 255, 255)):
    base = fitted(mark, canvas_px, fill)
    alpha = base.split()[3]
    solid = Image.new("RGBA", (canvas_px, canvas_px), colour)
    out = Image.new("RGBA", (canvas_px, canvas_px), (0, 0, 0, 0))
    out.paste(solid, (0, 0), alpha)
    return out


def build(product, layers):
    spec = PRODUCTS[product]
    src = mark_path(product)
    if not src:
        return None, "no mark and no shipped ic_launcher.png to derive from"
    if spec["mark"] == "vector":
        try:
            mark = render_vector_drawable(os.path.join(ROOT, spec["vector"]), 512)
        except Exception as e:
            return None, str(e)
        src = spec["vector"]
    else:
        mark = Image.open(src).convert("RGBA")
    small = None
    sp = small_mark_path(product)
    if sp:
        small = Image.open(sp).convert("RGBA")
    written = []
    for density, px in DENSITIES.items():
        d = os.path.join(ROOT, spec["res"], "mipmap-" + density)
        os.makedirs(d, exist_ok=True)
        canvas = int(round(px * 108 / 48))
        targets = {
            "launcher": ("ic_launcher.png", px, 0.86, fitted),
            "round": ("ic_launcher_round.png", px, 0.86, fitted),
            "foreground": ("ic_launcher_foreground.png", canvas, 0.52, fitted),
            "monochrome": ("ic_launcher_monochrome.png", canvas, 0.52, silhouette),
        }
        for layer in layers:
            name, size, fill, fn = targets[layer]
            p = os.path.join(d, name)
            ov_path = size_override_path(product, size)
            ov = Image.open(ov_path).convert("RGBA") if ov_path else None
            fn(mark_for_px(mark, small, size, ov), size, fill).save(p)
            written.append(p)
    if "monochrome" in layers:
        # The legacy root copy some manifests point at.
        p = os.path.join(ROOT, spec["res"], "ic_launcher_monochrome.png")
        if os.path.exists(p):
            silhouette(mark_for_px(mark, small, 432), 432, 0.52).save(p)
            written.append(p)
    return (src, written), None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--product")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--layers", default=",".join(LAYERS))
    ap.add_argument("--list", action="store_true")
    a = ap.parse_args()
    if a.list:
        for p in sorted(PRODUCTS):
            print(f"{p:9s} res={PRODUCTS[p]['res']:44s} mark={mark_path(p) or 'NONE'}")
        return 0
    layers = [x.strip() for x in a.layers.split(",") if x.strip()]
    bad = [x for x in layers if x not in LAYERS]
    if bad:
        print(f"unknown layer(s): {', '.join(bad)}; known: {', '.join(LAYERS)}", file=sys.stderr)
        return 2
    products = sorted(PRODUCTS) if a.all else [a.product]
    if not a.all and not a.product:
        print("give --product NAME or --all (--list shows the table)", file=sys.stderr)
        return 2
    failed = 0
    for p in products:
        if p not in PRODUCTS:
            print(f"{p}: not in the table", file=sys.stderr)
            failed += 1
            continue
        res, err = build(p, layers)
        if err:
            print(f"{p}: {err}", file=sys.stderr)
            failed += 1
            continue
        src, written = res
        print(f"{p}: {len(written)} file(s) from {os.path.relpath(src, ROOT)}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
