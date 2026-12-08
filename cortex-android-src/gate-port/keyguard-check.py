#!/usr/bin/env python3
"""Is the device lock screen in the strip?

A fill comparison cannot tell the lock screen from the app: CORTEX's page and the
emulator's lock screen are both a dark green gradient, and in run 48113449878 38 of 40
frames were bucketed as "page" while every one of them was the lock screen showing a
17:05 clock and "Swipe up to unlock". So the keyguard is found by what it draws: a
large clock across the upper middle, a battery cluster in the top right, and a dark
frame around them.

Exit 0: no lock screen in the strip. Exit 1: the lock screen is in it (frames listed).
Exit 3: the frames could not be read, so nothing was judged.
"""
import os
import sys
from PIL import Image


def keyguard_like(path):
    try:
        im = Image.open(path).convert('L')
    except Exception:
        return None
    w, h = im.size
    px = im.load()
    n = b = tot = 0
    for y in range(0, h, 4):
        for x in range(0, w, 4):
            v = px[x, y]
            tot += v
            n += 1
            if 0.30 * h <= y < 0.42 * h and 0.10 * w <= x < 0.90 * w and v > 200:
                b += 1
    tr = t2 = 0
    for y in range(int(0.010 * h), int(0.045 * h)):
        for x in range(int(0.72 * w), int(0.99 * w)):
            t2 += 1
            if px[x, y] > 200:
                tr += 1
    band = sum(1 for y in range(0, h, 4) for x in range(0, w, 4)
               if 0.30 * h <= y < 0.42 * h and 0.10 * w <= x < 0.90 * w)
    if not band or not t2 or not n:
        return None
    clock = b / float(band)
    return 0.05 <= clock <= 0.35 and tr / float(t2) >= 0.012 and tot / float(n) < 45.0


def main():
    d = sys.argv[1] if len(sys.argv) > 1 else '/tmp/frames'
    names = sorted(n for n in os.listdir(d) if n.endswith('.png'))
    if not names:
        print('NOT MEASURED: there are no frames to read')
        return 3
    locked, unreadable = [], 0
    for n in names:
        v = keyguard_like(os.path.join(d, n))
        if v is None:
            unreadable += 1
        elif v:
            locked.append(n)
    if unreadable == len(names):
        print('NOT MEASURED: none of the %d frames could be read' % len(names))
        return 3
    if len(locked) >= 3:
        print('FAIL: the device lock screen is in the strip, so the launch was not photographed: '
              '%d of %d frames are the lock screen (%s). The device locked itself during the '
              'capture. This is a failure of the harness, not of the app, and no launch verdict '
              'can be read from these frames.'
              % (len(locked), len(names), ', '.join(locked[:6]) + (' ...' if len(locked) > 6 else '')))
        return 1
    print('keyguard: none of the %d frames is the lock screen' % len(names))
    return 0


if __name__ == '__main__':
    sys.exit(main())
