#!/usr/bin/env python3
"""Measures whether a held press actually changed the button's face.

Why this exists: "the button was held down when the frame was taken" is a claim about a gesture, and a
claim about a gesture is exactly the kind of thing a harness can make without doing. This reads the two
frames the gesture produced and reports what changed inside the button's own rectangle, so a press that
never landed reads as unchanged rather than as a photograph of a pressed button.

The frames are `adb exec-out screencap` output (raw RGBA), not PNG: no image library is needed on the
runner, and a screenshot that has been through a decoder is a screenshot with somewhere to hide.

Usage:
  button-frame.py bounds <ui-dump.xml> [label...]
      prints "x1 y1 x2 y2 label" for the first node whose text is one of the labels (default: the
      primary button's own two labels), or "0 0 0 0 none" when the screen carries none of them
  button-frame.py <rest.raw> <down.raw> <x1> <y1> <x2> <y2>

Prints, one per line:
  CHANGED <fraction>          fraction of pixels in the rectangle that differ at all
  DARKENED <rest> <down>      mean relative luminance of the rectangle in each frame
  SIZE <w>x<h> <format>
Exit 0 = both frames read, 2 = a frame could not be read (which is NOT the same as "no change").
"""
import struct
import sys


def read_raw(path):
    with open(path, "rb") as f:
        blob = f.read()
    if len(blob) < 16:
        raise ValueError("%s is %d bytes, too short to be a screencap" % (path, len(blob)))
    w, h, fmt = struct.unpack("<III", blob[:12])
    for header in (12, 16):
        if len(blob) - header >= w * h * 4:
            return w, h, fmt, blob[header:header + w * h * 4]
    raise ValueError("%s says %dx%d but carries %d bytes of pixels" % (path, w, h, len(blob) - 12))


def box(w, h, x1, y1, x2, y2):
    x1 = max(0, min(w, x1))
    y1 = max(0, min(h, y1))
    x2 = max(0, min(w, x2))
    y2 = max(0, min(h, y2))
    if x2 <= x1 or y2 <= y1:
        raise ValueError("the rectangle [%d,%d][%d,%d] is empty inside a %dx%d frame" % (x1, y1, x2, y2, w, h))
    return x1, y1, x2, y2


def luminance(px):
    def ch(v):
        v = v / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * ch(px[0]) + 0.7152 * ch(px[1]) + 0.0722 * ch(px[2])


def bounds(xml_path, labels):
    import re
    try:
        s = open(xml_path, encoding="utf-8", errors="replace").read()
    except OSError:
        print("0 0 0 0 nodump")
        return 2
    for want in labels:
        for m in re.finditer(r"<node\b[^>]*>", s):
            tag = m.group(0)
            t = re.search(r'text="([^"]*)"', tag)
            b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
            if t and b and t.group(1).strip() == want:
                print("%s %s %s %s %s" % (b.group(1), b.group(2), b.group(3), b.group(4), want))
                return 0
    print("0 0 0 0 none")
    return 1


def main(argv):
    if len(argv) >= 3 and argv[1] == "bounds":
        labels = argv[3:] or ["Get formats", "هات الصيغ"]
        return bounds(argv[2], labels)
    if len(argv) != 7:
        print("usage: button-frame.py <rest.raw> <down.raw> <x1> <y1> <x2> <y2>", file=sys.stderr)
        return 2
    rest_path, down_path = argv[1], argv[2]
    coords = [int(v) for v in argv[3:7]]
    try:
        rw, rh, rf, rpx = read_raw(rest_path)
        dw, dh, df, dpx = read_raw(down_path)
    except (OSError, ValueError) as e:
        print("COULD-NOT-MEASURE %s" % e)
        return 2
    if (rw, rh) != (dw, dh):
        print("COULD-NOT-MEASURE the two frames are different sizes: %dx%d and %dx%d" % (rw, rh, dw, dh))
        return 2
    try:
        x1, y1, x2, y2 = box(rw, rh, *coords)
    except ValueError as e:
        print("COULD-NOT-MEASURE %s" % e)
        return 2

    changed = 0
    total = 0
    rsum = 0.0
    dsum = 0.0
    for y in range(y1, y2):
        row = y * rw
        for x in range(x1, x2):
            i = (row + x) * 4
            a = rpx[i:i + 3]
            b = dpx[i:i + 3]
            total += 1
            if a != b:
                changed += 1
            rsum += luminance(a)
            dsum += luminance(b)
    if total == 0:
        print("COULD-NOT-MEASURE the rectangle carried no pixels")
        return 2
    print("SIZE %dx%d format %d" % (rw, rh, rf))
    print("CHANGED %.4f" % (changed / float(total)))
    print("DARKENED %.4f %.4f" % (rsum / total, dsum / total))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
