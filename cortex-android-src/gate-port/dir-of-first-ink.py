#!/usr/bin/env python3
"""Which side the first painted ink sits on, in a strip of cold-start frames.

The app puts its account chip in the top band of the page, so the first frame that carries any ink
carries it, and the side that ink sits on is the page's direction: right in English, left in Arabic.
This measures the pixels, not a document attribute, because a document attribute can be right while the
screen is not.

Two guards, both from run 48252846814, where the app was never installed and both strips were the
emulator's home screen. The status bar sits above the page and a wallpaper edge can run the full width,
so ink in the top band or a full-width band is not the app's chip and is passed over rather than
measured. And with --other, the first-ink frame here is compared byte for byte with the control
language's: two strips that start on the same frame measured one screen twice, whatever side it was on.
"""
import sys, glob, os, hashlib
from PIL import Image

SKIP_TOP = 36          # px above the page: the system status bar at the strip's 240 dpi
FULL_WIDTH = 0.90      # a band this wide is a bar or an edge, not a chip row


def first_ink(p, skip_top=SKIP_TOP):
    """(y, x-centroid, width, height, skipped) for the first row that is the app's ink, or None."""
    im = Image.open(p).convert('L')
    w, h = im.size
    px = im.load()
    skipped = []
    for y in range(h):
        row = [x for x in range(w) if px[x, y] > 110]
        if len(row) < 6:
            continue
        if y < skip_top:
            skipped.append((y, 'status bar'))
            continue
        if len(row) > FULL_WIDTH * w:
            skipped.append((y, 'full-width band'))
            continue
        return y, sum(row) / len(row), w, h, skipped
    return None


def variety(p):
    """How many distinguishable tones the frame holds. A blank strip has one, whatever it is."""
    im = Image.open(p).convert('L').resize((64, 128))
    tones = {v // 8 for v in im.getdata()}
    return len(tones)


def digest(p):
    with open(p, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def first_ink_frame(d, skip_top=SKIP_TOP):
    for f in sorted(glob.glob(os.path.join(d, 'f*.png'))):
        if first_ink(f, skip_top):
            return f
    return None


def main():
    if len(sys.argv) < 2:
        print('usage: dir-of-first-ink.py <frame-dir> [--expect rtl|ltr] [--other <frame-dir>] [--skip-top N]')
        return 2
    d = sys.argv[1]
    expect = sys.argv[sys.argv.index('--expect') + 1] if '--expect' in sys.argv else None
    other = sys.argv[sys.argv.index('--other') + 1] if '--other' in sys.argv else None
    skip_top = int(sys.argv[sys.argv.index('--skip-top') + 1]) if '--skip-top' in sys.argv else SKIP_TOP
    files = sorted(glob.glob(os.path.join(d, 'f*.png')))
    if not files:
        print('FAIL: no frames in %s, so nothing was measured' % d)
        return 1
    hit = None
    for f in files:
        r = first_ink(f, skip_top)
        if r:
            hit = (f,) + r
            break
    if not hit:
        print('FAIL: none of the %d frames in %s carried ink below the status bar' % (len(files), d))
        return 1
    f, y, cx, w, h, skipped = hit
    # A blank strip can still produce a first-ink frame and a plausible centroid (main, 09:49).
    tones = variety(f)
    if tones < 2:
        print('FAIL: %s is one tone (blank screen), so its ink is not the app' % os.path.basename(f))
        return 1
    side = 'rtl' if cx < w / 2 else 'ltr'
    print('%s: first ink at y=%d, x-centroid %.1f of %d -> %s (%d frames, %d tones, %d row(s) passed over: %s)' % (
        os.path.basename(f), y, cx, w, side, len(files), tones, len(skipped),
        ', '.join('%s y=%d' % (why, yy) for yy, why in skipped) or 'none'))
    rc = 0
    if other:
        o = first_ink_frame(other, skip_top)
        if o and digest(o) == digest(f):
            print('FAIL: %s and %s are the same frame, so the two strips measured one screen' % (
                os.path.basename(f), os.path.basename(o)))
            rc = 1
    if expect and side != expect:
        print('FAIL: expected %s, measured %s' % (expect, side))
        rc = 1
    if rc == 0:
        print('PASS: the first frame that carries the app\'s ink is %s' % side)
    return rc


sys.exit(main())
