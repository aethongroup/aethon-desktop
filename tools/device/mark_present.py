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
print('offset_ms  capture_ms_after_first_presented  what is on the screen')
seen_after_deadline = []
unanchored = []
rows = []
for line in open(times):
    off, tb, ta, first = line.split()
    rows.append((int(off), int(tb), int(ta), None if first == 'none' else int(first), False))
rows = [list(r) for r in rows]

for row in rows:
    off, tb, ta, first, _ = row
    path = os.path.join(ev, 'visual-%d.png' % off)
    im = Image.open(path).convert('L')
    w, h = im.size
    cx, cy = w // 2, h // 2
    box = im.crop((cx - 160, cy - 160, cx + 160, cy + 160))
    px = list(box.getdata())
    bright = sum(1 for v in px if v > 40)
    # The centre alone is not enough: once the overlay is gone the editor's own UI has bright pixels in
    # the middle too, and run 47736411111 read 42,625 of them as "mark present" at 1180 ms. The overlay's
    # own signature is the whole frame: an opaque fill of PRISM's #07040A everywhere except the mark. So a
    # frame is the opening screen only when nearly every pixel is at the fill's luma AND there is ink in
    # the box.
    small = im.resize((im.size[0] // 4, im.size[1] // 4))
    sp = list(small.getdata())
    dark = sum(1 for v in sp if v <= 12) / float(len(sp))
    present = bright > 2000 and dark >= 0.90

    # Absence of the splash is not presence of the app. A uniform fill with no mark is either the
    # overlay gone or the window background before the WebView paints, and the mark test cannot tell
    # them apart. The editor has its own chrome - a top bar and a mode bar - so a band of pixels away
    # from the fill's luma near the top and the bottom of the frame is what says the app itself is
    # painted, independently of the mark.
    h = im.size[1]
    def band_bright(y0, y1):
        b = im.crop((0, int(h * y0), im.size[0], int(h * y1)))
        v = list(b.getdata())
        return sum(1 for x in v if x > 20) / float(len(v))
    top = band_bright(0.08, 0.18)
    bottom = band_bright(0.80, 0.90)
    chrome = top > 0.005 or bottom > 0.005
    if first:
        # the capture happened somewhere in [tb, ta]; tb is the earliest it can be, which is the safe
        # claim - the mark was certainly still on the screen no later than that offset
        at = tb - first
    else:
        at = -1
    print('%9d  %10d  opening screen: %-7s (%d bright px in the box, %.1f%% at the fill luma)   '
          'app chrome: %-7s (top %.2f%%, bottom %.2f%%)'
          % (off, at, 'PRESENT' if present else 'absent', bright, dark * 100,
             'present' if chrome else 'absent', top * 100, bottom * 100))
    row[4] = chrome
    if at < 0:
        unanchored.append((off, present))
    elif at >= 1150 and present:
        seen_after_deadline.append((off, at))

CEILING = 2500
anchored_after = [r for r in rows if r[3] is not None and (r[1] - r[3]) >= CEILING]
if not anchored_after:
    print('VERDICT FAIL [visual]: not measured - no capture landed at or after the 2.5 s ceiling from the'
          ' platform first-frame timestamp, so the ceiling was never actually tested')
    raise SystemExit(1)
if len(unanchored) == len(rows):
    print('VERDICT FAIL [visual]: not measured - no first-frame timestamp from the platform, so the'
          ' capture offsets cannot be anchored')
    raise SystemExit(1)
for off, present in unanchored:
    print('NOTE visual: offset %d ms is unanchored (no first-frame timestamp); its pixels still count as'
          ' evidence of what was on the screen at roughly that moment' % off)
# And the app has to be there. A build whose splash is gone but whose editor never painted has met one
# half of the standard and failed the other, and this is the half the mark test cannot see.
chrome_after = [r for r in rows if r[3] is not None and (r[1] - r[3]) >= 1150 and r[4]]
if not chrome_after:
    print('VERDICT FAIL [app]: no capture at or after 1.15 s shows the editor\'s own chrome, so the app'
          ' was not painted by the deadline (or the capture never landed there)')
    raise SystemExit(1)

if seen_after_deadline:
    print('VERDICT FAIL [visual]: the mark was still on screen at or after the 2.5 s ceiling: %s'
          % (seen_after_deadline,))
    raise SystemExit(1)
print('VERDICT PASS [opening screen]: the mark is gone by the 2.5 s ceiling and the editor\'s own chrome'
      ' is on the screen by 1.15 s')
