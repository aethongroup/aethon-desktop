#!/usr/bin/env python3
"""Is the composer on screen? The readiness question, answered from the app's own rect.

The opening screen is a dark page with an orb, and the orb passes any "did pixels arrive" test: it is
129 KB at 412 and 28 KB at 360. So readiness here is not about bytes. The composer's rect is recorded
per width (composer-rect.json, read out of the app's DOM by the QA probe), and this counts how many
samples inside that rect are lit. On the opening screen the rect is empty black (0.0% of samples lit at
412 and at 360); on the home screen the field's border, text and send button light 18.7% of it at 412
and 28.6% at 360. Three percent separates those with room to spare in both directions.

Reads a raw screencap (`adb exec-out screencap`, 12-byte header then RGBA_8888) so it needs nothing but
the standard library on the runner. Prints the percentage lit, or 0 when the frame or the rect cannot be
read - an unreadable frame must never read as "the composer is there".

Usage: composer-present.py frame.raw composer-rect.json <css-width> <density>
"""
import json
import struct
import sys


def rect_for(path, css_width):
    rects = json.load(open(path, encoding="utf-8"))
    best = None
    for key, value in rects.items():
        if not key.isdigit():
            continue
        # The probe reports innerWidth rounded, the device reports wm size floored: 412 can meet 411.
        if abs(int(key) - css_width) <= 2:
            best = value
            break
    return best


def main():
    frame, rect_path, css_width, density = sys.argv[1], sys.argv[2], int(sys.argv[3]), float(sys.argv[4] or 160)
    rect = rect_for(rect_path, css_width)
    if not rect:
        print(0)
        return
    try:
        data = open(frame, "rb").read()
    except OSError:
        print(0)
        return
    if len(data) < 64:
        print(0)
        return
    w, h, _fmt = struct.unpack("<III", data[:12])
    body = data[12:]
    if len(body) < w * h * 4:  # some images carry a 16-byte header
        w, h, _fmt = struct.unpack("<III", data[:12])
        body = data[16:]
    if len(body) < w * h * 4 or w <= 0 or h <= 0:
        print(0)
        return
    dpr = density / 160.0
    y0, y1 = int(rect["top"] * dpr), int(rect["bottom"] * dpr)
    # The field itself is inset from the bar; sample the whole recorded width rather than guess an inset.
    x0, x1 = int(w * 0.06), int(w * 0.94)
    y0, y1 = max(0, y0), min(h, y1)
    lit = total = 0
    stride = w * 4
    for y in range(y0, y1, 4):
        row = y * stride
        for x in range(x0, x1, 8):
            i = row + x * 4
            if i + 3 > len(body):
                continue
            total += 1
            if (body[i] + body[i + 1] + body[i + 2]) / 3 > 60:
                lit += 1
    print(f"{100.0 * lit / total:.1f}" if total else 0)


if __name__ == "__main__":
    main()
