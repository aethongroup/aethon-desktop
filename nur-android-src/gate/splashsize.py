#!/usr/bin/env python3
"""The mark is 107 dp of ink (83 for Mahdy). Check every density of it, from the PNG headers.

Usage: SPLASH_DP=107 splashsize.py <res-dir> [<res-dir> ...]   (default 83 dp)

Ink is measured on the mark's longer side. A portrait mark - EON's is 96 wide by
107 tall - is 107 dp of ink, and measuring its width read it as 96 and failed a
correct build (run 47807716718). Measuring the short side of a mark is a unit
error, the same class as counting characters and calling them strings.

The pass is proved by a control: a mark deliberately 20 percent short is fed to
the same check, and the run fails if that control passes. A check that cannot
fail is not a check.
"""
import os
import struct
import sys
import tempfile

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


def write_png_header(path, w, h):
    """A PNG header with the given dimensions - enough for a size check."""
    head = b'\x89PNG\r\n\x1a\n' + struct.pack('>I', 13) + b'IHDR' + struct.pack('>II', w, h) + b'\x08\x06\x00\x00\x00'
    open(path, 'wb').write(head.ljust(33, b'\x00'))


def check(dirs):
    bad = 0
    for res in dirs:
        print('== %s' % res)
        for d, scale in SCALE.items():
            mark = os.path.join(res, 'drawable-%s' % d, 'splash_mark.png')
            icon = os.path.join(res, 'drawable-%s' % d, 'splash_icon.png')
            if os.path.exists(mark):
                w, h = png_size(mark)
                ink = max(w, h) / scale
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
    return bad


def control():
    """A mark 20 percent short must fail. Returns True when it does."""
    tmp = tempfile.mkdtemp()
    d = os.path.join(tmp, 'drawable-mdpi')
    os.makedirs(d)
    # Short on both sides: with the longer side measured, a mark that keeps its
    # height and loses only width is legitimately accepted.
    short = int(round(DP * 0.8))
    write_png_header(os.path.join(d, 'splash_mark.png'), short, short)
    real = sys.stdout
    sys.stdout = open(os.devnull, 'w')
    try:
        bad = check([tmp])
    finally:
        sys.stdout.close()
        sys.stdout = real
    return bad > 0


def main(dirs):
    bad = check(dirs)
    if bad:
        print('FAIL: %d size(s) are not %.0f dp of ink in a 288 dp canvas' % (bad, DP))
        return 1
    if not control():
        print('FAIL: the control passed - a mark 20 percent short was accepted, so this check cannot fail')
        return 1
    print('PASS: %.0f dp of ink (longer side) in the launch drawable and in the 288 dp splash canvas;'
          ' a mark 20 percent short is rejected' % DP)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
