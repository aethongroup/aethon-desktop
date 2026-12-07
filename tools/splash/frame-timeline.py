#!/usr/bin/env python3
"""Turn a cold-start recording into a handover timeline.

Reads a raw grayscale video dump (ffmpeg -f rawvideo -pix_fmt gray) plus the
container's per-frame timestamps, and computes each frame's mean and standard
deviation directly from the pixels. No image files, no ImageMagick, and no
dependence on the container's timestamps being monotonic - screenrecord writes
duplicate timestamps, which is what made the image2 muxer drop every frame.

A frame whose standard deviation is near zero is a fill: the system's native
starting window, or a blank frame. The timeline reports where the starting
window ends, where the first painted frame lands, whether a run of flat frames
sits between them and for how long, and the handover time.
"""
import os
import statistics
import sys

FLAT = 8.0      # standard deviation, in 0-255 luma
MOVE = 6.0      # a change of mean this large is a different screen


def main():
    d, name, out, size = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
    w, h = (int(x) for x in size.lower().split("x"))
    frame_bytes = w * h
    raw_path = os.path.join(d, "raw.gray")
    if not os.path.exists(raw_path) or os.path.getsize(raw_path) < frame_bytes:
        print("  %s: no decoded frames" % name)
        return 1
    blob = open(raw_path, "rb").read()
    n = len(blob) // frame_bytes

    times = []
    tpath = os.path.join(d, "times.txt")
    if os.path.exists(tpath):
        times = [float(x) for x in open(tpath).read().split() if x.strip()]

    rows = []
    for i in range(n):
        chunk = blob[i * frame_bytes:(i + 1) * frame_bytes]
        mean = sum(chunk) / frame_bytes
        var = sum((b - mean) ** 2 for b in chunk) / frame_bytes
        t = times[i] if i < len(times) else float(i)
        rows.append((i, t, var ** 0.5, mean))

    # Segment the recording into runs of flat and painted frames. The starting
    # window is the longest flat run: that is the system's splash, and the
    # handover question is what sits between its end and the first sustained
    # painted frame.
    runs = []
    for r in rows:
        flat = r[2] < FLAT
        if runs and runs[-1][0] == flat:
            runs[-1][2] = r[0]
        else:
            runs.append([flat, r[0], r[0]])
    flat_runs = [x for x in runs if x[0]]
    if not flat_runs:
        L = ["app: %s" % name, "frames read: %d (%dx%d)" % (n, w, h),
             "no flat run at all: the recording never shows a starting window"]
        open(os.path.join(out, "%s-summary.txt" % name), "w").write("\n".join(L) + "\n")
        print("\n".join("  " + x for x in L))
        return 0
    splash = max(flat_runs, key=lambda x: rows[x[2]][1] - rows[x[1]][1])
    splash_start, splash_end = splash[1], splash[2]
    level = statistics.mean(rows[i][3] for i in range(splash_start, splash_end + 1))
    content = None
    for x in runs:
        if x[1] <= splash_end:
            continue
        if not x[0]:
            content = x[1]
            break
    gap_frames = [i for i in range(splash_end + 1, (content if content is not None else len(rows)))
                  if rows[i][2] < FLAT]

    def t(i):
        return "%.3fs" % rows[i][1] if i is not None and i < len(rows) else "n/a"

    L = ["app: %s" % name, "frames read: %d (%dx%d)" % (n, w, h)]
    L.append("native starting window: frames %d..%d, %.3fs long, flat at mean %.1f, %s -> %s"
             % (splash_start, splash_end, rows[splash_end][1] - rows[splash_start][1], level,
                t(splash_start), t(splash_end)))
    L.append("first painted frame after it: %s (%s)" % (content, t(content)))
    if gap_frames:
        L.append("BLANK GAP: %d flat frame(s) between the starting window and content, %s -> %s (%.3fs)"
                 % (len(gap_frames), t(gap_frames[0]), t(gap_frames[-1]),
                    rows[gap_frames[-1]][1] - rows[gap_frames[0]][1]))
    else:
        L.append("blank gap: none - the first frame after the starting window already carries content")
    if content is not None:
        L.append("starting window -> content: %.3fs" % (rows[content][1] - rows[splash_start][1]))

    text = "\n".join(L) + "\n"
    open(os.path.join(out, "%s-summary.txt" % name), "w").write(text)
    print("\n".join("  " + x for x in L))
    return 0


if __name__ == "__main__":
    sys.exit(main())
