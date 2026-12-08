#!/usr/bin/env python3
"""Cut the frames at 0, 120 and 300 ms after the launch surface appears, from the recording itself.

Two anchors were wrong before this one, and both looked plausible in the log:

  * "the first frame that changes" cut the app LEAVING to the launcher, because a force-stop exits to
    the home screen before the launch starts.
  * measuring the anchor on a second decode of the video put the cut one frame early: the PNG extraction
    and the raw grey decode disagreed by a frame, so t000 was the launcher and t120/t300 were the splash.

So the anchor is the app's own opening colour, measured on the very PNG files that get cut - one decode,
one index space, nothing to disagree with. Every cut is labelled with the offset it actually landed on at
the recording's frame rate.

usage: opening-ms-cut.py <out dir> <fps> [fill like #f4efe8]
exit: 0 measured, 3 not measured
"""
import glob
import os
import shutil
import subprocess
import sys

W, H = 48, 85
CUTS = (0, 120, 300)
STRIP_MS = 2000
STRIP_STEP = 1
FILL_TOLERANCE = 45      # per-channel distance from the fill, 0-255
CHANGE_THRESH = 60.0     # fallback when no fill is given


def mean_rgb(png):
    """Mean colour of one PNG, decoded by ffmpeg: the same pixels that get cut."""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", png, "-vf", "scale=%d:%d" % (W, H),
         "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
        capture_output=True,
    ).stdout
    n = len(raw) // 3
    if not n:
        return None
    return sum(raw[0::3]) / n, sum(raw[1::3]) / n, sum(raw[2::3]) / n


def main() -> int:
    out = sys.argv[1]
    fps = float(sys.argv[2])
    fill = sys.argv[3] if len(sys.argv) > 3 else ""
    if fps <= 0:
        print("  NOT MEASURED: the recording reports %r frames per second" % fps)
        return 3
    allf = sorted(glob.glob(os.path.join(out, "all", "f*.png")))
    if len(allf) < 20:
        print("  NOT MEASURED: %d frames came out of the recording, too few to find a launch" % len(allf))
        return 3

    means = [mean_rgb(p) for p in allf]
    print("  mean colour, first 40 frames: "
          + " ".join("%d,%d,%d" % tuple(round(c) for c in m) for m in means[:40] if m))

    t0 = None
    if fill:
        want = tuple(int(fill.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
        print("  looking for the opening fill %s (tolerance %d per channel)" % (fill, FILL_TOLERANCE))
        for i, m in enumerate(means):
            if m and max(abs(a - b) for a, b in zip(m, want)) < FILL_TOLERANCE:
                t0 = i
                break
        if t0 is None:
            print("  NOT MEASURED: no frame carries the app's opening fill, so the launch surface was never on screen")
            return 3
    else:
        base = means[0]
        for i in range(1, len(means)):
            if means[i] and max(abs(a - b) for a, b in zip(means[i], base)) > CHANGE_THRESH:
                t0 = i
                break
        if t0 is None:
            print("  NOT MEASURED: nothing in the recording differs from the first frame")
            return 3
    print("  launch surface first appears at video frame %d (t=0), %d ms into the recording, colour %d,%d,%d"
          % ((t0, round(t0 / fps * 1000)) + tuple(round(c) for c in means[t0])))

    lines = []
    for ms in CUTS:
        idx = min(t0 + int(round(ms / 1000.0 * fps)), len(allf) - 1)
        actual = (idx - t0) / fps * 1000.0
        name = "t%03d.png" % ms
        shutil.copyfile(allf[idx], os.path.join(out, name))
        m = means[idx]
        print("  %-9s video frame %d, %.0f ms after the launch surface (asked for %d), colour %d,%d,%d"
              % ((name, idx, actual, ms) + tuple(round(c) for c in m)))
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
