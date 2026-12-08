#!/usr/bin/env python3
"""Cut the frames at 0, 120 and 300 ms after the launch surface appears, from the recording itself.

The anchor is the recording's own content, not a clock: the home screen is stable at the start, so the
first frame that differs from frame 0 by more than THRESH is the launch surface appearing. Every cut is
labelled with the offset it actually landed on at the recording's frame rate.

usage: opening-ms-cut.py <out dir> <fps>
exit: 0 measured, 3 not measured (too few frames, or nothing changed in the recording)
"""
import glob
import os
import shutil
import subprocess
import sys

THRESH = 8.0        # mean absolute difference, 0-255, on a 48x85 grey frame
W, H = 48, 85
CUTS = (0, 120, 300)
STRIP_MS = 2000     # how far past the launch the strip runs
STRIP_STEP = 2      # every other frame: a strip an eye can read, not a flipbook


def main() -> int:
    out = sys.argv[1]
    fps = float(sys.argv[2])
    if fps <= 0:
        print("  NOT MEASURED: the recording reports %r frames per second" % fps)
        return 3
    allf = sorted(glob.glob(os.path.join(out, "all", "f*.png")))
    if len(allf) < 20:
        print("  NOT MEASURED: %d frames came out of the recording, too few to find a launch" % len(allf))
        return 3

    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", "/tmp/open.mp4",
         "-vf", "scale=%d:%d,format=gray" % (W, H), "-f", "rawvideo", "-"],
        capture_output=True,
    )
    buf = raw.stdout
    n = len(buf) // (W * H)
    print("  grey frames: %d" % n)
    if n < 20:
        print("  NOT MEASURED: the recording could not be decoded into frames")
        return 3

    def frame(i):
        return buf[i * W * H:(i + 1) * W * H]

    base = frame(0)

    def diff(i):
        a, b = base, frame(i)
        return sum(abs(x - y) for x, y in zip(a, b)) / float(W * H)

    series = [diff(i) for i in range(min(n, 60))]
    print("  diff vs frame 0: " + " ".join("%.1f" % d for d in series[:40]))

    t0 = next((i for i in range(1, n) if series[i] > THRESH), None)
    if t0 is None:
        t0 = next((i for i in range(1, n) if diff(i) > THRESH), None)
    if t0 is None:
        print("  NOT MEASURED: nothing in the recording differs from the first frame, so no launch was found")
        return 3
    print("  launch surface first appears at video frame %d (t=0), %d ms into the recording"
          % (t0, round(t0 / fps * 1000)))

    lines = []
    for ms in CUTS:
        idx = min(t0 + int(round(ms / 1000.0 * fps)), len(allf) - 1)
        actual = (idx - t0) / fps * 1000.0
        name = "t%03d.png" % ms
        shutil.copyfile(allf[idx], os.path.join(out, name))
        print("  %-9s video frame %d, %.0f ms after the launch surface (asked for %d)"
              % (name, idx, actual, ms))
        lines.append("%s asked %d ms landed %.0f ms" % (name, ms, actual))

    lo = max(0, t0 - 3)
    hi = min(len(allf), t0 + int(round(STRIP_MS / 1000.0 * fps)))
    for i in range(lo, hi, STRIP_STEP):
        shutil.copyfile(allf[i], os.path.join(out, "strip", "s%05d_%+dms.png" % (i, round((i - t0) / fps * 1000))))
    strip = glob.glob(os.path.join(out, "strip", "*.png"))
    print("  strip: %d frames, %d ms to %d ms after the launch surface"
          % (len(strip), round((lo - t0) / fps * 1000), round((hi - 1 - t0) / fps * 1000)))
    print("TRIPLE " + "; ".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
