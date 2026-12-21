#!/usr/bin/env python3
"""Refuse an adaptive foreground whose ink reaches outside the launcher's 66 dp safe circle.

Why this exists (2026-12-21): the adaptive foreground was written at a fixed 62 dp of ink inside the 108 dp canvas,
which put the drawing's bottom corners and its base outside the circle a launcher masks it with. The preview showed a
white bar with both ends cut, and the number that decided it - 62 - was in the script while the drawing was in a PNG,
so nothing compared them. A launcher only guarantees the inner 66 dp of the 108 dp canvas, and the ink has to fit
inside that circle or the mask eats it.

  safe-circle.py --res DIR [--dp 33]            every mipmap-*/ic_launcher_foreground.png and _monochrome.png
  safe-circle.py --self-test                    planted cases, both ways

Measured on the built layer itself: the furthest opaque ink pixel from the centre of the canvas, in dp. Exit 0 every
layer fits, 1 a layer reaches past the circle (and the line names the layer, the distance and the limit), 3 nothing
could be measured - no layer, no ImageMagick, a file that will not read.
"""
import argparse, glob, os, shutil, subprocess, sys

DP = 33.0  # half of the 66 dp safe circle a launcher guarantees
SCALES = {'mdpi': 1.0, 'hdpi': 1.5, 'xhdpi': 2.0, 'xxhdpi': 3.0, 'xxxhdpi': 4.0}


def alpha_bytes(path):
    """The alpha channel as one byte per pixel, via ImageMagick. No Pillow: this runs where IM is installed."""
    magick = shutil.which('magick') or shutil.which('convert')
    if not magick:
        return None, 'ImageMagick is not installed, so the layer could not be read'
    try:
        size = subprocess.check_output([magick, 'identify', '-format', '%w %h', path], stderr=subprocess.DEVNULL).decode().split()
        w, h = int(size[0]), int(size[1])
        raw = subprocess.check_output([magick, path, '-alpha', 'extract', '-depth', '8', 'gray:-'], stderr=subprocess.DEVNULL)
    except subprocess.CalledProcessError as e:
        return None, f'{path} could not be read by ImageMagick ({e})'
    return (w, h, raw), None


def furthest_dp(path):
    got, err = alpha_bytes(path)
    if err:
        return None, err
    w, h, raw = got
    if len(raw) < w * h:
        return None, f'{path} did not decode to {w}x{h} pixels of alpha'
    cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
    best = 0.0
    for y in range(h):
        row = y * w
        for x in range(w):
            if raw[row + x] > 8:
                d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
                if d > best:
                    best = d
    return best, None


def run(res, limit_dp):
    layers = sorted(glob.glob(os.path.join(res, 'mipmap-*', 'ic_launcher_foreground.png')) +
                    glob.glob(os.path.join(res, 'mipmap-*', 'ic_launcher_monochrome.png')))
    if not layers:
        print(f'COULD-NOT-RUN: {res} holds no ic_launcher_foreground or ic_launcher_monochrome layer, so no safe circle was measured')
        return 3
    bad, rows = [], []
    for p in layers:
        density = os.path.basename(os.path.dirname(p)).replace('mipmap-', '')
        s = SCALES.get(density)
        if not s:
            print(f'COULD-NOT-RUN: {p} is in a density this check does not know ({density})')
            return 3
        px, err = furthest_dp(p)
        if err:
            print(f'COULD-NOT-RUN: {err}')
            return 3
        dp = px / s
        rows.append((p, dp))
        if dp > limit_dp + 0.01:
            bad.append((p, dp))
    for p, dp in rows:
        print(f'  {os.path.relpath(p, res)}: furthest ink {dp:.2f} dp from the centre (limit {limit_dp:.0f} dp)')
    if bad:
        print(f'FAIL: {len(bad)} adaptive layer(s) reach past the {limit_dp*2:.0f} dp safe circle a launcher guarantees, '
              f'so the mask eats the drawing:')
        for p, dp in bad:
            print(f'  {os.path.relpath(p, res)} reaches {dp:.2f} dp from the centre, {dp - limit_dp:.2f} dp outside')
        return 1
    worst = max(dp for _, dp in rows)
    print(f'PASS: all {len(rows)} adaptive layer(s) fit inside the {limit_dp*2:.0f} dp safe circle, the furthest ink {worst:.2f} dp from the centre')
    return 0


def self_test():
    tmp = os.path.join('/tmp', 'safecircle-%d' % os.getpid())
    os.makedirs(tmp, exist_ok=True)
    magick = shutil.which('magick') or shutil.which('convert')
    if not magick:
        print('SELF-TEST SKIPPED: ImageMagick is not installed, so no case could be built')
        return 3
    n = fail = 0
    def case(name, cond):
        nonlocal n, fail
        n += 1
        print(('ok   ' if cond else 'FAIL ') + name)
        if not cond:
            fail += 1
    def mk(density, ink_px, canvas_px):
        d = os.path.join(tmp, 'mipmap-' + density)
        os.makedirs(d, exist_ok=True)
        p = os.path.join(d, 'ic_launcher_foreground.png')
        subprocess.check_call([magick, '-size', f'{canvas_px}x{canvas_px}', 'xc:none', '-fill', 'white',
                               '-draw', f'rectangle {canvas_px//2-ink_px//2},{canvas_px//2-ink_px//2} '
                                        f'{canvas_px//2+ink_px//2},{canvas_px//2+ink_px//2}', f'PNG32:{p}'])
        return p
    # 108 dp canvas at xxxhdpi = 432 px. 52 dp of ink = 208 px -> half-diagonal 147 px = 36.8 dp: outside 33.
    mk('xxxhdpi', 208, 432)
    r = run(os.path.join(tmp, 'mipmap-xxxhdpi', '..'), DP)
    case('a square of ink that reaches past the safe circle is refused', r == 1)
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp, exist_ok=True)
    # 40 dp of ink = 160 px -> half-diagonal 113 px = 28.3 dp: inside.
    mk('xxxhdpi', 160, 432)
    r = run(os.path.join(tmp, 'mipmap-xxxhdpi', '..'), DP)
    case('ink that fits inside the circle passes', r == 0)
    shutil.rmtree(tmp, ignore_errors=True)
    r = run(os.path.join(tmp, 'nothing-here'), DP)
    case('a directory with no layer is could-not-run, not a pass', r == 3)
    print(('SELF-TEST PASS: %d cases' % n) if not fail else ('SELF-TEST FAILED: %d of %d' % (fail, n)))
    return 0 if not fail else 1


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--res')
    ap.add_argument('--dp', type=float, default=DP)
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        sys.exit(self_test())
    if not a.res:
        print('FAIL: --res is required (or --self-test)')
        sys.exit(2)
    sys.exit(run(a.res, a.dp))
