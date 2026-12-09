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
rows = [l.split() for l in open(p) if l.strip()]
if len(rows) < 2:
    sys.exit(0)


def secs(t):
    h, m, x = t.split(':')
    return int(h) * 3600 + int(m) * 60 + float(x)


try:
    first = secs(rows[0][1])
    last = secs(rows[-1][-1])
    print(round((last - first) * 1000 / (len(rows) - 1)))
except Exception:
    sys.exit(0)
