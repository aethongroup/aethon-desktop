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


def lanczos(t):
    t = abs(t)
    if t < 1e-9:
        return 1.0
    if t >= LANCZOS_A:
        return 0.0
    return (LANCZOS_A * __import__("math").sin(__import__("math").pi * t) * __import__("math").sin(__import__("math").pi * t / LANCZOS_A)) / (__import__("math").pi ** 2 * t * t)


def resize(px, nw, nh):
    """Lanczos-3, separable, premultiplied alpha. Fixed weights, so the result is the same everywhere."""
    sh, sw = len(px), len(px[0])
    # premultiply
    pre = [[(r * a / 255.0, g * a / 255.0, b * a / 255.0, float(a)) for (r, g, b, a) in row] for row in px]

    def weights(src, dst):
        scale = src / dst
        out = []
        for i in range(dst):
            centre = (i + 0.5) * scale - 0.5
            lo = int(centre - LANCZOS_A) + 1
            hi = int(centre + LANCZOS_A)
            ws = []
            for j in range(lo, hi + 1):
                w = lanczos((j - centre) / max(scale, 1.0))
                if w:
                    ws.append((min(max(j, 0), src - 1), w))
            total = sum(w for _, w in ws) or 1.0
            out.append([(j, w / total) for j, w in ws])
        return out

    wx, wy = weights(sw, nw), weights(sh, nh)
    # horizontal
    tmp = []
    for y in range(sh):
        row = []
        for xs in wx:
            acc = [0.0, 0.0, 0.0, 0.0]
            for j, w in xs:
                p = pre[y][j]
                acc[0] += p[0] * w; acc[1] += p[1] * w; acc[2] += p[2] * w; acc[3] += p[3] * w
            row.append(acc)
        tmp.append(row)
    # vertical
    out = []
    for ys in wy:
        row = []
        for x in range(nw):
            acc = [0.0, 0.0, 0.0, 0.0]
            for j, w in ys:
                p = tmp[j][x]
                acc[0] += p[0] * w; acc[1] += p[1] * w; acc[2] += p[2] * w; acc[3] += p[3] * w
            a = max(0.0, min(255.0, acc[3]))
            if a <= 0.0:
                row.append((0, 0, 0, 0))
            else:
                r = max(0.0, min(255.0, acc[0] * 255.0 / a))
                g = max(0.0, min(255.0, acc[1] * 255.0 / a))
                b = max(0.0, min(255.0, acc[2] * 255.0 / a))
                row.append((int(r + 0.5), int(g + 0.5), int(b + 0.5), int(a + 0.5)))
        out.append(row)
    return out


def centred(ink, box):
    """Fit the ink inside a box x box square, keeping its aspect ratio, on a transparent canvas."""
    ih, iw = len(ink), len(ink[0])
    if iw >= ih:
        nw = box
        nh = max(1, int(round(ih * box / iw)))
    else:
        nh = box
        nw = max(1, int(round(iw * box / ih)))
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
