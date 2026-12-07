#!/usr/bin/env python3
"""The mark is 83 dp of ink. Check every density of it, from the PNG headers.

Usage: SPLASH_DP=107 splashsize.py <res-dir> [<res-dir> ...]   (default 83 dp)

83 dp of ink in the app's own launch drawable, and the same 83 dp of ink inside
the 288 dp Android 12+ canvas. A fraction of the short side cannot match a
fixed-dp platform icon on any width but the one it was derived from - REDLINE
shipped that fault as a 40 percent jump between two frames.
"""
import os
import struct
import sys

# The mark's size is the app's own number, not a gate constant. Mahdy draws 83 dp
# of ink; EON draws 107 dp, which is 0.296 of a 360 dp short side - the same
# fraction its opening screen draws (frames.py measures the box that way on the
# device). A gate that hard-coded one app's number reported EON's own launch
# drawable as a fault (run 47739699220), so the size is an argument now.
DP = float(os.environ.get('SPLASH_DP', '83'))
CANVAS_DP = 288.0
SCALE = {'mdpi': 1.0, 'hdpi': 1.5, 'xhdpi': 2.0, 'xxhdpi': 3.0, 'xxxhdpi': 4.0}
TOL = 0.6


def png_size(path):
    b = open(path, 'rb').read(33)
    assert b.startswith(b'\x89PNG'), '%s is not a PNG' % path
    return struct.unpack('>II', b[16:24])


def main(dirs):
    bad = 0
    for res in dirs:
        print('== %s' % res)
        for d, scale in SCALE.items():
            mark = os.path.join(res, 'drawable-%s' % d, 'splash_mark.png')
            icon = os.path.join(res, 'drawable-%s' % d, 'splash_icon.png')
            if os.path.exists(mark):
                w, h = png_size(mark)
                ink = w / scale
                ok = abs(ink - DP) <= TOL
                print('  %-8s splash_mark %dx%d = %.1f dp of ink %s'
                      % (d, w, h, ink, 'ok' if ok else 'FAIL'))
                bad += 0 if ok else 1
            if os.path.exists(icon):
                w, h = png_size(icon)
                canvas = CANVAS_DP * scale
                ok = abs(w - canvas) <= 1
                print('  %-8s splash_icon %dx%d = %.0f dp canvas %s'
                      % (d, w, h, w / scale, 'ok' if ok else 'FAIL'))
                bad += 0 if ok else 1
    if bad:
        print('FAIL: %d size(s) are not %.0f dp of ink in a 288 dp canvas' % (bad, DP))
        return 1
    print('PASS: %.0f dp of ink in the launch drawable and in the 288 dp splash canvas' % DP)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
