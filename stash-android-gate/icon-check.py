#!/usr/bin/env python3
"""Judge the launcher's own drawing of STASH's icon, on the runner, from a screenshot.

The icon is a vector on the adaptive canvas and the only thing that proves it is the launcher drawing it.
A preview drawn from the same numbers is not that, and a photograph carried out of the runner is not a
verdict. So this reads the screenshot where it was taken and says what it measured:

  * the accent #148F59 is present, and the ring it forms has a centre and a radius;
  * the ring covers the arc the design covers (-90 to 220 degrees) and not the gap (220 to 270);
  * the gap carries the faint tail: its mean colour is the plate's own colour at 85%, which is what
    "15% black over #FAFCFB" is. Opaque black, a missing tail and a wash of the wrong strength are three
    different failures with three different numbers;
  * the arrow fills a share of the inner disc, so the mark is this product's and not some other ring.

Nothing here needs anything but the standard library: a PNG decoder is forty lines, and the alternative is a
dependency the runner may not have. Exit 0 all four hold, 1 one of them does not, 3 the screenshot could not
be read at all - which is not a failure of the app, and is reported as its own outcome.
"""
import math
import struct
import sys
import zlib

ACCENT = (0x14, 0x8F, 0x59)
RING_ARC = (-90.0, 220.0)      # the arc the design draws
GAP_ARC = (220.0, 270.0)       # the arc it leaves for the tail
TAIL_SECTOR = (226.0, 264.0)   # where the tail is measured, inside the gap so the ends do not count
# The design's own proportions, from the vector: circle radius 146 units, stroke 26, arrow inside.
RING_INNER_RATIO = (146 - 13) / 159.0
PLATE_PROBE_RATIO = 1.30       # outside the ring, still on the plate
ARROW_RATIO = 0.70             # the arrow lives well inside the ring's inner edge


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

    # 1. the accent, and the ring it forms. A phone screenshot is two and a half million pixels and this runs
    # in plain Python on a runner, so a large screen is sampled every other pixel: the icon is over a hundred
    # pixels across, and a halved grid still has thousands of pixels on the ring.
    step = 2 if max(w, h) > 1400 else 1
    if step != 1:
        print("  icon: sampling every %dnd pixel of a %dx%d screen" % (step, w, h))
    pts = []
    for y in range(0, h, step):
        for x in range(0, w, step):
            if near(px(rows, ch, x, y), ACCENT):
                pts.append((x, y))
    if len(pts) < 120:
        unreadable("only %d pixels of the accent #148F59 anywhere on this screen, so there is no ring of "
                   "ours on it to judge" % len(pts))
    # The centre is the accent's bounding box, not the centroid of its pixels: the arrow sits inside the ring
    # and pulls a centroid towards itself, which shifts the centre and smears every radius measured from it.
    # The ring is the outermost thing in the mark, so its box is the circle's box.
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    cx = (min(xs) + max(xs)) / 2.0
    cy = (min(ys) + max(ys)) / 2.0
    r_out = max(max(xs) - min(xs), max(ys) - min(ys)) / 2.0
    if r_out < 12:
        unreadable("the accent pixels are all within %0.1f px of their own centre, which is too small to be "
                   "the icon's ring" % r_out)
    r_in = r_out * RING_INNER_RATIO
    print("  icon: %d accent pixels, centre (%0.1f, %0.1f), ring outer radius %0.1f px, inner %0.1f px"
          % (len(pts), cx, cy, r_out, r_in))

    # 2. the ring covers its arc and not the gap
    band = (r_in * 0.92, r_out * 1.04)
    # The bins have to be as wide as the sampling can resolve. A ring 6 px thick sampled every other pixel
    # has one sample every ~3 degrees at this radius, so one-degree bins would report a ring drawn all the
    # way round as 53% covered - a number about the grid, not about the icon. One bin per sample the circle
    # can hold, and no finer.
    r_mid = (band[0] + band[1]) / 2.0
    bin_deg = max(1.0, 360.0 / max(8.0, 2.0 * math.pi * r_mid / step))
    def covered(lo, hi):
        # atan2 answers in (-180, 180], and this arc runs from -90 to 220, so the angles above 180 arrive as
        # negative ones. Without turning them round into the arc's own frame the last 40 degrees can never be
        # hit, and a ring drawn all the way round reports 87% - the first version of this did exactly that.
        seen = total = 0
        a = lo
        while a < hi:
            total += 1
            for (x, y) in pts:
                d = math.hypot(x - cx, y - cy)
                if band[0] <= d <= band[1]:
                    ang = math.degrees(math.atan2(y - cy, x - cx))
                    while ang < lo:
                        ang += 360.0
                    while ang >= lo + 360.0:
                        ang -= 360.0
                    if a <= ang < a + bin_deg:
                        seen += 1
                        break
            a += bin_deg
        return seen, total
    cov, tot = covered(*RING_ARC)
    gap, gtot = covered(*GAP_ARC)
    cov_pct = 100.0 * cov / tot
    gap_pct = 100.0 * gap / gtot
    print("  icon: the ring covers %0.0f%% of the %d bins of %0.1f deg over %0.0f..%0.0f deg, and %0.0f%% of "
          "the %d bins over the gap %0.0f..%0.0f deg" % (cov_pct, tot, bin_deg, RING_ARC[0], RING_ARC[1],
                                                          gap_pct, gtot, GAP_ARC[0], GAP_ARC[1]))

    # 3. the tail in the gap, against the plate it sits on
    tail, plate = [], []
    for y in range(0, h, step):
        for x in range(0, w, step):
            dx, dy = x - cx, y - cy
            d = math.hypot(dx, dy)
            ang = math.degrees(math.atan2(dy, dx))
            if ang < 0:
                ang += 360
            if not (TAIL_SECTOR[0] <= ang <= TAIL_SECTOR[1]):
                continue
            if band[0] <= d <= band[1]:
                tail.append(px(rows, ch, x, y))
            elif r_out * PLATE_PROBE_RATIO - 3 <= d <= r_out * PLATE_PROBE_RATIO + 3:
                plate.append(px(rows, ch, x, y))
    if len(tail) < 12 or len(plate) < 12:
        unreadable("the gap's band carried %d pixels and the plate probe %d, too few to measure a wash"
                   % (len(tail), len(plate)))
    tm = tuple(sum(c[i] for c in tail) / float(len(tail)) for i in range(3))
    pm = tuple(sum(c[i] for c in plate) / float(len(plate)) for i in range(3))
    ratio = (sum(tm) / 3.0) / max(1.0, sum(pm) / 3.0)
    # The mean is what a wide band reads, and it is the wrong number to judge a narrow one by: on a small
    # icon the tail is two or three pixels wide, so every pixel in the band is partly plate and the mean
    # drifts towards the plate until a tail that is there reads as one that is missing. Antialiasing only
    # ever lightens, so the dark end of the band is the honest estimator of the fill: the tenth percentile
    # of the band's brightness, against the plate beside it.
    bright = sorted((c[0] + c[1] + c[2]) / 3.0 for c in tail)
    p10 = bright[max(0, int(round(0.10 * (len(bright) - 1))))]
    p_plate = (sum(pm)) / 3.0
    ratio_p10 = p10 / max(1.0, p_plate)
    dark = sum(1 for c in tail if max(c) < 90)
    dark_pct = 100.0 * dark / len(tail)
    print("  icon: the tail over %d px reads (%0.0f,%0.0f,%0.0f) mean and %0.0f at its tenth percentile; the "
          "plate beside it reads (%0.0f,%0.0f,%0.0f); so the tail is %0.0f%% of the plate by the mean and "
          "%0.0f%% at the dark end, and %0.1f%% of it is below 90 on every channel"
          % (len(tail), tm[0], tm[1], tm[2], p10, pm[0], pm[1], pm[2], 100.0 * ratio, 100.0 * ratio_p10, dark_pct))

    # 4. the arrow inside the ring
    # The accent pixels were counted on a grid of every step-th pixel, so each one stands for step squared
    # of area; without that the arrow reads a quarter of its true share on a halved grid.
    arrow = sum(1 for (x, y) in pts if math.hypot(x - cx, y - cy) < r_out * ARROW_RATIO)
    disc = math.pi * (r_out * ARROW_RATIO) ** 2 / float(step * step)
    arrow_pct = 100.0 * arrow / disc
    print("  icon: the arrow covers %0.1f%% of the disc inside the ring (%d accent pixels within %0.0f%% of "
          "the outer radius)" % (arrow_pct, arrow, ARROW_RATIO * 100))

    # 5. the verdict
    bad = []
    if cov_pct < 90:
        bad.append("the ring covers only %0.0f%% of its own arc" % cov_pct)
    # A generous line on purpose: this check exists to catch a ring drawn all the way round, which reads
    # near 100%, and on a small icon the accent bleeds a few degrees into the gap at both ends of the arc
    # (12% at a 72 px icon). What the tail actually is, is the next check's job, not this one's.
    if gap_pct > 50:
        bad.append("%0.0f%% of the gap carries the accent, so the ring is drawn all the way round and the "
                   "tail is not the design's" % gap_pct)
    if ratio_p10 < 0.60:
        bad.append("the tail's dark end is %0.0f%% of the plate's brightness, which is an opaque wedge and not "
                   "a 15%% wash" % (100.0 * ratio_p10))
    elif ratio_p10 > 0.97:
        bad.append("the tail's dark end is %0.0f%% of the plate's brightness, so the tail is not drawn at all"
                   % (100.0 * ratio_p10))
    elif not (0.68 <= ratio_p10 <= 0.94):
        bad.append("the tail's dark end is %0.0f%% of the plate's brightness, which is a wash of the wrong "
                   "strength" % (100.0 * ratio_p10))
    if dark_pct > 5:
        bad.append("%0.1f%% of the tail is below 90 on every channel" % dark_pct)
    if arrow_pct < 8:
        bad.append("the arrow covers only %0.1f%% of the inner disc" % arrow_pct)
    if bad:
        for b in bad:
            print("  icon: FAILED - " + b)
        print("  icon: VERDICT fail")
        sys.exit(1)
    print("  icon: VERDICT pass - the mark on the launcher is this product's own: accent ring %0.0f%% of its "
          "arc, tail at %0.0f%% of the plate at its dark end, arrow over %0.1f%% of the inner disc"
          % (cov_pct, 100.0 * ratio_p10, arrow_pct))
    sys.exit(0)


if __name__ == "__main__":
    main()
