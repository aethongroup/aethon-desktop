#!/usr/bin/env python3
"""What changed inside one box of the screen, read from raw pixels and from nothing else.

    adb exec-out screencap > out/a.raw          # raw: w, h, format, then RGBA_8888
    adb exec-out screencap > out/b.raw
    python3 tools/android/ink.py diff --box 20,562,700,663 --min 100 out/a.raw out/b.raw

Why this exists: on this panel uiautomator never returns the app's window - run 52036902317 spent twenty seconds
dumping and every dump came from package com.android.launcher3 while the app was the focused, resumed activity and
the entry form was on the screen. A read-back that depends on that tree is a read-back that cannot run here. The
pixels are what the person sees, and screencap's raw stream is stdlib-parseable, so the field's own ink is the
evidence: the placeholder gone and the typed name in its place changes hundreds of pixels inside the box, and a tap
that missed changes none of them.

Exit 0 when at least --min pixels inside the box changed, 1 when fewer did (and it prints the number), 3 when a
frame cannot be read at all - a frame that is not a frame is not a measurement.
"""
import sys


def load(path):
    with open(path, "rb") as f:
        b = f.read()
    if len(b) < 12:
        raise ValueError("%s is %d bytes, too short for a screencap header" % (path, len(b)))
    w = int.from_bytes(b[0:4], "little")
    h = int.from_bytes(b[4:8], "little")
    fmt = int.from_bytes(b[8:12], "little")
    for header in (12, 16):
        if len(b) - header == w * h * 4:
            return w, h, fmt, header, b
    raise ValueError("%s: header says %dx%d (format %d) but the file is %d bytes, which is not w*h*4 plus 12 or 16"
                     % (path, w, h, fmt, len(b)))


def box(argv):
    spec = argv[argv.index("--box") + 1]
    x1, y1, x2, y2 = (int(v) for v in spec.split(","))
    return x1, y1, x2, y2


def pixel(b, header, w, x, y):
    i = header + (y * w + x) * 4
    return b[i], b[i + 1], b[i + 2]


def diff(argv):
    x1, y1, x2, y2 = box(argv)
    mn = int(argv[argv.index("--min") + 1]) if "--min" in argv else 100
    paths = [a for a in argv if a.endswith(".raw")]
    if len(paths) != 2:
        print("usage: ink.py diff --box x1,y1,x2,y2 [--min N] before.raw after.raw", file=sys.stderr)
        return 2
    try:
        wa, ha, fa, haa, ba = load(paths[0])
        wb, hb, fb, hab, bb = load(paths[1])
    except Exception as e:
        print("COULD-NOT-RUN: a frame could not be read (%s), so what changed inside the box was not measured" % (e,))
        return 3
    if (wa, ha) != (wb, hb):
        print("COULD-NOT-RUN: the two frames are %dx%d and %dx%d, so nothing inside a fixed box can be compared"
              % (wa, ha, wb, hb))
        return 3
    x2 = min(x2, wa - 1)
    y2 = min(y2, hb - 1)
    changed = 0
    total = 0
    for y in range(max(0, y1), y2 + 1):
        for x in range(max(0, x1), x2 + 1):
            total += 1
            a = pixel(ba, haa, wa, x, y)
            c = pixel(bb, hab, wb, x, y)
            if abs(a[0] - c[0]) + abs(a[1] - c[1]) + abs(a[2] - c[2]) > 24:
                changed += 1
    print("ink: %d of %d pixel(s) inside %d,%d,%d,%d changed (the bar is %d)"
          % (changed, total, x1, y1, x2, y2, mn))
    return 0 if changed >= mn else 1


def band(argv):
    """How much ink is drawn inside a box, against the box's own most common colour.

    The question it answers is "is anything there at all": the destination bar is 64 CSS px pinned to the bottom of
    this app, and in two frames of the room that band is flat dark. A count of pixels that differ from the band's own
    modal colour says whether a bar is drawn in it, without needing a person to look.
    """
    x1, y1, x2, y2 = box(argv)
    mn = int(argv[argv.index("--min") + 1]) if "--min" in argv else 200
    paths = [a for a in argv if a.endswith(".raw")]
    if len(paths) != 1:
        print("usage: ink.py band --box x1,y1,x2,y2 [--min N] frame.raw", file=sys.stderr)
        return 2
    try:
        w, h, f, hd, b = load(paths[0])
    except Exception as e:
        print("COULD-NOT-RUN: a frame could not be read (%s), so whether anything is drawn in the band was not measured" % (e,))
        return 3
    x2 = min(x2, w - 1)
    y2 = min(y2, h - 1)
    counts = {}
    for y in range(max(0, y1), y2 + 1):
        for x in range(max(0, x1), x2 + 1):
            c = pixel(b, hd, w, x, y)
            counts[c] = counts.get(c, 0) + 1
    if not counts:
        print("COULD-NOT-RUN: the box %d,%d,%d,%d is outside the frame" % (x1, y1, x2, y2))
        return 3
    modal = max(counts, key=counts.get)
    ink = 0
    for c, n in counts.items():
        if abs(c[0] - modal[0]) + abs(c[1] - modal[1]) + abs(c[2] - modal[2]) > 24:
            ink += n
    print("band: %d pixel(s) inside %d,%d,%d,%d differ from the band's own colour %s, out of %d (the bar is %d)"
          % (ink, x1, y1, x2, y2, modal, (x2 - x1 + 1) * (y2 - y1 + 1), mn))
    # A TOTAL IS NOT A LOCATION. Run 15's band read said "something is drawn" about 3346 pixels that were all in the
    # top forty rows - the shadow of the card above the band - and below them the band was one flat colour. A count
    # that cannot say where the ink is will call a shadow a bar again, so the same pass prints the count per slice.
    for y0 in range(max(0, y1), y2 + 1, 40):
        y1s = y0
        y2s = min(y0 + 39, y2)
        c = 0
        for yy in range(y1s, y2s + 1):
            for xx in range(max(0, x1), x2 + 1):
                px = pixel(b, hd, w, xx, yy)
                if abs(px[0] - modal[0]) + abs(px[1] - modal[1]) + abs(px[2] - modal[2]) > 24:
                    c += 1
        print("  rows %d..%d: %d" % (y1s, y2s, c))
    return 0 if ink >= mn else 1


def selftest():
    """The planted cases: a box that changed, a box that did not, and a file that is not a frame at all. Runs with
    no device - it writes its own raw frames - so the instrument that replaces the tree can be proved where the tree
    cannot be read."""
    import struct
    import tempfile
    d = tempfile.mkdtemp(prefix="ink-selftest-")
    w, h = 200, 300

    def write(path, fill, box=None):
        px = bytearray()
        for y in range(h):
            for x in range(w):
                c = fill
                if box and box[0] <= x < box[2] and box[1] <= y < box[3]:
                    c = (230, 230, 210)
                px += bytes((c[0], c[1], c[2], 255))
        with open(path, "wb") as f:
            f.write(struct.pack("<III", w, h, 1) + bytes(px))

    a = d + "/a.raw"
    b = d + "/b.raw"
    c = d + "/c.raw"
    write(a, (20, 20, 24))
    write(b, (20, 20, 24), box=(10, 20, 190, 60))
    write(c, (20, 20, 24))
    with open(d + "/short.raw", "wb") as f:
        f.write(b"\x01\x02")
    cases = [
        ("a box that changed is a change", diff(["diff", "--box", "0,20,199,60", "--min", "100", a, b]), 0),
        ("a box that did not change is not", diff(["diff", "--box", "0,100,199,140", "--min", "100", a, c]), 1),
        ("a file that is not a frame is COULD-NOT-RUN", diff(["diff", "--box", "0,0,10,10", d + "/short.raw", a]), 3),
        ("frames of different sizes are COULD-NOT-RUN", diff(["diff", "--box", "0,0,10,10", a, short_frame(d, w, h)]), 3),
        ("a band with something drawn in it has ink", band(["band", "--box", "10,20,190,60", "--min", "200", b]), 0),
        ("a flat band has none", band(["band", "--box", "10,100,190,140", "--min", "200", a]), 1),
    ]
    bad = 0
    for name, got, want in cases:
        if got != want:
            bad += 1
            print("FAIL ink selftest: %s -> wanted exit %d, got %d" % (name, want, got))
        else:
            print("ok   ink selftest: %s" % name)
    print("CASES RUN: %d" % len(cases))
    if bad:
        print("FAIL: ink self-test: %d of %d cases did not behave" % (bad, len(cases)))
        return 1
    print("PASS: ink self-test")
    return 0


def short_frame(d, w, h):
    import struct
    path = d + "/small.raw"
    with open(path, "wb") as f:
        f.write(struct.pack("<III", w // 2, h, 1) + bytes((w // 2) * h * 4))
    return path


def main():
    argv = sys.argv[1:]
    if "--selftest" in argv:
        return selftest()
    if not argv:
        print(__doc__.strip().splitlines()[0], file=sys.stderr)
        return 2
    if argv[0] == "diff":
        return diff(argv)
    if argv[0] == "band":
        return band(argv)
    print("usage: ink.py diff --box x1,y1,x2,y2 [--min N] before.raw after.raw", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
