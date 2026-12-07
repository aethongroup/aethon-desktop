#!/usr/bin/env python3
"""Build a product's launcher icon resources from its brand files.

The rules are ORION's, from orion-android-src/gate/make-icons.sh: the adaptive
foreground is the mark inside 62 percent of a 108 dp canvas, centred; the legacy
launcher icons are full bleed and only ever downscaled from the largest brand
export, because an upscaled launcher icon reads as blur in an app list.

Usage: make-icons.py <brand-dir> <res-dir> [--background #rrggbb|none]
"""
import os
import sys

from PIL import Image

BRAND = sys.argv[1]
RES = sys.argv[2]

# The largest export the brand pack has, used for everything that is downscaled.
SOURCE = None
for cand in ('icon-512.png', 'icon-maskable-512.png', 'source-mark.png', 'icon-192.png'):
    p = os.path.join(BRAND, cand)
    if os.path.exists(p):
        SOURCE = p
        break
if SOURCE is None:
    raise SystemExit('no brand export in %s' % BRAND)
print('source:', SOURCE, Image.open(SOURCE).size)

DENSITIES = [('mdpi', 1.0), ('hdpi', 1.5), ('xhdpi', 2.0), ('xxhdpi', 3.0), ('xxxhdpi', 4.0)]

mark = Image.open(SOURCE).convert('RGBA')
# Trim the transparent border so 62 percent is the mark's ink, not its padding.
bbox = mark.getbbox()
if bbox:
    mark = mark.crop(bbox)
print('ink after trim:', mark.size)

for name, scale in DENSITIES:
    legacy_px = int(round(48 * scale))
    canvas_px = int(round(108 * scale))
    inner_px = int(round(canvas_px * 0.62))

    legacy_dir = os.path.join(RES, 'mipmap-%s' % name)
    os.makedirs(legacy_dir, exist_ok=True)

    # Legacy: full bleed, downscale only.
    if legacy_px <= mark.size[0]:
        small = mark.resize((legacy_px, legacy_px), Image.LANCZOS)
    else:
        small = mark.copy()
    canvas = Image.new('RGBA', (legacy_px, legacy_px), (0, 0, 0, 0))
    canvas.alpha_composite(small, ((legacy_px - small.size[0]) // 2, (legacy_px - small.size[1]) // 2))
    canvas.save(os.path.join(legacy_dir, 'ic_launcher.png'))
    canvas.save(os.path.join(legacy_dir, 'ic_launcher_round.png'))

    # Adaptive foreground: the mark inside the safe circle of a 108 dp canvas.
    inner = mark.resize((inner_px, inner_px), Image.LANCZOS)
    fg = Image.new('RGBA', (canvas_px, canvas_px), (0, 0, 0, 0))
    fg.alpha_composite(inner, ((canvas_px - inner_px) // 2, (canvas_px - inner_px) // 2))
    fg.save(os.path.join(legacy_dir, 'ic_launcher_foreground.png'))
    print('%-8s legacy %dpx  foreground %dpx (mark %dpx)' % (name, legacy_px, canvas_px, inner_px))
