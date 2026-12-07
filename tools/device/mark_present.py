#!/usr/bin/env python3
"""Was the opening screen's mark on the screen at each capture, measured from the pixels.

The mark is ink on a near-black fill: inside the box the page draws it in, the centre of the screen,
bright pixels exist when the mark is there and none when it is not. The frame is read, not the clock.
"""
import sys, os

try:
    from PIL import Image
except ImportError:
    print('PROBE-UNAVAILABLE: Pillow is not installed on the runner')
    raise SystemExit(1)

times, ev = sys.argv[1], sys.argv[2]
rows = []
for line in open(times):
    off, tb, ta, first = line.split()
    rows.append((int(off), int(tb), int(ta), None if first == 'none' else int(first)))

print('offset_ms  capture_ms_after_first_presented  mark')
seen_after_deadline = []
unanchored = []
for off, tb, ta, first in rows:
    path = os.path.join(ev, 'visual-%d.png' % off)
    im = Image.open(path).convert('L')
    w, h = im.size
    cx, cy = w // 2, h // 2
    box = im.crop((cx - 160, cy - 160, cx + 160, cy + 160))
    px = list(box.getdata())
    bright = sum(1 for v in px if v > 40)
    present = bright > 2000
    if first:
        # the capture happened somewhere in [tb, ta]; tb is the earliest it can be, which is the safe
        # claim - the mark was certainly still on the screen no later than that offset
        at = tb - first
    else:
        at = -1
    print('%9d  %10d  %s (%d bright px)' % (off, at, 'PRESENT' if present else 'absent', bright))
    if at < 0:
        unanchored.append((off, present))
    elif at >= 1150 and present:
        seen_after_deadline.append((off, at))

anchored_after = [r for r in rows if r[3] is not None and (r[1] - r[3]) >= 1150]
if not anchored_after:
    print('VERDICT FAIL [visual]: not measured - no capture landed at or after 1.15 s from the platform'
          ' first-frame timestamp, so the deadline was never actually tested')
    raise SystemExit(1)
if len(unanchored) == len(rows):
    print('VERDICT FAIL [visual]: not measured - no first-frame timestamp from the platform, so the'
          ' capture offsets cannot be anchored')
    raise SystemExit(1)
for off, present in unanchored:
    print('NOTE visual: offset %d ms is unanchored (no first-frame timestamp); its pixels still count as'
          ' evidence of what was on the screen at roughly that moment' % off)
if seen_after_deadline:
    print('VERDICT FAIL [visual]: the mark was still on screen after the 1.15 s deadline: %s'
          % (seen_after_deadline,))
    raise SystemExit(1)
print('VERDICT PASS [visual]: no capture at or after 1.15 s after the first presented frame shows the mark')
