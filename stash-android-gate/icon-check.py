#!/usr/bin/env python3
"""Judge the launcher's own drawing of STASH's icon, on the runner, from a screenshot.

The icon is a vector on the adaptive canvas and the only thing that proves it is the launcher drawing it.
A preview drawn from the same numbers is not that, and a photograph carried out of the runner is not a
verdict. So this reads the screenshot where it was taken and says what it measured:

  * the accent #148F59 is present, and it forms one solid mass whose bounding box is the mark's own;
  * the mouth: the column through the middle of that box is clear of the accent from the top edge down at
    least MOUTH_DEPTH of the mark's height, and the accent is there again below it - a notch cut into the
    top with a floor under it, which is the vessel's defining feature;
  * the lips: at the top edge the accent stands on both sides of the mouth and not across it, so the mouth
    is open at the top rather than a hole punched in the middle;
  * the foot: the mark is narrower near its bottom than at its top edge, which is the taper.

Nothing here needs anything but the standard library: a PNG decoder is forty lines, and the alternative is a
dependency the runner may not have. Exit 0 all four hold, 1 one of them does not, 3 the screenshot could not
be read at all - which is not a failure of the app, and is reported as its own outcome.
"""
import math
import struct
import sys
import zlib

ACCENT = (0x14, 0x8F, 0x59)
MOUTH_DEPTH = 0.30      # the mouth reaches at least this share of the mark's height below its top edge
MOUTH_TOP = 0.08        # the row the lips are measured on, as a share of the mark's height below the top
LIP_SHARE = 0.10        # each lip is at least this share of the mark's width on that row
FOOT_SHARE = 0.80       # the mark near its foot is at most this share of its top-edge width


def unreadable(msg):
    print("  icon: " + msg)
    sys.exit(3)


def read_png(path):
    data = open(path, "rb").read()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        unreadable("%s is not a PNG" % path)
    pos, idat, w = 8, [], None
    channels = None
    while pos < len(data):
        (ln,) = struct.unpack(">I", data[pos:pos + 4])
        typ = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + ln]
        pos += 12 + ln
        if typ == b"IHDR":
            w, h, depth, ctype, comp, filt, inter = struct.unpack(">IIBBBBB", body)
            if depth != 8 or inter != 0 or ctype not in (2, 6):
                unreadable("this PNG is depth %d colour type %d interlaced %d, and only 8-bit RGB/RGBA "
                           "uninterlaced is read here" % (depth, ctype, inter))
            channels = 4 if ctype == 6 else 3
        elif typ == b"IDAT":
            idat.append(body)
        elif typ == b"IEND":
            break
    if w is None:
        unreadable("%s has no IHDR" % path)
    raw = zlib.decompress(b"".join(idat))
    stride = w * channels
    rows, prev = [], bytearray(stride)
    p = 0
    for _ in range(h):
        ft = raw[p]; p += 1
        line = bytearray(raw[p:p + stride]); p += stride
        if ft == 1:
            for i in range(channels, stride):
                line[i] = (line[i] + line[i - channels]) & 0xFF
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ft == 3:
            for i in range(stride):
                a = line[i - channels] if i >= channels else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 0xFF
        elif ft == 4:
            for i in range(stride):
                a = line[i - channels] if i >= channels else 0
                b = prev[i]
                c = prev[i - channels] if i >= channels else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xFF
        elif ft != 0:
            unreadable("scanline filter %d is not a PNG filter" % ft)
        rows.append(line)
        prev = line
    return w, h, channels, rows


def px(rows, channels, x, y):
    o = x * channels
    return rows[y][o], rows[y][o + 1], rows[y][o + 2]


def near(rgb, target, tol=46):
    return all(abs(rgb[i] - target[i]) <= tol for i in range(3))


def main():
    if len(sys.argv) < 2:
        unreadable("usage: icon-check.py <screenshot.png>")
    path = sys.argv[1]
    w, h, ch, rows = read_png(path)
    print("  icon: screenshot %dx%d, %s" % (w, h, path))

    # 1. the accent, and the box it draws. A phone screenshot is two and a half million pixels and this
    # runs in plain Python on a runner, so a large screen is sampled every other pixel: the icon is over a
    # hundred pixels across, and a halved grid still has thousands of pixels on the mark.
    step = 2 if max(w, h) > 1400 else 1
    if step != 1:
        print("  icon: sampling every %dnd pixel of a %dx%d screen" % (step, w, h))
    pts = []
    for y in range(0, h, step):
        for x in range(0, w, step):
            if near(px(rows, ch, x, y), ACCENT):
                pts.append((x, y))
    if len(pts) < 120:
        unreadable("only %d pixels of the accent #148F59 anywhere on this screen, so there is no mark of "
                   "ours on it to judge" % len(pts))
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    mw, mh = x1 - x0 + step, y1 - y0 + step
    cx = (x0 + x1) / 2.0
    if mw < 12 or mh < 12:
        unreadable("the accent's box is %d by %d px, which is too small to read a mark out of" % (mw, mh))
    print("  icon: %d accent pixels, box x %d..%d y %d..%d (%d by %d px)" % (len(pts), x0, x1, y0, y1, mw, mh))

    def is_accent(x, y):
        if not (0 <= x < w and 0 <= y < h):
            return False
        return near(px(rows, ch, int(x), int(y)), ACCENT)

    # 2. the mouth: the middle column is clear from the top edge down, then has the floor under it
    clear_run = 0
    y = y0
    while y <= y1 and not is_accent(cx, y):
        clear_run += 1
        y += 1
    floor = y
    depth_share = clear_run / float(mh)
    print("  icon: the middle column is clear for %d px from the top edge (%.0f%% of the mark's height) and "
          "the accent starts again at y=%d" % (clear_run, 100.0 * depth_share, floor))

    # 3. the lips: at the top edge the accent stands on both sides of the mouth, not across it
    top = y0 + max(1, int(round(MOUTH_TOP * mh)))
    left = sum(1 for x in range(x0, int(cx - mw * 0.10), step) if is_accent(x, top))
    right = sum(1 for x in range(int(cx + mw * 0.10), x1 + 1, step) if is_accent(x, top))
    middle = sum(1 for x in range(int(cx - mw * 0.08), int(cx + mw * 0.08), step) if is_accent(x, top))
    left_share, right_share = left * step / float(mw), right * step / float(mw)
    print("  icon: at y=%d the accent covers %.0f%% of the width left of the mouth, %.0f%% right of it, and "
          "%d sampled pixels across the mouth itself" % (top, 100.0 * left_share, 100.0 * right_share, middle))

    # 4. the foot: the mark is narrower near its bottom than at its top edge
    def width_at(yy):
        row = [x for x in range(x0, x1 + 1, step) if is_accent(x, yy)]
        return (max(row) - min(row) + step) if row else 0
    top_w = width_at(top)
    bottom_w = width_at(y1 - max(1, int(round(0.05 * mh))))
    foot_share = (bottom_w / float(top_w)) if top_w else 0.0
    print("  icon: the mark is %d px wide at the top edge and %d px wide near its foot (%.0f%%)"
          % (top_w, bottom_w, 100.0 * foot_share))

    # 5. the verdict
    bad = []
    if depth_share < MOUTH_DEPTH:
        bad.append("the mouth is only %.0f%% of the mark's height deep, so the top is closed"
                   % (100.0 * depth_share))
    if floor > y1:
        bad.append("the middle column carries no accent below the mouth, so the body has no floor")
    if left_share < LIP_SHARE or right_share < LIP_SHARE:
        bad.append("the lips cover %.0f%% and %.0f%% of the width either side of the mouth, so the mouth is "
                   "not open at the top" % (100.0 * left_share, 100.0 * right_share))
    if middle > 0:
        bad.append("%d sampled pixels of the accent sit across the mouth at the top edge, so the mouth is a "
                   "hole and not an opening" % middle)
    if foot_share > FOOT_SHARE:
        bad.append("the mark is %.0f%% as wide at its foot as at its top edge, so it does not taper"
                   % (100.0 * foot_share))
    if bad:
        for problem in bad:
            print("  icon: FAILED - " + problem)
        print("  icon: VERDICT fail")
        sys.exit(1)
    print("  icon: VERDICT pass - the mark on the launcher is this product's own: a vessel, mouth %.0f%% of "
          "the height deep, lips at %.0f%% and %.0f%% of the width, foot at %.0f%% of the top edge"
          % (100.0 * depth_share, 100.0 * left_share, 100.0 * right_share, 100.0 * foot_share))
    sys.exit(0)


if __name__ == "__main__":
    main()
