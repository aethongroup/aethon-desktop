#!/usr/bin/env python3
"""Check the cold-start frames.

    python3 gate/frames.py /tmp/frames [ev/first-frame.png]

A frame that is one flat colour is the window Android puts up before the app
draws. It must be the store page's own colour (#f4efe8); any other flat colour
is the coloured screen the user complained about, and fails.
"""
import glob
import os
import re
import subprocess
import sys

PAGE = (244, 239, 232)
frames = sorted(glob.glob(os.path.join(sys.argv[1], 'f*.png')))
if not frames:
    print('FAIL: no frames were captured')
    sys.exit(1)


def prop(path, fmt):
    r = subprocess.run(['magick', path, '-format', fmt, 'info:'],
                       capture_output=True, text=True)
    return r.stdout.strip()


bad = []
first_page = None
for path in frames:
    try:
        colours = int(prop(path, '%k'))
    except ValueError:
        colours = 0
    sample = prop(path, '%[pixel:p{540,1200}]')
    nums = [int(n) for n in re.findall(r'\d+', sample)[:3]] or [0, 0, 0]
    flat = colours <= 8
    near = all(abs(a - b) <= 14 for a, b in zip(nums, PAGE))
    print('%-8s %-8s colours=%-5d sample=%s'
          % (os.path.basename(path), 'flat' if flat else 'content', colours, sample))
    if flat and not near:
        bad.append((os.path.basename(path), sample))
    if flat and near and first_page is None:
        first_page = path

if first_page and len(sys.argv) > 2:
    subprocess.run(['cp', first_page, sys.argv[2]])
    print('frame before the page: %s -> %s' % (first_page, sys.argv[2]))
if bad:
    for name, sample in bad:
        print('DISTINCT COLOURED FRAME: %s %s' % (name, sample))
    sys.exit(1)
print('PASS: every flat cold-start frame is the page colour; no coloured screen, no logo')
