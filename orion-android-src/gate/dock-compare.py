#!/usr/bin/env python3
"""A wider phone must not lose a pinned app from the dock.

Reads two or more fit readings (bridges.py fit's JSON) and compares the dock's pinned
labels across widths, narrow to wide. His rule, 2026-12-08: the gate should catch a dock
that drops a pinned app at a larger width rather than waiting for the fix. At 412 the
dock was said to drop Settings, which 360 and 390 keep; a phone that has more room must
not offer less.

A reading with no dock at all is a FAIL, not a skip: no answer is not a clean dock.
"""
import json
import sys

if len(sys.argv) < 3:
    print('FAIL: dock-compare needs at least two fit readings, got %d' % (len(sys.argv) - 1))
    sys.exit(1)

readings = []
for path in sys.argv[1:]:
    try:
        with open(path, encoding='utf-8') as fh:
            d = json.load(fh)
    except Exception as exc:
        print('FAIL: could not read the fit reading %s: %s' % (path, exc))
        sys.exit(1)
    if not isinstance(d.get('dock'), list):
        print('FAIL: %s has no dock reading, so the dock was not measured there' % path)
        sys.exit(1)
    readings.append(d)

readings.sort(key=lambda d: d.get('vw') or 0)

for d in readings:
    if len(d['dock']) < 3:
        print('FAIL: the dock at %sx%s holds only %d labelled pins (%s), so it was not '
              'measured' % (d.get('vw'), d.get('vh'), len(d['dock']), ', '.join(d['dock'])))
        sys.exit(1)

bad = []
for narrow, wide in zip(readings, readings[1:]):
    lost = [t for t in narrow['dock'] if t not in wide['dock']]
    if lost:
        bad.append('at %sx%s the dock loses %s, which %sx%s keeps'
                   % (wide.get('vw'), wide.get('vh'), ', '.join(lost),
                      narrow.get('vw'), narrow.get('vh')))

if bad:
    print('FAIL: %s' % ' | '.join(bad))
    sys.exit(1)

widest = readings[-1]
print('PASS: the dock keeps the same %d pins as the phone gets wider (%s)'
      % (len(widest['dock']), ', '.join(widest['dock'])))
