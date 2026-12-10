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
# The SDK<31 cover is drawn 1:1 in pixels, the 288 dp canvas is not: the system scales that canvas
# down when it draws the platform splash, so the same on-screen ink is a smaller number of dp in the
# cover than in the canvas. Measured on the API 33 gate: a 249 px canvas ink came out 217 px on the
# screen (0.871), which is 72.3 dp of the 83 dp the canvas declares. One number for both is the
# defect: a cover cut at the canvas size pops 32 px wider than the splash it replaces.
# The ratio is the rule; 72.3 is only what it gives for 83 dp of ink. It used to be the default
# outright, so any product that forgot to pass a cover was judged against Mahdy's number - EON's
# 107 dp of ink read as a 35 dp fault in run 48512126525 and failed a build whose art was right. A
# caller may still name its own cover (Mahdy and EON both do); a caller that does not now gets the
# rule rather than one app's measurement.
COVER_RATIO = 0.871
# defaulted-input-ok: the fallback is the rule itself (the canvas ink at the platform's own 0.871),
# not one app's number: a caller that names no cover gets the ratio, and a caller that names one
# (Mahdy 72.3, EON 93.2) overrides it. There is no silent constant here any more.
COVER_DP = float(os.environ.get('SPLASH_COVER_DP') or round(DP * COVER_RATIO, 1))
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
                ok = abs(ink - COVER_DP) <= TOL
                print('  %-8s splash_mark %dx%d = %.1f dp of cover ink %s'
                      % (d, w, h, ink, 'ok' if ok else 'FAIL'))
                bad += 0 if ok else 1
            if os.path.exists(icon):
                w, h = png_size(icon)
                canvas = CANVAS_DP * scale
                ok = abs(w - canvas) <= 1
                print('  %-8s splash_icon %dx%d = %.0f dp canvas %s'
                      % (d, w, h, w / scale, 'ok' if ok else 'FAIL'))
                bad += 0 if ok else 1
                inkw, inkh = png_size(icon)
                bad += 0 if check_icon_ink(icon, scale) else 1
    return bad


def ink_box(path):
    """The ink's box inside a PNG, measured on the file: every pixel that is not fully transparent.
    Read from the file rather than assumed from the header, because the whole point of this check is
    that the ink inside a canvas is a different size from the canvas."""
    import subprocess
    out = subprocess.run(['identify', '-format', '%@', path], capture_output=True, text=True)
    box = out.stdout.strip().rstrip('+').split('+')[0] if out.stdout.strip() else ''
    if 'x' not in box:
        raise SystemExit('FAIL: could not read the ink box of %s' % path)
    w, h = box.split('x')
    return int(w), int(h)


def check_icon_ink(path, scale):
    """The canvas's own ink must be DP, not COVER_DP: this is the number the platform scales."""
    w, h = ink_box(path)
    ink = max(w, h) / scale
    ok = abs(ink - DP) <= TOL
    print('  %-8s splash_icon ink %dx%d = %.1f dp of ink in the canvas %s'
          % (os.path.basename(os.path.dirname(path)).replace('drawable-', ''), w, h, ink,
             'ok' if ok else 'FAIL'))
    return ok


def control():
    """Two controls, one per number: a cover cut at the canvas's size, and a canvas whose ink is
    short. Both must be rejected. Returns True only when both are."""
    import subprocess
    tmp = tempfile.mkdtemp()
    d = os.path.join(tmp, 'drawable-mdpi')
    os.makedirs(d)
    # The cover's control is a mark cut at the canvas's own size - the exact defect this split
    # exists for - which the cover check has to reject.
    write_png_header(os.path.join(d, 'splash_mark.png'), int(round(DP)), int(round(DP)))
    # The canvas's ink control has to be a real PNG, because that check reads the ink's box out of
    # the file rather than the header: a canvas 288 wide with a 20 percent-short ink inside it.
    short = int(round(DP * 0.8))
    real = sys.stdout
    sys.stdout = open(os.devnull, 'w')
    try:
        subprocess.run(['magick', '-size', '%dx%d' % (int(round(CANVAS_DP)), int(round(CANVAS_DP))),
                        'xc:none', '-fill', 'black', '-draw',
                        'rectangle 0,0 %d,%d' % (short - 1, short - 1), 'PNG32:' + os.path.join(d, 'splash_icon.png')],
                       check=True)
    finally:
        sys.stdout.close()
        sys.stdout = real
    real = sys.stdout
    sys.stdout = open(os.devnull, 'w')
    try:
        bad = check([tmp])
    finally:
        sys.stdout.close()
        sys.stdout = real
    # Two findings expected: the cover at the canvas size, and the canvas ink 20 percent short.
    return bad >= 2


def main(dirs):
    bad = check(dirs)
    if bad:
        print('FAIL: %d size(s) are wrong: the cover must be %.1f dp of ink and the canvas %.0f dp'
              ' with %.0f dp of ink inside it' % (bad, COVER_DP, CANVAS_DP, DP))
        return 1
    if not control():
        print('FAIL: the control passed - a mark 20 percent short was accepted, so this check cannot fail')
        return 1
    print('PASS: %.1f dp of cover ink in the launch drawable and %.0f dp of ink inside the 288 dp'
          ' splash canvas; a mark 20 percent short is rejected' % (COVER_DP, DP))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
