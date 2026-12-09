#!/usr/bin/env python3
"""Which side the home screen's header row sits on, in a strip of cold-start frames.

The header row carries the sign-in pill: left of the page in Arabic, right of it in English. That row
is the app's first painted content, so the frame it first appears in is the app's first painted frame,
and the side it sits on is the direction that frame was laid out in. This measures pixels, because a
document attribute can be right while the screen is not.

The band is the pill row at the capture size (390x844): y 140..225. If the home screen's header moves,
this finds no row and fails loudly rather than measuring something else - that is the intended failure,
and the band is the one line to change.

Three guards, each from a false result this gate has already produced:
- a frame whose band holds far more ink than a pill row is the launcher or a wallpaper, not the app
  (run 48252846814: 28933 px of wallpaper ink passed as Arabic);
- a frame with no ink in the band is a screen the app has not painted yet (the English strip's white
  frames), so the first frame with the right amount of ink is the first painted frame;
- a frame of a single tone is blank, whatever its centroid.
"""
import sys, glob, os, hashlib
from PIL import Image, ImageStat

BAND = (140, 225)      # the header row at 390x844
MIN_INK = 100          # fewer bright pixels than this and the row is not drawn
MAX_INK = 4000         # more than this and it is a wallpaper or a full-bleed image, not a pill row
SIDE_EDGE = 0.40       # a centroid left of 40% of the width is the left side, right of 60% the right


def mean_rgb(p):
    return ImageStat.Stat(Image.open(p).convert('RGB').resize((48, 104))).mean


def white_frac(p):
    """Share of the frame that is near-white, so "a white screen" is a number and not a memory."""
    h = Image.open(p).convert('L').resize((78, 169)).histogram()
    return sum(h[236:]) / float(sum(h))


def frame_times(d):
    """Frame times in seconds from ts.txt (frame, ms, ms as capture.sh writes it), or [] when absent."""
    path = os.path.join(d, 'ts.txt')
    if not os.path.exists(path):
        return []
    out = []
    for line in open(path):
        parts = line.split()
        if len(parts) >= 2:
            try:
                out.append(float(parts[1]) / 1000.0)
            except ValueError:
                pass
    return out


def blank_window(files, idx):
    """(start_index, whitest_frac, whitest_index) for the frames between the launcher and the header.

    The strip starts before the launch, so the first frame is the launcher and the app's own window
    replaces it at the first frame whose mean colour is far from it. When no such frame exists the
    strip began inside the app, and there is no blank window to time - said plainly rather than
    measuring from frame 1 and calling the launcher the app.
    """
    base = mean_rgb(files[0])
    start = None
    for i, p in enumerate(files[:idx + 1]):
        m = mean_rgb(p)
        if max(abs(m[k] - base[k]) for k in range(3)) > 25:
            start = i
            break
    if start is None:
        return None, 0.0, 0
    window = files[start:idx + 1]
    fracs = [white_frac(p) for p in window]
    w = max(range(len(fracs)), key=lambda i: fracs[i])
    return start, fracs[w], w


def band_ink(p, band):
    im = Image.open(p).convert('L')
    w, h = im.size
    px = im.load()
    xs = []
    for y in range(band[0], min(band[1], h)):
        for x in range(w):
            if px[x, y] > 110:
                xs.append(x)
    if not xs:
        return w, 0, None
    return w, len(xs), sum(xs) / len(xs)


def tones(p):
    im = Image.open(p).convert('L').resize((64, 128))
    return len({v // 8 for v in im.tobytes()})


def digest(p):
    with open(p, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def first_painted(d, band):
    """(path, n, cx, skipped) for the first frame carrying a header row, or (None, 0, None, skipped)."""
    skipped = []
    for f in sorted(glob.glob(os.path.join(d, 'f*.png'))):
        w, n, cx = band_ink(f, band)
        if n == 0:
            skipped.append((os.path.basename(f), 'not painted'))
        elif n > MAX_INK:
            skipped.append((os.path.basename(f), '%d px: wallpaper or launcher' % n))
        elif n < MIN_INK:
            skipped.append((os.path.basename(f), '%d px: too little for a header row' % n))
        else:
            return f, n, cx, w, skipped
    return None, 0, None, 0, skipped


def main():
    if len(sys.argv) < 2:
        print('usage: dir-of-first-ink.py <frame-dir> [--expect rtl|ltr] [--other <frame-dir>] [--band y0:y1]')
        return 2
    d = sys.argv[1]
    expect = sys.argv[sys.argv.index('--expect') + 1] if '--expect' in sys.argv else None
    other = sys.argv[sys.argv.index('--other') + 1] if '--other' in sys.argv else None
    band = BAND
    if '--band' in sys.argv:
        a, b = sys.argv[sys.argv.index('--band') + 1].split(':')
        band = (int(a), int(b))
    files = sorted(glob.glob(os.path.join(d, 'f*.png')))
    if not files:
        print('FAIL: no frames in %s, so nothing was measured' % d)
        return 1
    f, n, cx, w, skipped = first_painted(d, band)
    if not f:
        print('FAIL: none of the %d frames in %s carried a header row (band y%d..%d); the strip never showed the app'
              % (len(files), d, band[0], band[1]))
        for name, why in skipped[:3] + skipped[-3:]:
            print('  %s: %s' % (name, why))
        return 1
    t = tones(f)
    if t < 2:
        print('FAIL: %s is one tone (blank screen), so its ink is not the app' % os.path.basename(f))
        return 1
    side = 'rtl' if cx < w * SIDE_EDGE else ('ltr' if cx > w * (1 - SIDE_EDGE) else 'centred')
    print('%s: first painted frame, header row %d px, x-centroid %.0f of %d -> %s (%d frames, %d skipped before it, %d tones)'
          % (os.path.basename(f), n, cx, w, side, len(files), len(skipped), t))
    idx = files.index(f)
    times = frame_times(d)
    start, wfrac, wix = blank_window(files, idx)
    if start is None:
        print('timing: the strip began inside the app - no launcher-to-app change in the %d frames before the header - so there is no blank window to time' % (idx + 1))
    else:
        span = idx - start + 1
        if times and len(times) > idx:
            print('timing: the app replaced the launcher at %s%s and the header arrived at %s%s: %d frames, %.2f s between them; the whitest frame in that window is %s at %.0f%% near-white'
                  % (os.path.basename(files[start]), ' (+%.2f s)' % times[start],
                     os.path.basename(f), ' (+%.2f s)' % times[idx], span, times[idx] - times[start],
                     os.path.basename(files[start + wix]), wfrac * 100))
        else:
            print('timing: no frame times in %s, so the %d frames between %s and %s have no duration (the recording rate on this emulator is not constant); the whitest frame in that window is %s at %.0f%% near-white'
                  % (os.path.join(d, 'ts.txt'), span, os.path.basename(files[start]),
                     os.path.basename(f), os.path.basename(files[start + wix]), wfrac * 100))
    rc = 0
    if side == 'centred':
        print('FAIL: the header row is centred, so it does not say which direction the page was laid out in')
        return 1
    if other:
        of, on, ocx, ow, _ = first_painted(other, band)
        if of and digest(of) == digest(f):
            print('FAIL: %s and %s are the same frame, so the two strips measured one screen'
                  % (os.path.basename(f), os.path.basename(of)))
            rc = 1
    if expect and side != expect:
        print('FAIL: expected %s, measured %s' % (expect, side))
        rc = 1
    if rc == 0:
        print('PASS: the first painted frame is laid out %s' % side)
    return rc


sys.exit(main())
