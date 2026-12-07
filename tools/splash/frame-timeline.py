#!/usr/bin/env python3
"""Turn a recording's per-frame stats into a handover timeline.

Input: a directory holding f%05d.png frames, times.txt (one timestamp per
frame, in order) and stats.txt ("<file> <stddev> <mean>" per line).

A frame whose standard deviation is near zero is a fill: either the system's
native starting window or a blank frame. The timeline says where the starting
window ends, where the first painted frame lands, whether a run of flat frames
sits between them, and how long the handover takes.
"""
import glob
import os
import sys

FLAT = 0.02
MOVE = 0.02


def main():
    d, name, out = sys.argv[1], sys.argv[2], sys.argv[3]
    times = []
    tpath = os.path.join(d, "times.txt")
    if os.path.exists(tpath):
        times = [float(x) for x in open(tpath).read().split() if x.strip()]
    frames = sorted(glob.glob(os.path.join(d, "f*.png")))
    stats = {}
    spath = os.path.join(d, "stats.txt")
    if os.path.exists(spath):
        for line in open(spath):
            p = line.split()
            if len(p) >= 3:
                stats[p[0]] = (float(p[1]), float(p[2]))
    rows = []
    for i, f in enumerate(frames):
        st = stats.get(os.path.basename(f))
        if not st:
            continue
        t = times[i] if i < len(times) else 0.0
        rows.append((i, t, st[0], st[1]))  # index, time, stddev, mean
    if not rows:
        print("  %s: no per-frame stats" % name)
        return 1

    init = rows[0][3]
    launch = next((i for i, r in enumerate(rows) if abs(r[3] - init) > MOVE), 0)
    i = launch
    start_level = rows[i][3]
    while i < len(rows) and rows[i][2] < FLAT and abs(rows[i][3] - start_level) <= MOVE:
        i += 1
    start_end = i
    first_paint = start_end if start_end < len(rows) else None

    j = first_paint or 0
    blank_start = None
    while j < len(rows) and rows[j][2] < FLAT:
        if blank_start is None:
            blank_start = j
        j += 1
    blank_end = j
    content = j if j < len(rows) else None

    def t(i):
        return "%.3fs" % rows[i][1] if i is not None and i < len(rows) else "n/a"

    lines = ["app: %s" % name, "frames read: %d" % len(rows)]
    lines.append("launch begins at frame %d (%s), mean %.3f" % (launch, t(launch), rows[launch][3]))
    lines.append("native starting window: frames %d..%d, flat at mean %.3f, %s -> %s"
                 % (launch, start_end - 1, start_level, t(launch), t(start_end)))
    lines.append("first non-starting-window frame: %s (%s)" % (first_paint, t(first_paint)))
    if blank_start is not None and content is not None and blank_end > blank_start:
        lines.append("BLANK GAP: frames %d..%d uniform for %.3fs before content"
                     % (blank_start, blank_end - 1, rows[blank_end - 1][1] - rows[blank_start][1]))
    else:
        lines.append("blank gap: none - the first frame after the starting window already carries content")
    lines.append("first content frame: %s (%s)" % (content, t(content)))
    if content is not None:
        lines.append("starting window -> content: %.3fs" % (rows[content][1] - rows[launch][1]))

    text = "\n".join(lines) + "\n"
    open(os.path.join(out, "%s-summary.txt" % name), "w").write(text)
    print("\n".join("  " + x for x in lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
