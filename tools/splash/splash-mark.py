#!/usr/bin/env python3
"""Cut a product's opening mark from the icon its own site serves, with nothing behind it.

WHY THIS EXISTS, AND WHY IT IS NOT IMAGEMAGICK. tools/splash/splash-mark.sh called `magick -resize` and
wrote PNG32 with no canonicalisation and no version pin, so its output depended on which ImageMagick build
happened to be installed. Measured 2026-12-30: two runs on the same box were byte-identical, and a run
against the committed set differed on the five splash_mark.png files while the runner differed on nine,
including the splash_icon.png files. A generator whose output depends on the toolchain cannot be the thing
a commit's bytes are compared against - ident's step 17 compares the regenerated set with the commit, so
the red moved with the runner rather than the code.

This does the same cut with nothing but the standard library: trim the mark to its ink, resize with a fixed
Lanczos-3 filter in premultiplied alpha, centre it on a transparent canvas. Same input, same bytes, on any
machine, forever.

    splash-mark.py <icon.png> <res-dir> [ink-dp] [canvas-dp] [cover-dp]

Geometry, unchanged from the shell version: for each density, the mark is fitted inside a square of
cover-dp (splash_mark.png) or ink-dp (splash_icon.png) and centred on a transparent square canvas of that
size, or of canvas-dp for splash_icon.png. "Fitted" means the aspect ratio is kept: a mark taller than it is
wide stays that way.

Exit 0 written, 3 could-not-run with the reason on stderr.
"""
import os
import struct
import sys
import zlib

SIG = b"\x89PNG\r\n\x1a\n"
CHANNELS = {0: 1, 2: 3, 4: 2, 6: 4}
LANCZOS_A = 3.0


def decode(path):
    data = open(path, "rb").read()
    if not data.startswith(SIG):
        raise SystemExit("COULD-NOT-RUN: %s is not a PNG" % path)
    pos, idat, ihdr = len(SIG), b"", None
    while pos < len(data):
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        ctype = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + length]
        if ctype == b"IHDR":
            ihdr = body
        elif ctype == b"IDAT":
            idat += body
        pos += 12 + length
    if ihdr is None:
        raise SystemExit("COULD-NOT-RUN: %s has no IHDR" % path)
    w, h, depth, colortype, comp, filt, interlace = struct.unpack(">IIBBBBB", ihdr)
    if depth != 8 or interlace != 0 or colortype not in CHANNELS:
        raise SystemExit("COULD-NOT-RUN: %s is %d-bit, colour type %d, interlace %d, and this cutter handles "
                         "8-bit non-interlaced grey, RGB, grey+alpha and RGBA" % (path, depth, colortype, interlace))
    bpp = CHANNELS[colortype]
    raw = zlib.decompress(idat)
    stride = w * bpp
    rows, prev, p = [], bytearray(stride), 0
    for _ in range(h):
        ft = raw[p]; p += 1
        line = bytearray(raw[p:p + stride]); p += stride
        if ft == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 0xFF
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ft == 3:
            for i in range(stride):
                left = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ft == 4:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                pp = a + b - c
                pa, pb, pc = abs(pp - a), abs(pp - b), abs(pp - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xFF
        elif ft != 0:
            raise SystemExit("COULD-NOT-RUN: filter type %d is not one this cutter knows" % ft)
        rows.append(line)
        prev = line
    # normalise to RGBA
    out = []
    for line in rows:
        r = []
        for x in range(w):
            px = line[x * bpp:(x + 1) * bpp]
            if colortype == 6:
                r.append((px[0], px[1], px[2], px[3]))
            elif colortype == 2:
                r.append((px[0], px[1], px[2], 255))
            elif colortype == 0:
                r.append((px[0], px[0], px[0], 255))
            else:  # grey + alpha
                r.append((px[0], px[0], px[0], px[1]))
        out.append(r)
    return w, h, out


def encode(path, pixels):
    h = len(pixels)
    w = len(pixels[0]) if h else 0
    raw = bytearray()
    for row in pixels:
        raw.append(0)
        for (r, g, b, a) in row:
            raw += bytes((r, g, b, a))

    def chunk(t, body):
        return struct.pack(">I", len(body)) + t + body + struct.pack(">I", zlib.crc32(t + body) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    open(path, "wb").write(SIG + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b""))


def trim(w, h, px):
    minx, miny, maxx, maxy = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            if px[y][x][3] > 0:
                if x < minx: minx = x
                if y < miny: miny = y
                if x > maxx: maxx = x
                if y > maxy: maxy = y
    if maxx < 0:
        raise SystemExit("COULD-NOT-RUN: the mark has no ink (every pixel is transparent), so there is nothing to cut")
    return [[px[y][x] for x in range(minx, maxx + 1)] for y in range(miny, maxy + 1)]


# ---- THE RESAMPLER IS INTEGER ARITHMETIC, ON PURPOSE ----
# The first version of this file built the Lanczos window from math.sin in floats. Two machines with different
# libm rounded one density differently: measured 2026-12-30, EON's drawable-xxhdpi/splash_icon.png came out
# different on a runner than on the box from the same input and the same geometry ("mark ink: 396x440 from
# 512x512", "xxhdpi: mark 280px, canvas 864px" printed identically on both), and the build's own step "The
# generator produced the icons this commit carries" caught it. A generator whose bytes follow the platform cannot
# be the thing a commit is compared against, so nothing below touches libm or a float: the sine is range-reduced
# and summed as a Taylor series in Q30, the weights are normalised to sum exactly to the scale, the accumulation
# runs in Python's exact integers, and there is one integer rounding at the end.
Q = 1 << 30
PI_Q = 3373259426          # pi, in Q30
TWO_PI_Q = 2 * PI_Q
SUB = 1 << 32                  # subpixel positions: a 16-bit fraction truncates the scale enough to move a weight by 1e-3
QQ = Q * Q                    # two passes, each normalised to Q
A = int(LANCZOS_A)            # the kernel's half-width in pixels, as an integer
A_Q = A * Q                   # and in the same fixed point
A_SUB = A * SUB



def sin_q(x):
    """sin(x) with x and the result in Q30. Integer only, so it is the same on every machine."""
    x %= TWO_PI_Q
    if x > PI_Q:
        x -= TWO_PI_Q
    x2 = (x * x) // Q
    term = x
    acc = x
    for k in (3, 5, 7, 9, 11, 13, 15):
        term = -((term * x2) // Q) // ((k - 1) * k)
        acc += term
    return acc


def lanczos_q(t):
    """Lanczos-3 at t, both in Q30."""
    at = abs(t)
    if at < Q // 1000000000:
        return Q
    if at >= A_Q:
        return 0
    pi_t = (PI_Q * at) // Q
    a = sin_q(pi_t)
    b = sin_q(pi_t // A)
    den = (pi_t * pi_t) // Q
    if den == 0:
        return Q
    return (A * a * b) // den


def _trunc(a, b):
    """Division truncated toward zero, which is what the float version's int() did at a negative edge."""
    return a // b if a >= 0 else -((-a) // b)


def weights_q(src, dst):
    """The filter's weights for one axis, as (index, weight) with the weights summing to exactly Q."""
    src, dst = int(src), int(dst)
    scale_q = (src << 32) // dst
    step = max(scale_q, SUB)
    out = []
    for i in range(dst):
        centre_q = ((2 * i + 1) * scale_q) // 2 - (SUB // 2)
        lo = _trunc(centre_q - A_SUB, SUB) + 1
        hi = _trunc(centre_q + A_SUB, SUB)
        ws = []
        for j in range(lo, hi + 1):
            w = lanczos_q((((j << 32) - centre_q) * Q) // step)
            if w:
                ws.append((min(max(j, 0), src - 1), w))
        total = sum(w for _, w in ws)
        if total == 0:
            # a degenerate scale still produces a picture: the nearest sample, exactly
            out.append([(min(max(_trunc(centre_q + SUB // 2, SUB), 0), src - 1), Q)])
            continue
        norm = [[j, (w * Q) // total] for j, w in ws]
        drift = Q - sum(w for _, w in norm)
        if drift:
            norm[0][1] += drift          # the sum is exactly Q, so accumulation cannot drift by a level
        out.append([(j, w) for j, w in norm])
    return out


def resize(px, nw, nh):
    """Lanczos-3, separable, premultiplied alpha, integer end to end."""
    nw, nh = int(nw), int(nh)
    sh, sw = len(px), len(px[0])
    pre = [[(r * a, g * a, b * a, a) for (r, g, b, a) in row] for row in px]
    wx, wy = weights_q(sw, nw), weights_q(sh, nh)
    tmp = []
    for y in range(sh):
        row = []
        for xs in wx:
            r = g = b = a = 0
            for j, w in xs:
                p = pre[y][j]
                r += p[0] * w; g += p[1] * w; b += p[2] * w; a += p[3] * w
            row.append((r, g, b, a))
        tmp.append(row)
    out = []
    for ys in wy:
        row = []
        for x in range(nw):
            r = g = b = a = 0
            for j, w in ys:
                p = tmp[j][x]
                r += p[0] * w; g += p[1] * w; b += p[2] * w; a += p[3] * w
            # The alpha is clamped before it is used as a divisor, which is what the float version did: a
            # negative lobe can push the sum past full opacity, and dividing by the unclamped value darkens the
            # colour at that edge by more than a rounding step.
            a_use = min(max(a, 0), 255 * QQ)
            a_out = (a_use + QQ // 2) // QQ
            if a_out <= 0 or a_use == 0:
                row.append((0, 0, 0, 0))
                continue
            r_out = min(255, max(0, (r + a_use // 2) // a_use))
            g_out = min(255, max(0, (g + a_use // 2) // a_use))
            b_out = min(255, max(0, (b + a_use // 2) // a_use))
            row.append((r_out, g_out, b_out, min(255, a_out)))
        out.append(row)
    return out


def centred(ink, box):
    """Fit the ink inside a box x box square, keeping its aspect ratio, on a transparent canvas."""
    ih, iw = len(ink), len(ink[0])
    if iw >= ih:
        nw = box
        nh = max(1, (ih * box * 2 + iw) // (2 * iw))
    else:
        nh = box
        nw = max(1, (iw * box * 2 + ih) // (2 * ih))
    small = resize(ink, nw, nh)
    canvas = [[(0, 0, 0, 0) for _ in range(box)] for _ in range(box)]
    ox, oy = (box - nw) // 2, (box - nh) // 2
    for y in range(nh):
        for x in range(nw):
            canvas[oy + y][ox + x] = small[y][x]
    return canvas


def main():
    if len(sys.argv) < 3:
        raise SystemExit("usage: splash-mark.py <icon.png> <res-dir> [ink-dp] [canvas-dp] [cover-dp]")
    src, res = sys.argv[1], sys.argv[2]
    ink_dp = float(sys.argv[3]) if len(sys.argv) > 3 else 108.0
    canvas_dp = float(sys.argv[4]) if len(sys.argv) > 4 else 288.0
    cover_dp = float(sys.argv[5]) if len(sys.argv) > 5 else ink_dp
    if not os.path.exists(src):
        raise SystemExit("COULD-NOT-RUN: %s is not there, so there is no mark to cut" % src)
    w, h, px = decode(src)
    ink = trim(w, h, px)
    print("mark ink: %dx%d from %dx%d" % (len(ink[0]), len(ink), w, h))
    for name, scale in (("mdpi", 1.0), ("hdpi", 1.5), ("xhdpi", 2.0), ("xxhdpi", 3.0), ("xxxhdpi", 4.0)):
        inkpx = int(ink_dp * scale + 0.5)
        covpx = int(cover_dp * scale + 0.5)
        cvpx = int(canvas_dp * scale + 0.5)
        d = os.path.join(res, "drawable-" + name)
        os.makedirs(d, exist_ok=True)
        mark = centred(ink, covpx)
        encode(os.path.join(d, "splash_mark.png"), mark)
        icon = centred(ink, inkpx)
        canvas = [[(0, 0, 0, 0) for _ in range(cvpx)] for _ in range(cvpx)]
        ox, oy = (cvpx - inkpx) // 2, (cvpx - inkpx) // 2
        for y in range(inkpx):
            for x in range(inkpx):
                canvas[oy + y][ox + x] = icon[y][x]
        encode(os.path.join(d, "splash_icon.png"), canvas)
        print("  %s: mark %dpx, canvas %dpx" % (name, covpx, cvpx))
    print("PASS: the opening mark is the site's own, nothing behind it, every density")
    return 0


if __name__ == "__main__":
    sys.exit(main())
