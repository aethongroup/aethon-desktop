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
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    if not got:
        print(f'COULD-NOT-RUN: {png} did not convert to a bitmap this check can read')
        return 3
    w, h, mean = got
    print(f'{png}: geometry {w}x{h}, mean pixel {mean:.1f}')
    # A dark app on a dark wallpaper still averages well above 8; a screen that never drew does not.
    return 0 if mean > 8 else 1


if __name__ == '__main__':
    sys.exit(main())
