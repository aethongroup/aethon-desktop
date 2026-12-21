#!/usr/bin/env python3
"""Read a screenshot and say whether it has pixels in it.

    python3 tools/mac/shot-mean.py /tmp/proof/shot-newest.png

Exit 0 the frame drew something, 1 it is black, 3 it could not be read. The three outcomes are kept
apart on purpose: a black frame is a failure of the app to draw, and a frame this script cannot read is
a failure of the instrument, which must never be reported as either a pass or a picture of a dark app.

The mean is computed from a BMP because sips ships with macOS and a bitmap needs no package to read.
"""
import os
import struct
import subprocess
import sys
import tempfile


def mean_of_bmp(path):
    d = open(path, 'rb').read()
    if d[:2] != b'BM':
        return None
    off = struct.unpack_from('<I', d, 10)[0]
    w = struct.unpack_from('<i', d, 18)[0]
    h = struct.unpack_from('<i', d, 22)[0]
    bpp = struct.unpack_from('<H', d, 28)[0]
    if bpp not in (24, 32):
        return None
    px = d[off:]
    step = bpp // 8
    stride = ((w * bpp + 31) // 32) * 4
    total = 0
    n = 0
    for y in range(abs(h)):
        row = px[y * stride:(y + 1) * stride]
        for x in range(0, w * step, step):
            total += row[x] + row[x + 1] + row[x + 2]
            n += 1
    return w, abs(h), total / max(n, 1)


def ink_of_bmp(path):
    d = open(path, 'rb').read()
    off = struct.unpack_from('<I', d, 10)[0]
    w = struct.unpack_from('<i', d, 18)[0]
    h = abs(struct.unpack_from('<i', d, 22)[0])
    bpp = struct.unpack_from('<H', d, 28)[0]
    px = d[off:]
    step = bpp // 8
    stride = ((w * bpp + 31) // 32) * 4
    x0, x1 = int(w * 0.25), int(w * 0.75)
    y0, y1 = int(h * 0.20), int(h * 0.75)
    vals = []
    for y in range(y0, y1, 2):
        row = px[y * stride:(y + 1) * stride]
        for x in range(x0, x1, 2):
            i = x * step
            vals.append((row[i] + row[i + 1] + row[i + 2]) // 3)
    if not vals:
        return 0.0, 0
    m = sum(vals) / len(vals)
    var = sum((v - m) ** 2 for v in vals) / len(vals)
    return var ** 0.5, len(set(vals))


def main():
    if len(sys.argv) < 2:
        print('COULD-NOT-RUN: no screenshot was given')
        return 3
    png = sys.argv[1]
    if not os.path.exists(png) or os.path.getsize(png) == 0:
        print(f'COULD-NOT-RUN: {png} is missing or empty')
        return 3
    tmp = tempfile.mktemp(suffix='.bmp')
    try:
        subprocess.run(['sips', '-s', 'format', 'bmp', png, '--out', tmp],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        got = mean_of_bmp(tmp)
    except subprocess.CalledProcessError:
        got = None
    if not got:
        if os.path.exists(tmp):
            os.unlink(tmp)
        print(f'COULD-NOT-RUN: {png} did not convert to a bitmap this check can read')
        return 3
    w, h, mean = got
    ink = ink_of_bmp(tmp)
    print(f'{png}: geometry {w}x{h}, mean pixel {mean:.1f}, central std {ink[0]:.2f} over {ink[1]} distinct values')
    # A dark app on a dark wallpaper still averages well above 8; a screen that never drew does not.
    if mean <= 8:
        os.unlink(tmp)
        print('FAIL: the frame is black, so it proves nothing about the app drawing')
        return 1
    # AN EMPTY WINDOW IS NOT A DARK APP. Measured on this workflow's own first run: the two frames where the
    # window held nothing had a central standard deviation of 0.00 and one distinct value, while the frame with
    # the app in it had 32.23 and 253. A mean over the whole screen cannot see that difference, because the
    # wallpaper and the dock lift it either way.
    if ink[0] < 4 or ink[1] < 8:
        os.unlink(tmp)
        print('FAIL: the window is empty - the middle of the screen is flat (std %.2f, %d distinct values), so '
              'the app opened and drew nothing' % (ink[0], ink[1]))
        return 1
    os.unlink(tmp)
    return 0


if __name__ == '__main__':
    sys.exit(main())
