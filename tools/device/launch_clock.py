#!/usr/bin/env python3
"""The launch timing, from the app's own clock instead of a frame strip.

A frame strip is slower than the thing it measures: on run 47741381818 the capture 3791 ms after the
platform's first frame still showed the opening screen, while the page's own clock had removed it at
3695 ms. Two instruments, each doing its own job:

  - the clock (PRISMCLOCK lines from performance.now(), piped to logcat) answers WHEN
  - the frames (mark_present.py) answer WHETHER the mark was actually drawn

This script reads ev/visual-clock-*.txt and prints the timing verdict per launch. The rule it tests is
the one in brand/README.md: the mark is gone within 2500 ms of the overlay's first paint.

Usage: launch_clock.py ev
"""
import glob
import os
import re
import sys

CEIL = 2500
ev = sys.argv[1] if len(sys.argv) > 1 else 'ev'


def read(path):
    marks = {}
    for line in open(path, errors='replace'):
        m = re.search(r'PRISMCLOCK (\S+) (\d+)', line)
        if m:
            marks.setdefault(m.group(1), int(m.group(2)))
    return marks


rows = []
for path in sorted(glob.glob(os.path.join(ev, 'visual-clock-*.txt')), key=lambda p: int(re.findall(r'\d+', os.path.basename(p))[0])):
    off = int(re.findall(r'\d+', os.path.basename(path))[0])
    marks = read(path)
    first = marks.get('overlay-first-paint')
    hide = None
    reason = ''
    for k in ('overlay-hide-app-ready', 'overlay-hide-ceiling', 'overlay-hide-tap'):
        if k in marks:
            hide, reason = marks[k], k.replace('overlay-hide-', '')
    if first is None or hide is None:
        rows.append((off, None, None, '', 'no clock'))
        continue
    rows.append((off, hide - first, reason, marks.get('app-ready'), ''))

print('offset_ms  visible_ms  ended_by    app_first_paint_ms  verdict')
worst = None
for off, dur, reason, ready, note in rows:
    if dur is None:
        print('%9d  %10s  %-10s  %17s  NOT MEASURED (no PRISMCLOCK lines)' % (off, '-', '-', '-'))
        continue
    ok = dur <= CEIL
    if worst is None or dur > worst:
        worst = dur
    print('%9d  %10d  %-10s  %17s  %s' % (off, dur, reason, ready if ready is not None else '-',
                                          'within %d ms' % CEIL if ok else 'OVER the %d ms ceiling by %d ms' % (CEIL, dur - CEIL)))
if worst is None:
    print('VERDICT NOT MEASURED [clock]: no launch produced a PRISMCLOCK overlay-hide line')
    raise SystemExit(1)
if worst <= CEIL:
    print('VERDICT PASS [clock]: the mark was gone within %d ms of the overlay\'s first paint in every launch (worst %d ms)' % (CEIL, worst))
else:
    print('VERDICT FAIL [clock]: the mark stayed %d ms after the overlay\'s first paint, %d ms over the ceiling' % (worst, worst - CEIL))
    raise SystemExit(1)
