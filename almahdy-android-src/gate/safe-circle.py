#!/usr/bin/env python3
"""Refuse a launcher foreground whose ink reaches outside the safe circle.

Usage: safe-circle.py <foreground.png> [ink-dp] [safe-dp] [canvas-dp]

Reads the BUILT png, not the source and not a number in a script: alpha comes out of ImageMagick
(no Pillow needed on the runner), the canvas is canvas-dp wide (108 for an adaptive icon), and the
furthest ink is measured from the centre of that canvas. Exits 1 when it is outside safe-dp.
"""
import subprocess, sys, math, os

MAGICK = os.environ.get('MAGICK', 'magick')


def magick(*a):
    for cmd in ([MAGICK] + list(a), ['convert'] + list(a)):
        try:
            return subprocess.run(cmd, check=True, capture_output=True).stdout
        except (FileNotFoundError, subprocess.CalledProcessError):
            continue
    raise SystemExit('FAIL: no ImageMagick (tried magick and convert)')


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    png = sys.argv[1]
    ink_dp = float(sys.argv[2]) if len(sys.argv) > 2 else None
    safe = float(sys.argv[3]) if len(sys.argv) > 3 else 33.0
    canvas_dp = float(sys.argv[4]) if len(sys.argv) > 4 else 108.0
    w, h = (int(v) for v in magick('identify', '-format', '%w %h', png).split())
    if w != h:
        raise SystemExit('FAIL: %s is %dx%d, not a square canvas' % (png, w, h))
    alpha = magick(png, '-alpha', 'extract', '-depth', '8', 'gray:-')
    if len(alpha) < w * h:
        raise SystemExit('FAIL: %s gave %d alpha bytes for %d pixels' % (png, len(alpha), w * h))
    c = (w - 1) / 2.0
    furthest = 0.0
    xmin = ymin = w
    xmax = ymax = -1
    for y in range(h):
        row = alpha[y * w:(y + 1) * w]
        for x in range(w):
            if row[x] > 8:
                d = math.hypot(x - c, y - c)
                if d > furthest:
                    furthest = d
                if x < xmin: xmin = x
                if x > xmax: xmax = x
                if y < ymin: ymin = y
                if y > ymax: ymax = y
    if xmax < 0:
        raise SystemExit('FAIL: %s has no ink' % png)
    ppd = w / canvas_dp
    ink_w = (xmax - xmin + 1) / ppd
    ink_h = (ymax - ymin + 1) / ppd
    far_dp = furthest / ppd
    where = 'safe' if far_dp <= safe else 'OUTSIDE THE SAFE CIRCLE'
    print('%s: ink %.1f x %.1f dp, furthest %.1f dp of the %g dp canvas, safe %g dp -> %s'
          % (png, ink_w, ink_h, far_dp, canvas_dp, safe, where))
    if ink_dp is not None:
        print('  asked for %.1f dp of ink, built %.1f dp' % (ink_dp, max(ink_w, ink_h)))
        if abs(max(ink_w, ink_h) - ink_dp) > 1.0:
            raise SystemExit('FAIL: %s: ink is %.1f dp, the build asked for %.1f dp'
                             % (png, max(ink_w, ink_h), ink_dp))
    if far_dp > safe:
        raise SystemExit('FAIL: %s: ink reaches %.1f dp, outside the %g dp safe circle'
                         % (png, far_dp, safe))
    print('PASS: %s: ink inside the %g dp safe circle' % (png, safe))


if __name__ == '__main__':
    main()
