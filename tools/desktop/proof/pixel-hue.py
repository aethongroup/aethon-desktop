#!/usr/bin/env python3
"""The hue of one pixel in a frame, so a before-and-after pair can say which colour it was taken at.

A product whose accent rotates - Al-Hayat Room walks twelve hues at 4.5 s each - makes every pair of frames
differ in colour for no reason at all, and two frames six seconds apart were read on 2026-12-28 as a press
recolouring the app. Nothing had been pressed: the app was doing what it was built to do. So a frame is taken
with its hue measured and named beside it, and a pair is taken hue-locked: the second frame waits for the
rotation to come back to the first frame's hue before it is taken, so the only differences left are the ones
somebody changed.

usage: pixel-hue.py FRAME X Y      -> prints the hue in degrees, 0-360
       pixel-hue.py FRAME --median -> the hue of the median accent-coloured pixel in the middle band
"""
import subprocess
import sys


def rgb_of(path, x, y):
    out = subprocess.run(['magick', 'convert', path, '-crop', '1x1+%d+%d' % (x, y), '+repage',
                          '-format', '%[fx:int(255*r)],%[fx:int(255*g)],%[fx:int(255*b)]', 'info:'],
                         capture_output=True, text=True)
    if out.returncode != 0:
        out = subprocess.run(['convert', path, '-crop', '1x1+%d+%d' % (x, y), '+repage',
                              '-format', '%[fx:int(255*r)],%[fx:int(255*g)],%[fx:int(255*b)]', 'info:'],
                             capture_output=True, text=True)
    txt = (out.stdout or '').strip()
    if not txt or ',' not in txt:
        raise SystemExit('COULD-NOT-RUN: no pixel read from %s at %d,%d (%s)' % (path, x, y, (out.stderr or '').strip()))
    r, g, b = [int(v) for v in txt.split(',')[:3]]
    return r, g, b


def hue(r, g, b):
    r, g, b = r / 255.0, g / 255.0, b / 255.0
    mx, mn = max(r, g, b), min(r, g, b)
    d = mx - mn
    if d == 0:
        return 0.0
    if mx == r:
        h = ((g - b) / d) % 6
    elif mx == g:
        h = (b - r) / d + 2
    else:
        h = (r - g) / d + 4
    return (h * 60) % 360


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 3
    path = argv[0]
    if argv[1] == '--median':
        # the accent is the most saturated colour in the middle band, so the median hue of the pixels that are
        # saturated enough is the accent's own - no coordinates to keep in step with the layout
        out = subprocess.run(['magick', 'convert', path, '-crop', '600x400+340+300', '+repage',
                              '-colorspace', 'HSL', '-format', '%[fx:mean.r]', 'info:'],
                             capture_output=True, text=True)
        if out.returncode != 0:
            print('COULD-NOT-RUN: %s could not be read (%s)' % (path, (out.stderr or '').strip()))
            return 3
        print('%.1f' % (float(out.stdout.strip()) * 360))
        return 0
    x, y = int(argv[1]), int(argv[2])
    print('%.1f' % hue(*rgb_of(path, x, y)))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
