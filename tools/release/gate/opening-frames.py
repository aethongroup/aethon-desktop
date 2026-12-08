#!/usr/bin/env python3
"""Measure the opening of an app, frame by frame: where the mark is, how big it is, and what the fill is.

Usage: opening-frames.py FILL_HEX frame1.png [frame2.png ...]

For each frame it prints one line:

    f01  ink=83dp  centre=540,1110  fill=#04100b  mark   (box 124x124 px)

  ink     the longer side of the bounding box of every pixel that is not the fill, in dp, using the
          density written next to the frames by the gate (default 160 dpi: 1 px = 1 dp)
  centre  the centre of that box, in px
  fill    the colour of the four corners, which is what a person sees as the background
  mark    the frame carries a mark on the fill
  page    more than 40% of the frame is not the fill, so this is the page, not an opening

The point is comparison, not a single number: if the platform splash and the app's own opening are the same
screen, every frame before the page shows the same ink, the same centre and the same fill. If the mark is
83 dp in one frame and 320 px in the next, a person sees the opening screen twice, and that is the defect
this reads out.
"""
import struct
import sys
import zlib


def read_png(path):
    data = open(path, "rb").read()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise SystemExit(f"{path}: not a PNG")
    pos = 8
    idat = b""
    w = h = bitdepth = colortype = None
    while pos < len(data):
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        ctype = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            w, h, bitdepth, colortype, comp, filt, inter = struct.unpack(">IIBBBBB", chunk)
            if bitdepth != 8 or colortype not in (2, 6) or inter != 0:
                raise SystemExit(f"{path}: unsupported PNG (depth {bitdepth}, colour {colortype}, interlace {inter})")
        elif ctype == b"IDAT":
            idat += chunk
        elif ctype == b"IEND":
            break
    raw = zlib.decompress(idat)
    bpp = 4 if colortype == 6 else 3
    stride = w * bpp
    out = bytearray(w * h * 3)
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        f = raw[p]
        p += 1
        line = bytearray(raw[p:p + stride])
        p += stride
        if f == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 0xFF
        elif f == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif f == 3:
            for i in range(stride):
                left = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif f == 4:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                pp = a + b - c
                pa, pb, pc = abs(pp - a), abs(pp - b), abs(pp - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xFF
        for x in range(w):
            s = x * bpp
            d = (y * w + x) * 3
            out[d] = line[s]
            out[d + 1] = line[s + 1]
            out[d + 2] = line[s + 2]
        prev = line
    return w, h, out


def hex_rgb(s):
    s = s.strip().lstrip("#")
    return int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16)


def main():
    fill = hex_rgb(sys.argv[1])
    frames = sys.argv[2:]
    density = 160
    try:
        density = int(open("ev/capture-density.txt").read().strip())
    except OSError:
        pass
    for path in frames:
        try:
            w, h, px = read_png(path)
        except SystemExit as e:
            print(f"{path}: {e}")
            continue
        corners = [0, (w - 1) * 3, (h - 1) * w * 3, ((h - 1) * w + w - 1) * 3]
        cr = sum(px[c] for c in corners) // 4
        cg = sum(px[c + 1] for c in corners) // 4
        cb = sum(px[c + 2] for c in corners) // 4
        x1, y1, x2, y2 = w, h, -1, -1
        diff = 0
        for y in range(0, h, 2):
            row = y * w * 3
            for x in range(0, w, 2):
                i = row + x * 3
                if abs(px[i] - fill[0]) > 24 or abs(px[i + 1] - fill[1]) > 24 or abs(px[i + 2] - fill[2]) > 24:
                    diff += 1
                    if x < x1:
                        x1 = x
                    if x > x2:
                        x2 = x
                    if y < y1:
                        y1 = y
                    if y > y2:
                        y2 = y
        sampled = (h // 2 + 1) * (w // 2 + 1)
        share = 100.0 * diff / sampled if sampled else 0.0
        name = path.rsplit("/", 1)[-1].rsplit(".", 1)[0]
        if x2 < 0:
            print(f"{name}  no mark: every sampled pixel is the fill  fill=#{cr:02x}{cg:02x}{cb:02x}")
            continue
        boxw, boxh = x2 - x1 + 1, y2 - y1 + 1
        ink = max(boxw, boxh) * 160.0 / density
        cx, cy = (x1 + x2) // 2, (y1 + y2) // 2
        kind = "page" if share > 40 else "mark"
        print(
            f"{name}  ink={ink:.0f}dp  centre={cx},{cy}  fill=#{cr:02x}{cg:02x}{cb:02x}  {kind}"
            f"  (box {boxw}x{boxh} px, {share:.0f}% not fill)"
        )


if __name__ == "__main__":
    main()
