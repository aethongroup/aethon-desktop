#!/usr/bin/env python3
"""What is on the screen, and when: the opening screen's mark and the app's own chrome.

Two facts per capture, both read from the pixels:

  * the opening screen is up - the whole frame is an opaque fill of the program's own colour with the
    mark in it. The centre alone is not enough: once the overlay is gone the editor's own UI has bright
    pixels in the middle too, and a centre-only rule once called 42,625 pixels of the editor "the mark".
  * the app is painted - the editor's own chrome, a band of pixels away from the fill's luma near the
    top and near the bottom of the frame.

The rule (brand/README.md): the mark must be gone by the 2.5 s ceiling, and **in the first capture where
the mark is gone the app's own chrome must be present**. Not at a fixed early time: the app is allowed
the whole ceiling to paint, and requiring chrome at 1.15 s would fail a slow but correct app while
rewarding the dark window the rule exists to outlaw.

A capture is anchored to the platform's own "Displayed <pkg>/<activity>" line, read with `logcat -v
epoch`, so the offset is measured from the first frame Android says it displayed rather than from the
launch command.
"""
import sys, os

try:
    from PIL import Image
except ImportError:
    print('PROBE-UNAVAILABLE: Pillow is not installed on the runner')
    raise SystemExit(1)

CEILING_MS = 2500

times, ev = sys.argv[1], sys.argv[2]

rows = []
for line in open(times):
    off, tb, ta, first = line.split()
    rows.append({
        'off': int(off), 'tb': int(tb), 'ta': int(ta),
        'first': None if first == 'none' else int(first),
        'present': None, 'chrome': None, 'at': -1, 'bright': 0, 'dark': 0.0, 'top': 0.0, 'bot': 0.0,
    })
rows.sort(key=lambda r: r['off'])

print('offset_ms  ms_after_first_frame  opening screen                        app chrome')
for r in rows:
    path = os.path.join(ev, 'visual-%d.png' % r['off'])
    im = Image.open(path).convert('L')
    w, h = im.size

    box = im.crop((w // 2 - 160, h // 2 - 160, w // 2 + 160, h // 2 + 160))
    px = list(box.getdata())
    bright = sum(1 for v in px if v > 40)

    small = im.resize((w // 4, h // 4))
    sp = list(small.getdata())
    dark = sum(1 for v in sp if v <= 12) / float(len(sp))

    def band_bright(y0, y1):
        b = im.crop((0, int(h * y0), w, int(h * y1)))
        v = list(b.getdata())
        return sum(1 for x in v if x > 20) / float(len(v))

    top, bot = band_bright(0.08, 0.18), band_bright(0.80, 0.90)

    r['bright'], r['dark'], r['top'], r['bot'] = bright, dark, top, bot
    r['present'] = bright > 2000 and dark >= 0.90
    r['chrome'] = top > 0.005 or bot > 0.005
    r['at'] = (r['tb'] - r['first']) if r['first'] else -1

    print('%9d  %19s  %-36s %s' % (
        r['off'],
        r['at'] if r['at'] >= 0 else 'unanchored',
        '%s (%d px, %.1f%% fill)' % ('OPENING SCREEN' if r['present'] else 'app or nothing',
                                     bright, dark * 100),
        '%s (top %.2f%%, bottom %.2f%%)' % ('present' if r['chrome'] else 'absent', top * 100, bot * 100)))

anchored = [r for r in rows if r['at'] >= 0]
for r in rows:
    if r['at'] < 0:
        print('NOTE visual: offset %d ms is unanchored (the Displayed line was not there yet); its pixels'
              ' still say what was on the screen at roughly that moment' % r['off'])

# The rule, as revised 2026-12-07: the mark stays until the app paints, so a fixed deadline from the
# first frame is no longer the standard and this instrument no longer enforces one. What the pixels are
# for is whether the mark was DRAWN, and whether the hand-over left the person looking at the app:
#
#   1. the mark was actually drawn in some capture - otherwise nothing here means anything
#   2. no capture shows a blank window: no mark and no chrome, which is the fault the rule exists to
#      outlaw, wherever in the launch it happens
#   3. in the first capture where the mark is gone, the app's own chrome is present
#
# The timing (how long the mark stayed, and whether the app painted inside the backstop) is answered by
# launch_clock.py from the app's own clock. Two instruments, each doing its own job.
drawn = [r for r in rows if r['present'] is True]
if not drawn:
    print('VERDICT NOT MEASURED [mark]: no capture shows the opening screen, so whether the mark was'
          ' drawn was never observed')
    raise SystemExit(1)

blank = [r for r in rows if r['present'] is False and not r['chrome']]
if blank:
    print('VERDICT FAIL [blank window]: at offset %s ms the mark was gone and the editor\'s chrome was'
          ' not there - the person was looking at the fill, not the app'
          % [r['off'] for r in blank])
    raise SystemExit(1)

gone = [r for r in rows if r['present'] is False]
if not gone:
    print('VERDICT NOT MEASURED [hand-over]: no capture shows the mark gone, so the hand-over was never'
          ' observed (the strip may end before it)')
    raise SystemExit(1)
first_gone = gone[0]
print('VERDICT PASS [opening screen]: the mark was drawn in %d of %d captures, no capture shows a blank'
      ' window, and the first capture without the mark (offset %d ms) already shows the editor\'s own'
      ' chrome' % (len(drawn), len(rows), first_gone['off']))
