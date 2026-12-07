#!/usr/bin/env python3
"""Measure where the app's own drawing starts and stops on the screen.

    python3 gate/edges.py ev

Prints, for the portrait and landscape screens, the frame size, the row where
the app's background first appears at the top, and the last row it reaches at
the bottom. The notch and the gesture bar belong to the system; the app's
content has to sit inside what is left. The pictures are the proof; these
numbers say where to look in them.
"""
import glob
import os
import re
import subprocess
import sys

ev = sys.argv[1]
BG = (3, 12, 27)


def dims(path):
    r = subprocess.run(['magick', 'identify', '-format', '%w %h', path],
                       capture_output=True, text=True)
    try:
        return [int(v) for v in r.stdout.split()]
    except ValueError:
        return [0, 0]


def row_colour(path, y):
    r = subprocess.run(['magick', path, '-format', '%%[pixel:p{%d,%d}]' % (int(dims(path)[0] / 2), y), 'info:'],
                       capture_output=True, text=True)
    nums = [int(n) for n in re.findall(r'\d+', r.stdout)[:3]]
    return tuple(nums) if len(nums) == 3 else (0, 0, 0)


def near(c, t=18):
    return all(abs(a - b) <= t for a, b in zip(c, BG))


for name in ('eon-4-portrait-full.png', 'eon-7-landscape-full.png'):
    path = os.path.join(ev, name)
    if not os.path.exists(path):
        print('NOTE: %s was not captured' % name)
        continue
    w, h = dims(path)
    top = next((y for y in range(0, h, 4) if near(row_colour(path, y))), -1)
    bottom = next((y for y in range(h - 1, -1, -4) if near(row_colour(path, y))), -1)
    print('%-26s %dx%d  app background from row %d to row %d (%d px at the top, %d px at the bottom are not the app)'
          % (name, w, h, top, bottom, top, h - 1 - bottom))
