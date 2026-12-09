#!/usr/bin/env python3
"""The sampling rate the cold-start strip actually achieved, in ms per frame, from its own stamps.

ts.txt holds one line per captured frame: the frame number, the device uptime before the screencap and
the uptime after it (older runs wrote two fields). The rate is the span over the frame count, which is
the only honest way to say whether the strip could resolve a launch at all.
"""
import os
import sys

d = sys.argv[1] if len(sys.argv) > 1 else '/tmp/frames'
p = os.path.join(d, 'ts.txt')
if not os.path.exists(p):
    sys.exit(0)
# A line that does not begin with a frame number is not a frame. The loop's own clock lives in
# u0.txt for that reason, but this reads defensively either way.
rows = [l.split() for l in open(p) if l.strip() and l.split()[0].isdigit()]
if len(rows) < 2:
    sys.exit(0)


def ms(t):
    # coldframes.sh writes milliseconds since the loop started; capture.sh's marks mode does the same.
    # An older stamp wrote HH:MM:SS.uptime, so both shapes are read.
    if ':' in t:
        h, m, x = t.split(':')
        return (int(h) * 3600 + int(m) * 60 + float(x)) * 1000.0
    return float(t)


try:
    # field 1 is the uptime before the first screencap, field 2 the uptime after the last one; any
    # further fields are the focused window and are not numbers.
    first = ms(rows[0][1])
    last = ms(rows[-1][2] if len(rows[-1]) > 2 else rows[-1][1])
    span = last - first
    if span <= 0:
        sys.exit(0)
    print(round(span / (len(rows) - 1)))
except Exception:
    sys.exit(0)
