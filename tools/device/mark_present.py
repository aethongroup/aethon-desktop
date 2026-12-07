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

# 1. The ceiling has to have been tested, or nothing here means anything.
if not [r for r in anchored if r['at'] >= CEILING_MS]:
    print('VERDICT NOT MEASURED [ceiling]: no capture landed at or after %d ms from the platform\'s'
          ' first-frame timestamp, so the ceiling was never tested' % CEILING_MS)
    raise SystemExit(1)

# 2. The mark must be gone by the ceiling.
late = [r for r in anchored if r['at'] >= CEILING_MS and r['present']]
if late:
    print('VERDICT FAIL [ceiling]: the opening screen was still on screen at %s ms after the first frame'
          % [r['at'] for r in late])
    raise SystemExit(1)

# 3. At the moment the mark leaves, the app has to be there. The first capture where the mark is gone is
#    the moment the hand-over can be judged; wherever that falls, the chrome must be present in it.
gone = [r for r in rows if r['present'] is False]
if not gone:
    print('VERDICT NOT MEASURED [hand-over]: no capture shows the mark gone, so the hand-over was never'
          ' observed')
    raise SystemExit(1)
first_gone = gone[0]
if not first_gone['chrome']:
    print('VERDICT FAIL [hand-over]: at offset %d ms (%.0f ms after the first frame) the mark was gone and'
          ' the editor\'s chrome was not there - the person was looking at the fill, not the app'
          % (first_gone['off'], first_gone['at'] if first_gone['at'] >= 0 else -1))
    raise SystemExit(1)

print('VERDICT PASS [opening screen]: mark gone by the %d ms ceiling, and the first capture without the'
      ' mark (offset %d ms, %.0f ms after the first frame) already shows the editor\'s own chrome'
      % (CEILING_MS, first_gone['off'], first_gone['at'] if first_gone['at'] >= 0 else -1))
