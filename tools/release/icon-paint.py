#!/usr/bin/env python3
"""Paint one pixel in a PNG, with nothing but the standard library.

WHY NOT IMAGEMAGICK. The plant is one script every product's icon gate calls, and the first run of it on
forge died with "neither magick nor convert is on PATH, so the pixel could not be painted and nothing is
proved" - forge's workflow never installs a rasteriser, and adding an apt install to nine workflows to paint
one pixel is a dependency the proof does not need. A PNG is a zlib stream with filters in front of it; the
standard library can read and write that, so the plant works on a runner with nothing installed.

WHAT IT WILL NOT DO: guess. Only 8-bit, non-interlaced, colour types 0 (grey), 2 (RGB), 4 (grey+alpha) and
6 (RGBA) are handled, which is what every launcher icon in this fleet is. Anything else is a refusal naming
the shape, because a pixel painted in the wrong place or with the wrong stride would be a plant that proves
nothing while looking like one.

Usage: icon-paint.py FILE X Y R G B [A]
Exit 0 painted, 3 could-not-run (with the reason on stderr).
"""
import struct
import sys
import zlib

SIG = b"\x89PNG\r\n\x1a\n"
CHANNELS = {0: 1, 2: 3, 4: 2, 6: 4}


def read_chunks(data):
    if not data.startswith(SIG):
        raise SystemExit("COULD-NOT-RUN: %s is not a PNG (no signature)" % sys.argv[1])
    pos, out = len(SIG), []
    while pos < len(data):
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        ctype = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + length]
        out.append((ctype, body))
        pos += 12 + length
    return out


def paeth(a, b, c):
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    return b if pb <= pc else c


def unfilter(raw, width, height, bpp):
    stride = width * bpp
    out, prev = [], bytearray(stride)
    pos = 0
    for _ in range(height):
        ftype = raw[pos]
        pos += 1
        line = bytearray(raw[pos:pos + stride])
        pos += stride
        if ftype == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 0xFF
        elif ftype == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ftype == 3:
            for i in range(stride):
                left = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:
            for i in range(stride):
                left = line[i - bpp] if i >= bpp else 0
                upleft = prev[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + paeth(left, prev[i], upleft)) & 0xFF
        elif ftype != 0:
            raise SystemExit("COULD-NOT-RUN: filter type %d is not one this painter knows" % ftype)
        out.append(line)
        prev = line
    return out


def main():
    path = sys.argv[1]
    x, y = int(sys.argv[2]), int(sys.argv[3])
    rgba = [int(v) for v in sys.argv[4:8]]
    if len(rgba) == 3:
        rgba.append(255)
    data = open(path, "rb").read()
    chunks = read_chunks(data)
    ihdr = dict(chunks).get(b"IHDR")
    if ihdr is None:
        raise SystemExit("COULD-NOT-RUN: %s has no IHDR" % path)
    w, h, depth, ctype, comp, filt, interlace = struct.unpack(">IIBBBBB", ihdr)
    if depth != 8 or interlace != 0 or ctype not in CHANNELS:
        raise SystemExit("COULD-NOT-RUN: %s is %d-bit, colour type %d, interlace %d, and this painter handles "
                         "8-bit non-interlaced grey, RGB, grey+alpha and RGBA" % (path, depth, ctype, interlace))
    if not (0 <= x < w and 0 <= y < h):
        raise SystemExit("COULD-NOT-RUN: %d,%d is outside %dx%d" % (x, y, w, h))
    bpp = CHANNELS[ctype]
    idat = b"".join(body for ctype_, body in chunks if ctype_ == b"IDAT")
    lines = unfilter(zlib.decompress(idat), w, h, bpp)
    px = lines[y]
    base = x * bpp
    if ctype == 0:
        px[base] = rgba[1]
    elif ctype == 2:
        px[base:base + 3] = bytes(rgba[:3])
    elif ctype == 4:
        px[base] = rgba[1]
        px[base + 1] = rgba[3]
    else:
        px[base:base + 4] = bytes(rgba)
    raw = b"".join(b"\x00" + bytes(line) for line in lines)

    def chunk(t, body):
        return struct.pack(">I", len(body)) + t + body + struct.pack(">I", zlib.crc32(t + body) & 0xFFFFFFFF)

    out = SIG + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    open(path, "wb").write(out)
    print("painted %d,%d in %s (%dx%d, colour type %d)" % (x, y, path, w, h, ctype))
    return 0


if __name__ == "__main__":
    sys.exit(main())
