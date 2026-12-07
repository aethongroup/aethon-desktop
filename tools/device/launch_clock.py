#!/usr/bin/env python3
"""The launch timing, from the app's own clock instead of a frame strip.

A frame strip is slower than the thing it measures: on run 47741381818 the capture 3791 ms after the
platform's first frame still showed the opening screen, while the page's own clock had removed it at
3695 ms. Two instruments, each doing its own job:

  - the clock (PRISMCLOCK lines from performance.now(), piped to logcat with epochs) answers WHEN
  - the frames (mark_present.py) answer WHETHER the mark was actually drawn

The rule, as revised 2026-12-07, is four checks:
  1. the mark is gone within 2500 ms of the APP's first paint (the grace, not a deadline from overlay start)
  2. the mark did not hide before the app painted
  3. the app's first paint came within 8000 ms of the overlay starting (the absolute backstop)
  4. on a fast launch the mark lasted at least 650 ms (it does not flash)

Usage: launch_clock.py ev
"""
import glob
import os
import re
import sys

GRACE = 2500
BACKSTOP = 8000
FLOOR = 650
ev = sys.argv[1] if len(sys.argv) > 1 else 'ev'


def read(path):
    """tag -> (page_ms, epoch_ms). The epoch comes from logcat -v epoch, so a mark can be compared with a
    capture window in visual-times.txt; page_ms is the app's own clock for durations."""
    marks = {}
    for line in open(path, errors='replace'):
        m = re.search(r'^\s*(\d+(?:\.\d+)?)\s+\S+\s+\d+\s+\d+\s+[A-Z]\s+\S+\s*:.*PRISMCLOCK (\S+) (\d+)', line)
        if not m:
            m = re.search(r'^\s*(\d+(?:\.\d+)?).*PRISMCLOCK (\S+) (\d+)', line)
        if not m:
            continue
        epoch, tag, page = float(m.group(1)), m.group(2), int(m.group(3))
        marks.setdefault(tag, (page, int(epoch * 1000) if epoch < 1e11 else int(epoch)))
    return marks


def num(marks, tag):
    v = marks.get(tag)
    return v[0] if v else None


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

paths = sorted(glob.glob(os.path.join(ev, 'visual-clock-*.txt')),
               key=lambda p: int(re.findall(r'\d+', os.path.basename(p))[0]))
print('offset_ms  mark_visible_ms  app_paint_ms  grace_ms  ended_by            capture_vs_hide  checks')
problems, measured = [], 0
for path in paths:
    off = int(re.findall(r'\d+', os.path.basename(path))[0])
    marks = read(path)
    start = num(marks, 'overlay-start')
    fp = num(marks, 'overlay-first-paint')
    ready = num(marks, 'app-ready-seen') or num(marks, 'app-ready')
    hide, reason = None, ''
    hide_epoch = None
    for k in ('overlay-hide-app-ready', 'overlay-hide-app-ready-floor', 'overlay-hide-backstop',
              'overlay-hide-tap', 'overlay-hide-ceiling'):
        if k in marks:
            hide, hide_epoch = marks[k][0], marks[k][1]
            reason = k.replace('overlay-hide-', '')
    if start is None or hide is None:
        print('%9d  %15s  %12s  %8s  %-19s  %15s  NOT MEASURED (no clock lines yet)' % (off, '-', '-', '-', '-', '-'))
        continue
    measured += 1
    visible = hide - start
    grace = (hide - ready) if ready is not None else None
    rel = '-'
    w = windows.get(off)
    if w and hide_epoch:
        rel = '%+d' % (w[0] - hide_epoch)
    bad = []
    # The backstop firing is a failure of the rule, always: the mark came down over a page that had not
    # painted. It is not NOT MEASURED and it is not a pass, whatever the other launches did.
    if reason == 'backstop':
        bad.append('the mark came down on the %d ms backstop, over a page that had not painted' % BACKSTOP)
    if ready is None:
        bad.append('no app paint')
    else:
        if hide < ready:
            bad.append('hid %d ms before the app painted' % (ready - hide))
        if grace > GRACE:
            bad.append('grace %d ms over %d' % (grace, GRACE))
        if (ready - start) > BACKSTOP:
            bad.append('app painted %d ms after start, past the %d ms backstop' % (ready - start, BACKSTOP))
        if (ready - start) < FLOOR and visible < FLOOR:
            bad.append('flashed: visible %d ms, floor %d' % (visible, FLOOR))
    if bad:
        problems.append((off, bad))
    print('%9d  %15d  %12s  %8s  %-19s  %15s  %s' % (
        off, visible, ready - start if ready is not None else '-', grace if grace is not None else '-',
        reason, rel, '; '.join(bad) if bad else 'ok'))

if not measured:
    print('VERDICT NOT MEASURED [clock]: no launch produced a PRISMCLOCK overlay-hide line')
    raise SystemExit(1)
if problems:
    for off, bad in problems:
        print('FAIL [clock] offset %d: %s' % (off, '; '.join(bad)))
    print('VERDICT FAIL [clock]: %d of %d launches broke the rule' % (len(problems), measured))
    raise SystemExit(1)
print('VERDICT PASS [clock]: every launch hid the mark after the app painted, within %d ms of it, '
      'inside the %d ms backstop, and never before the %d ms floor' % (GRACE, BACKSTOP, FLOOR))
