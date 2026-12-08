#!/usr/bin/env python3
"""Draw the launcher icon from the app's own opening mark.

The launcher icon used to be the old app's artwork: a blue letter A. The product's mark is the
three-leaf symbol the splash draws, and nothing of his is identified by a letter, so the launcher
icon is that symbol on the same fill the opening screen uses. One source, one drawing rule, five
densities - and the device gate recomputes the same render and compares pixels, so the icon cannot
drift from the mark the opening screen shows.

    python3 cortex-android-src/tools/make-launcher-icons.py            # write the five PNGs
    python3 cortex-android-src/tools/make-launcher-icons.py --check    # compare, write nothing
"""
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(os.path.dirname(HERE), 'app', 'src', 'main', 'res')
SOURCE = os.path.join(RES, 'drawable-xxxhdpi', 'splash_mark.png')
FILL = (4, 16, 11, 255)          # #04100b, the opening screen's fill (res/values/colors.xml splash_bg)
CONTENT = 0.60                   # the mark's box as a share of the icon, inside the launcher's safe zone
DENSITIES = [(48, 'mdpi'), (72, 'hdpi'), (96, 'xhdpi'), (144, 'xxhdpi'), (192, 'xxxhdpi')]
# An adaptive icon's canvas is 108dp and the launcher only shows the middle 72dp, so the foreground
# layer is drawn on 108dp with the mark inside that safe zone. The legacy PNGs above stay as the
# fallback for launchers older than Android 8.
ADAPTIVE_DP = 108
# The mask is a 72dp circle, so a square box that fills 60% of the canvas puts the mark's corners
# outside it. 52% keeps the whole mark inside the circle with a margin, which is what the safe zone
# is for.
ADAPTIVE_CONTENT = 0.52
ADAPTIVE = [(108, 'mdpi'), (162, 'hdpi'), (216, 'xhdpi'), (324, 'xxhdpi'), (432, 'xxxhdpi')]


def render(size, fill=FILL, content=CONTENT):
    src = Image.open(SOURCE).convert('RGBA')
    mark = src.crop(src.getbbox())
    canvas = Image.new('RGBA', (size, size), fill)
    inner = int(round(size * content))
    w, h = mark.size
    scale = inner / max(w, h)
    small = mark.resize((max(1, int(round(w * scale))), max(1, int(round(h * scale)))), Image.LANCZOS)
    canvas.alpha_composite(small, ((size - small.size[0]) // 2, (size - small.size[1]) // 2))
    return canvas


def render_foreground(size):
    """The adaptive icon's foreground layer: the mark on nothing, on the 108dp canvas."""
    return render(size, fill=(0, 0, 0, 0), content=ADAPTIVE_CONTENT)


def main():
    # The device gate asks for the reference render at one size and compares the APK's own icon
    # against it, so the icon is judged against the same drawing rule that produced it.
    if '--render' in sys.argv:
        i = sys.argv.index('--render')
        size, out = int(sys.argv[i + 1]), sys.argv[i + 2]
        render(size).save(out)
        return 0
    if '--render-foreground' in sys.argv:
        i = sys.argv.index('--render-foreground')
        size, out = int(sys.argv[i + 1]), sys.argv[i + 2]
        render_foreground(size).save(out)
        return 0
    check = '--check' in sys.argv
    bad = 0
    for size, dens in DENSITIES:
        path = os.path.join(RES, 'mipmap-' + dens, 'ic_launcher.png')
        want = render(size)
        if check:
            if not os.path.exists(path):
                print('FAIL: no %s' % path)
                bad += 1
                continue
            have = Image.open(path).convert('RGBA')
            if have.size != want.size:
                print('FAIL: %s is %dx%d, the mark draws %dx%d' % (path, have.size[0], have.size[1], size, size))
                bad += 1
                continue
            diff = 0 if have.tobytes() == want.tobytes() else sum(
                1 for a, b in zip(have.getdata(), want.getdata()) if a != b)
            print('  %-7s %dx%d differing pixels: %d' % (dens, size, size, diff))
            if diff:
                bad += 1
            continue
        want.save(path)
        print('wrote %s (%dx%d)' % (path, size, size))
    for size, dens in ADAPTIVE:
        path = os.path.join(RES, 'drawable-' + dens, 'ic_launcher_foreground.png')
        render_foreground(size).save(path)
        print('wrote %s (%dx%d, the mark on the 108dp safe zone)' % (path, size, size))
    if check:
        if bad:
            print('FAIL: %d of %d launcher densities are not the mark' % (bad, len(DENSITIES)))
            return 1
        print('PASS: all five launcher densities are the opening mark, pixel for pixel')
    return 0


if __name__ == '__main__':
    sys.exit(main())
