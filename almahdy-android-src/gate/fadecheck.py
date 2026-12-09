#!/usr/bin/env python3
"""Judge the event-triggered burst that photographs the app's opening cover fade.

The question is narrow: when the app hands the screen over from its own cover to the page, does the
cover fade or is it cut? It cannot be answered from the pictures, and that is worth writing down
because it looks like it can. During a fade the frame is the page, already painted, with a
semi-transparent cover over it, so trimming a frame down to "the ink that is not the fill colour"
measures the page's own header and edges: on real frames from run 48286513165 that came back as
310 dp and 317 dp of ink against an 83 dp mark. A check that reads the picture cannot tell "the
cover is over the page" from "the page has dark pixels there".

What can be answered exactly is arithmetic on one clock. The app logs the fade's start and end in
SystemClock.elapsedRealtime milliseconds; the burst stamps each frame's screencap with the device's
/proc/uptime in milliseconds, taken before and after the capture. Both count from boot and both
include suspend, so they are comparable, and a frame whose capture began inside [start, end] proves
the cover was on screen at that moment. The app's uptimeMillis, which its firstframe and pagepaint
numbers use, stops during deep sleep: it is a different clock and is not compared here.

Exit: 0 a frame's capture began inside a fade that lasted longer than 0 ms.
      1 the fade lasted 0 ms or less on the app's own clock - the hand-over is a cut again.
      2 the fade existed but no frame's capture began inside it: the instrument could not reach it.
      3 the app never logged both ends of the fade: nothing to time.
"""
import os
import re
import sys

DENSITY = float(os.environ.get('FRAME_DENSITY', '2.625'))
LOG = os.environ.get('FADE_LOG', '/tmp/almahdy-fade-log.txt')


def read_fade(path):
    """The app's own two lines, in elapsedRealtime ms."""
    start = end = None
    try:
        with open(path, errors='replace') as fh:
            for line in fh:
                m = re.search(r'\bat=(\d+)', line)
                if not m:
                    continue
                if 'cover fade starts' in line:
                    start = int(m.group(1))
                    end = None      # an end from an earlier launch is not this launch's end
                elif 'cover gone' in line and start is not None:
                    end = int(m.group(1))
    except OSError:
        pass
    return start, end


def read_frames(d):
    frames = []
    try:
        with open(os.path.join(d, 'ts.txt')) as fh:
            for line in fh:
                p = line.split()
                if len(p) == 3:
                    frames.append((int(p[0]), int(p[1]), int(p[2])))
    except OSError:
        pass
    return frames


def main():
    d = sys.argv[1] if len(sys.argv) > 1 else '/tmp/frames-fade-pull'
    frames = read_frames(d)
    start, end = read_fade(LOG)

    print('burst: %d frame(s) stamped with /proc/uptime ms since boot (includes suspend)' % len(frames))
    for i, ub, ua in frames:
        cost = ua - ub
        if start is None:
            print('  f%02d capture %d ms, began at %d ms' % (i, cost, ub))
        else:
            print('  f%02d capture %d ms, began %+d ms from the app\'s fade start, ended %+d ms'
                  % (i, cost, ub - start, ua - start))
    costs = [ua - ub for _, ub, ua in frames]
    if costs:
        print('burst: screencap costs %d-%d ms here, so a fade shorter than that can only be in the '
              'first frame of the burst, and only if its capture began inside the fade' % (min(costs), max(costs)))

    if start is None or end is None:
        print('NOT MEASURED: the app logged %s, so there is no fade window to time'
              % ('neither end' if start is None and end is None else 'only one end'))
        return 3

    span = end - start
    print('fade: starts %d, gone %d on clock=elapsedRealtime, span %d ms' % (start, end, span))
    # The gate asserts on these rather than parsing the sentences above: a run that measures the
    # fade's length has to be able to fail on it, and a sentence is not something a shell can compare.
    print('FADE_START_MS=%d' % start)
    print('FADE_GONE_MS=%d' % end)
    print('FADE_SPAN_MS=%d' % span)
    if frames:
        print('FADE_FIRST_OFFSET_MS=%d' % (frames[0][1] - start))
        print('FADE_FIRST_CAPTURE_MS=%d' % (frames[0][2] - frames[0][1]))
    if span <= 0:
        print('FAIL: the fade lasted %d ms on the app\'s own clock - a start and an end on the same '
              'millisecond is a cut, and this is the regression the burst exists to catch' % span)
        return 1

    inside = [i for i, ub, ua in frames if start <= ub <= end]
    if inside:
        i = inside[0]
        ub = [u for j, u, _ in frames if j == i][0]
        print('PASS: frame f%02d began its capture %d ms into a %d ms fade, so the cover was on '
              'screen then and is drawn, not cut' % (i, ub - start, span))
        return 0

    print('NOT MEASURED: the fade lasted %d ms and no frame of the burst began its capture inside '
          'it; the burst is slower than the fade, so whether the cover was visible is unproven '
          'rather than failed' % span)
    return 2


if __name__ == '__main__':
    sys.exit(main())
