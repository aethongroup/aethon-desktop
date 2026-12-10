#!/usr/bin/env python3
"""Compare the launcher bitmap inside an APK with the artwork it was built from.

An APK is the only evidence that matters for an icon: the source tree can carry the right file while
the build packs an older one, and AAPT2 may recompress a PNG, so comparing file bytes across the two
sides can disagree about identical pictures. This decodes both sides to RGBA and compares pixels.

  apk-icon-pixels.py --apk STASH.apk --res res/mipmap-xxxhdpi-v4/ic_launcher.png --ref app/res/mipmap-xxxhdpi/ic_launcher.png

Exit 0 equal, 1 different (prints where), 3 could not read either side.
"""
import argparse
import struct
import sys
import zipfile
import zlib


def decode_png(blob):
    if blob[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("not a PNG")
    pos, idat, ihdr = 8, b"", None
    while pos < len(blob):
        (length,) = struct.unpack(">I", blob[pos:pos + 4])
        kind = blob[pos + 4:pos + 8]
        body = blob[pos + 8:pos + 8 + length]
        if kind == b"IHDR":
            ihdr = struct.unpack(">IIBBBBB", body)
        elif kind == b"IDAT":
            idat += body
        elif kind == b"IEND":
            break
        pos += 12 + length
    if ihdr is None:
        raise ValueError("no IHDR")
    w, h, depth, color, _comp, _filt, interlace = ihdr
    if depth != 8 or interlace:
        raise ValueError("only 8-bit non-interlaced PNGs are read here (got depth %d, interlace %d)" % (depth, interlace))
    channels = {0: 1, 2: 3, 4: 2, 6: 4}.get(color)
    if channels is None:
        raise ValueError("colour type %d is not read here" % color)
    raw = zlib.decompress(idat)
    stride = w * channels
    out, prev = [], bytearray(stride)
    p = 0
    for _ in range(h):
        ftype = raw[p]
        p += 1
        line = bytearray(raw[p:p + stride])
        p += stride
        if ftype == 1:
            for i in range(channels, stride):
                line[i] = (line[i] + line[i - channels]) & 0xFF
        elif ftype == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ftype == 3:
            for i in range(stride):
                left = line[i - channels] if i >= channels else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:
            for i in range(stride):
                a = line[i - channels] if i >= channels else 0
                b = prev[i]
                c = prev[i - channels] if i >= channels else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pred = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pred) & 0xFF
        elif ftype != 0:
            raise ValueError("bad filter type %d" % ftype)
        out.append(bytes(line))
        prev = line
    return w, h, channels, out


def rgba(png):
    w, h, ch, rows = png
    if ch == 4:
        return w, h, rows
    conv = []
    for row in rows:
        if ch == 3:
            conv.append(b"".join(row[i:i + 3] + b"\xff" for i in range(0, len(row), 3)))
        elif ch == 1:
            conv.append(b"".join(bytes([row[i]]) * 3 + b"\xff" for i in range(len(row))))
        else:
            conv.append(b"".join(bytes([row[i]]) * 3 + bytes([row[i + 1]]) for i in range(0, len(row), 2)))
    return w, h, conv


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apk", required=True)
    ap.add_argument("--res", required=True, help="resource path inside the APK")
    ap.add_argument("--ref", required=True, help="PNG file in the tree")
    a = ap.parse_args()
    try:
        with zipfile.ZipFile(a.apk) as z:
            names = [n for n in z.namelist() if n == a.res]
            if not names:
                near = [n for n in z.namelist() if n.rsplit("/", 1)[-1] == a.res.rsplit("/", 1)[-1]]
                print("COULD-NOT-RUN: %s is not in %s; the APK carries %s" % (a.res, a.apk, near or "no file of that name"))
                return 3
            inside = z.read(names[0])
    except (OSError, zipfile.BadZipFile) as exc:
        print("COULD-NOT-RUN: %s could not be read as an APK (%s)" % (a.apk, exc))
        return 3
    try:
        with open(a.ref, "rb") as fh:
            outside = fh.read()
    except OSError as exc:
        print("COULD-NOT-RUN: the reference %s could not be read (%s)" % (a.ref, exc))
        return 3
    try:
        wa, ha, ra = rgba(decode_png(inside))
        wb, hb, rb = rgba(decode_png(outside))
    except (ValueError, zlib.error) as exc:
        print("COULD-NOT-RUN: a PNG could not be decoded (%s)" % exc)
        return 3
    print("apk  %s: %dx%d" % (a.res, wa, ha))
    print("tree %s: %dx%d" % (a.ref, wb, hb))
    if (wa, ha) != (wb, hb):
        print("DIFFERENT: the shipped bitmap is %dx%d and the artwork is %dx%d" % (wa, ha, wb, hb))
        return 1
    # AAPT2 zeroes the RGB channels of a fully transparent pixel, so a picture can be identical to the
    # eye and still differ in those bytes (measured on STASH 1.0.13: 9 of 10 bitmaps "differed", and every
    # differing pixel had alpha 0 on both sides). Those pixels are counted and reported, but they are not
    # a difference in the artwork. A pixel that is visible on either side must match exactly.
    bad = 0
    invisible = 0
    for y in range(ha):
        row_a, row_b = ra[y], rb[y]
        for x in range(0, wa * 4, 4):
            pa, pb = row_a[x:x + 4], row_b[x:x + 4]
            if pa == pb:
                continue
            if pa[3] == 0 and pb[3] == 0:
                invisible += 1
                continue
            bad += 1
    if bad:
        print("DIFFERENT: %d of %d pixels differ where they are visible" % (bad, wa * ha))
        return 1
    if invisible:
        print("SAME: every visible pixel matches the artwork (%d fully transparent pixels differ only in RGB, which AAPT2 zeroes and nobody can see)" % invisible)
        return 0
    print("SAME: every one of %d pixels matches the artwork" % (wa * ha))
    return 0


if __name__ == "__main__":
    sys.exit(main())
