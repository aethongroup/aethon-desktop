# ORION Android launcher icons: the rule that produced these bytes

Companion to the origin spec, for `tools/make-android-icons.py`. Written by the ORION task agent. The script and its source art are untracked in `aethon-desktop`, so this description carries both. The icon files themselves are on main (`1ca7f926`) and were verified there; nothing here changes a single pixel of them.

## What the icons are

The mark is a dark glass rounded square with a lit rim and four coloured circles inside, on transparency. The tile is the artwork, not a plate behind a glyph. There is no glyph-only form of this design: take the tile away and what is left is four circles floating with no rim, no glass and no shadow.

`ic_launcher_background` is `#00000000` by design. No additional plate is added behind the mark, so both the legacy mipmap and the adaptive foreground carry the mark alone. That is why the legacy launcher icon and the adaptive icon look identical, and why the mark keeps its own silhouette on every launcher instead of being cut to each device's mask.

## The numbers

- Legacy `ic_launcher.png`, five densities 48 / 72 / 96 / 144 / 192 px: the mark is drawn at 80% of the canvas. Measured at xxxhdpi, its bounding box is 78% of the canvas height, centred, transparent around it.
- Adaptive `ic_launcher_foreground.png`, five densities 108 / 162 / 216 / 324 / 432 px: the mark is drawn at 66/108 = 61.1%. Measured at xxxhdpi, its bounding box is 59.7% of the canvas height, with 95 px (22%) clear on the left and right and 87 px (20%) clear top and bottom of a 432 px canvas.
- 66/108 is Android's guaranteed-visible safe zone, which exists so a launcher's mask cannot clip the content. 72/108 is the edge of the guaranteed-visible area. Past 72/108 a circular mask starts eating the tile's corners, so do not raise `SAFE` beyond it without looking at the result on a device.
- Checked under masks: the real xxxhdpi foreground rendered under a circle mask and under a squircle mask is identical to the unmasked canvas, nothing clipped.

## Which art is the source, and the trap that was in the repo

The mark is settled: the four overlapping circles on the dark glass tile, chosen on 6 December 2026. The twisted-ribbon mark was tried and dropped, and `orion-mark/README.md` already records that twisted ribbon loops are crowded (Meta, Copilot, VS Code).

The trap: the repo's tracked art at `orion-mark/orion-mark-1024.png` (md5 `d737b3411c2950d9fc11547bcec89eaa`) is that dropped ribbon. Rendering the launcher from it gives a mean absolute RGB difference of 82 out of 255 against the shipped icons, which is a different icon set, not a rounding difference. Anyone who reaches for the only 1024 px art in the repository gets the wrong icon and no warning.

The art that produced the shipped icons is the tile, md5 `7f5687bb1c76187256605c18b02609ad`, 1024x1024, 624627 bytes, which until now existed only as the deployed web file `https://orion-2t5.pages.dev/orion-mark.png`. A generator whose source is a URL on a live host is a dependency on a deploy, not a source.

So the change is three files:

1. **New:** `orion-android-src/tools/orion-mark-1024.png`, the tile art above, md5 `7f5687bb1c76187256605c18b02609ad`. Committed beside the generator.
2. **New:** `orion-android-src/tools/make-android-icons.py`, the script below, whose docstring carries the md5 and the warning about the ribbon.
3. **Edit:** a status line in `orion-mark/README.md` marking that directory as the dropped mark. Do not delete the directory: it is history, and deleted history gets rediscovered.

Suggested text for `orion-mark/README.md`, at the top under the title:

```markdown
> **Dropped 6 December 2026. This is not ORION's mark.** The mark is the four
> overlapping circles on the dark glass tile. This directory is kept as history:
> it is the twisted-ribbon mark that was tried and dropped, partly because ribbon
> loops are crowded (Meta, Copilot, VS Code). Nothing renders from these files.
> The Android launcher icons are generated from
> `orion-android-src/tools/orion-mark-1024.png`, not from the PNG here.
```

## Proof that the source is the source

Run the committed script against the committed art with no arguments, from `orion-android-src`:

```
python3 tools/make-android-icons.py
make-android-icons: 10 files, mark 840x902, legacy 80%, adaptive safe zone 61.1%
```

All ten output files are pixel-identical to the ten that are on main:

```
mdpi   ic_launcher.png             IDENTICAL  (48, 48)
mdpi   ic_launcher_foreground.png  IDENTICAL  (108, 108)
hdpi   ic_launcher.png             IDENTICAL  (72, 72)
hdpi   ic_launcher_foreground.png  IDENTICAL  (162, 162)
xhdpi  ic_launcher.png             IDENTICAL  (96, 96)
xhdpi  ic_launcher_foreground.png  IDENTICAL  (216, 216)
xxhdpi ic_launcher.png             IDENTICAL  (144, 144)
xxhdpi ic_launcher_foreground.png  IDENTICAL  (324, 324)
xxxhdpi ic_launcher.png            IDENTICAL  (192, 192)
xxxhdpi ic_launcher_foreground.png IDENTICAL  (432, 432)
files differing: 0
```

That comparison is the reason to commit the art rather than a URL: with the art in the repo, "does the generator still produce what we ship" is a question anyone can answer in one command.

## The generator

To be committed at `orion-android-src/tools/make-android-icons.py`:

```python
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
```

What it does, in words:

- Crops the source to the mark's own bounding box, using alpha above 40 as the mark. That threshold drops the faintest glow so the bbox is the tile, not its halo. On this art that is 840x902 of 1024.
- Fits the cropped mark so its longest side is the target fraction of the canvas, preserves aspect, centres it, and pastes it on a fully transparent canvas. No background is drawn anywhere.
- Writes ten files: five `ic_launcher.png` and five `ic_launcher_foreground.png`.
- Takes an optional path argument, and falls back to `ORION_MARK` then to the art beside it, so a bare run regenerates what we ship.

What it does not touch, because those are tracked and already correct:

- `res/mipmap-anydpi-v26/ic_launcher.xml` and `ic_launcher_round.xml`: both are `<adaptive-icon>` with `<background android:drawable="@color/ic_launcher_background" />` and `<foreground android:drawable="@mipmap/ic_launcher_foreground" />`.
- `res/values/ic_launcher_background.xml`: `<color name="ic_launcher_background">#00000000</color>`.
- `AndroidManifest.xml`: `android:icon="@mipmap/ic_launcher"`, `android:roundIcon="@mipmap/ic_launcher_round"`.

## Why not the standard Android split

The standard split is a glyph on the foreground layer and a flat colour on the background layer, so the launcher can parallax and zoom the glyph against its tile. It is not available here for two reasons:

1. There is no glyph-only artwork. Producing one means drawing a second mark, and the dropped ribbon is not it.
2. The launcher draws its own mask over the background layer, so the mark's rounded corners and lit rim would be cut to whatever shape that device uses, a circle on one launcher and a squircle on another. The current file keeps one silhouette everywhere, which is also what the web icon shows.

## How to re-check any of this

Measure the ratios and render the masks:

```
cd app/src/main/res && python3 - <<'PY'
from PIL import Image, ImageDraw
fg = Image.open('mipmap-xxxhdpi/ic_launcher_foreground.png').convert('RGBA')
S = fg.width
bb = fg.split()[3].point(lambda v: 255 if v > 8 else 0).getbbox()
print('mark height frac of 108dp canvas: %.3f' % ((bb[3] - bb[1]) / S))
for shape in ('circle', 'squircle'):
    m = Image.new('L', (S, S), 0); d = ImageDraw.Draw(m)
    if shape == 'circle': d.ellipse((0, 0, S - 1, S - 1), fill=255)
    else: d.rounded_rectangle((0, 0, S - 1, S - 1), radius=int(S * 0.42), fill=255)
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0)); out.paste(fg, (0, 0), m)
    out.save('/tmp/mask-%s.png' % shape)
PY
```

A clipped result shows as mark pixels touching the mask edge, or as a corner of the tile cut flat.
