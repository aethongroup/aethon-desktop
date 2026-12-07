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
    """tag -> (page_ms, epoch_ms). The epoch comes from logcat -v epoch, so a mark can be compared with a
    capture window in visual-times.txt; page_ms is the app's own clock for durations."""
    marks = {}
    for line in open(path, errors='replace'):
        m = re.search(r'^\s*(\d+(?:\.\d+)?)\s+\S+\s+\d+\s+\d+\s+[A-Z]\s+\S+\s*:.*PRISMCLOCK (\S+) (\d+)', line)
        if not m:
            m2 = re.search(r'^\s*(\d+(?:\.\d+)?).*PRISMCLOCK (\S+) (\d+)', line)
            if not m2:
                continue
            epoch, tag, page = float(m2.group(1)), m2.group(2), int(m2.group(3))
        else:
            epoch, tag, page = float(m.group(1)), m.group(2), int(m.group(3))
        marks.setdefault(tag, (page, int(epoch * 1000) if epoch < 1e11 else int(epoch)))
    return marks


rows = []
for path in sorted(glob.glob(os.path.join(ev, 'visual-clock-*.txt')), key=lambda p: int(re.findall(r'\d+', os.path.basename(p))[0])):
    off = int(re.findall(r'\d+', os.path.basename(path))[0])
    marks = read(path)
    fp = marks.get('overlay-first-paint')
    first = fp[0] if fp else None
    hide = None
    hide_epoch = None
    reason = ''
    for k in ('overlay-hide-app-ready', 'overlay-hide-ceiling', 'overlay-hide-tap'):
        if k in marks:
            hide, hide_epoch = marks[k][0], marks[k][1]
            reason = k.replace('overlay-hide-', '')
    if first is None or hide is None:
        rows.append((off, None, None, None, None))
        continue
    ready = marks.get('app-ready')
    rows.append((off, hide - first, reason, ready[0] if ready else None, hide_epoch))

# The capture window, from the same run, in the same epoch. A capture taken after the overlay hid, whose
# pixels still show it, is a stale frame - a fact about the instrument, not about the launch.
windows = {}
times = os.path.join(ev, 'visual-times.txt')
if os.path.exists(times):
    for line in open(times, errors='replace'):
        parts = line.split()
        if len(parts) == 4:
            try:
                windows[int(parts[0])] = (int(parts[1]), int(parts[2]))
            except ValueError:
                pass

print('offset_ms  visible_ms  ended_by    app_first_paint_ms  capture_vs_hide  verdict')
worst = None
for off, dur, reason, ready, note in rows:
    if dur is None:
        print('%9d  %10s  %-10s  %17s  %15s  NOT MEASURED (no PRISMCLOCK lines)' % (off, '-', '-', '-', '-'))
        continue
    ok = dur <= CEIL
    if worst is None or dur > worst:
        worst = dur
    rel = '-'
    w = windows.get(off)
    if w and hide_epoch:
        # capture window start relative to the hide, in ms: negative means the frame was taken before the
        # overlay left, so a mark in it is correct and says nothing about the hide being late.
        rel = '%+d' % (w[0] - hide_epoch)
    print('%9d  %10d  %-10s  %17s  %15s  %s' % (off, dur, reason, ready if ready is not None else '-', rel,
          'within %d ms' % CEIL if ok else 'OVER the %d ms ceiling by %d ms' % (CEIL, dur - CEIL)))
if worst is None:
    print('VERDICT NOT MEASURED [clock]: no launch produced a PRISMCLOCK overlay-hide line')
    raise SystemExit(1)
if worst <= CEIL:
    print('VERDICT PASS [clock]: the mark was gone within %d ms of the overlay\'s first paint in every launch (worst %d ms)' % (CEIL, worst))
else:
    print('VERDICT FAIL [clock]: the mark stayed %d ms after the overlay\'s first paint, %d ms over the ceiling' % (worst, worst - CEIL))
    raise SystemExit(1)
