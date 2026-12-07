#!/usr/bin/env python3
"""Where the page's content starts, against where the notch ends.

    python3 gate/cutout.py ev/almahdy-cutout-full.png <cutoutTopPx> ev

The page background is #f4efe8 and the app pads the window by the cutout, so
the notch strip is background with nothing in it. The first row that is not
background is the page's first content: it has to be at or below the notch's
own bottom edge, or the header is drawn under the notch.
"""
import re
import subprocess
import sys

path, cutout, ev = sys.argv[1], int(sys.argv[2]), sys.argv[3]
PAGE = (244, 239, 232)


def run(*a):
    return subprocess.run(a, capture_output=True, text=True).stdout


w, h = [int(v) for v in run('magick', 'identify', '-format', '%w %h', path).split()]
if not w:
    print('FAIL: no screenshot to read')
    sys.exit(1)

# Row by row, is there anything on it that is not the page background?
r = subprocess.run(['magick', path, '-resize', '25%', '-depth', '8', 'txt:-'],
                   capture_output=True, text=True)
rows = {}
for line in r.stdout.splitlines()[1:]:
    m = re.match(r'(\d+),(\d+): \(([\d.]+),([\d.]+),([\d.]+)', line)
    if not m:
        continue
    x, y = int(m.group(1)), int(m.group(2))
    c = tuple(int(float(m.group(i))) for i in (3, 4, 5))
    if any(abs(a - b) > 18 for a, b in zip(c, PAGE)):
        rows.setdefault(y * 4, 0)
        rows[y * 4] += 1

first = min(rows) if rows else None
print('frame %dx%d, notch reserved %dpx, first row that is not the page background: %s'
      % (w, h, cutout, first))

# Is the notch strip the app's own background, undimmed? A system bubble or a
# dialog scrim over the top of the screen makes the strip a different colour,
# and then the row reading below means nothing about the app.
strip = subprocess.run(['magick', path, '-crop', '%dx%d+0+0' % (w, max(cutout, 1)),
                        '+repage', '-format', '%[pixel:p{5,5}] %k', 'info:'],
                       capture_output=True, text=True).stdout.split()
strip_colour = strip[0] if strip else ''
strip_colours = int(strip[1]) if len(strip) > 1 and strip[1].isdigit() else 0
nums = [int(n) for n in re.findall(r'\d+', strip_colour)[:3]] or [0, 0, 0]
if cutout > 0 and (strip_colours > 3 or any(abs(a - b) > 10 for a, b in zip(nums, PAGE))):
    print('FAIL: the notch strip is %s in %d colours, not the page background: an overlay '
          'was on screen, so the top was not photographed' % (strip_colour, strip_colours))
    sys.exit(1)

# The top quarter and the notch strip, as pictures.
run('magick', path, '-crop', '%dx%d+0+0' % (w, h // 4), '+repage', ev + '/almahdy-cutout-top.png')
run('magick', path, '-crop', '%dx%d+0+%d' % (w, h // 4, h - h // 4), '+repage',
    ev + '/almahdy-cutout-bottom.png')
run('magick', path, '-crop', '%dx%d+0+0' % (w, max(cutout + 40, 160)), '+repage',
    ev + '/almahdy-cutout-notch.png')

if first is None:
    print('FAIL: the page never drew anything')
    sys.exit(1)
if cutout <= 0:
    print('FAIL: this device reported no cutout inset, so nothing was proven')
    sys.exit(1)
if first < cutout:
    print('FAIL: the page draws content at row %d, above the notch bottom at %d' % (first, cutout))
    sys.exit(1)
print('PASS: the notch is %dpx and the page content starts at row %d, clear of it' % (cutout, first))
