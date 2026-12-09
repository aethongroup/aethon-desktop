#!/usr/bin/env python3
"""Find the panel's Start button on a raw screencap, without uiautomator.

The gate has to tap LUCID's Start button, and every way of asking where it is costs something: a
uiautomator dump connects a UiAutomation, and this whole investigation exists because a reader that
interferes with the thing under test is worse than no reader at all. A guessed coordinate is the other
failure mode - three passes in a row tapped a spot where the button was not, because the panel's own
status line moves it up and down.

So the button is found by its colour. It is the only large filled violet rectangle on the panel, the
brand colour, and nothing else on that screen is that shape. The input is `adb exec-out screencap`
without -p, which is a 12-byte header (width, height, format as little-endian uint32) followed by
width*height*4 bytes of RGBA. Standard library only: this runs on a bare CI runner.

Prints "x y width height" for the largest violet band, or nothing and exits 1.
"""
import struct
import sys

# LUCID's accent, wide enough for the pressed and unpressed states and for the theme's own shading.
R_MIN, R_MAX = 80, 170
G_MIN, G_MAX = 50, 140
B_MIN = 190


def main(path):
    with open(path, "rb") as f:
        data = f.read()
    if len(data) < 16:
        return 1
    w, h, fmt = struct.unpack("<III", data[:12])
    if w < 200 or h < 200 or w > 4000 or h > 4000:
        return 1
    stride = w * 4
    start = 12
    if len(data) < start + stride * h:
        # Some builds pad the header; find the first row that fits the expected size.
        start = len(data) - stride * h
        if start < 12:
            return 1
    bands = []
    for y in range(h):
        row = data[start + y * stride: start + (y + 1) * stride]
        count = 0
        first = -1
        last = -1
        for x in range(0, w, 2):
            i = x * 4
            r, g, b = row[i], row[i + 1], row[i + 2]
            if R_MIN <= r <= R_MAX and G_MIN <= g <= G_MAX and b >= B_MIN:
                count += 1
                if first < 0:
                    first = x
                last = x
        if count > (w // 2) * 0.5:  # more than half the sampled pixels on this row are accent
            bands.append((y, first, last))
    if not bands:
        return 1
    # The tallest run of consecutive rows is the button.
    best = None
    run = [bands[0]]
    for prev, cur in zip(bands, bands[1:]):
        if cur[0] == prev[0] + 1:
            run.append(cur)
        else:
            if best is None or len(run) > len(best):
                best = run
            run = [cur]
    if best is None or len(run) > len(best):
        best = run
    top = best[0][0]
    bottom = best[-1][0]
    left = min(b[1] for b in best)
    right = max(b[2] for b in best)
    height = bottom - top
    width = right - left
    # A button, not a stripe: the panel's own accent bar and any focus ring are far too short.
    if height < 60 or height > 320 or width < w // 2:
        return 1
    print("%d %d %d %d" % ((left + right) // 2, (top + bottom) // 2, width, height))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
