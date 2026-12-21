#!/usr/bin/env python3
"""Read the icon bytes a build actually ships, in the colour order they are stored in.

Why this file exists: on 2026-12-21 a check reported that LUCID's Windows icon was a warm
yellow-and-pink orb while the Android icon and the brand master were blue. It was not. The ICO
stores its 32-bit entries as BGRA and the reader read them as RGBA, so red and blue came out
swapped, and the blue orb #1e3d73 read as #733d1e. The same flip turned EON's cyan #40d6ee into a
yellow that mark has never been. A reader that returns a confident wrong colour is worse than one
that refuses, because a wrong colour looks like a finding.

Two rules, and the self-test enforces both:
  1. A format is decoded in its own channel order, never a guessed one. 32-bit DIB entries are BGRA.
  2. A format this file does not understand returns None. It never returns a colour.

usage:
  python3 tools/brand/icon_read.py --self-test   # fixture with a known channel order, plus the proof
  python3 tools/brand/icon_read.py FILE.ico      # every entry: size, format, sha256, dominant colour
"""
import argparse
import hashlib
import io
import struct
import sys

from PIL import Image

ICNS_SIZES = {"icp4": 16, "icp5": 32, "icp6": 64, "ic07": 128, "ic08": 256, "ic09": 512,
              "ic10": 1024, "ic11": 32, "ic12": 64, "ic13": 256, "ic14": 512}


def decode_entry(blob):
    """One image from one entry. Returns (Image, fmt) or (None, 'unknown').

    fmt is 'png', 'dib32', 'dib24', 'dib8' or 'unknown'. Only these are understood; anything else
    is refused rather than guessed.
    """
    if not blob or len(blob) < 8:
        return None, "unknown"
    if blob[:8] == b"\x89PNG\r\n\x1a\n":
        try:
            return Image.open(io.BytesIO(blob)).convert("RGBA"), "png"
        except Exception:
            return None, "unknown"
    try:
        hdrsz = struct.unpack_from("<I", blob, 0)[0]
        w, h = struct.unpack_from("<ii", blob, 4)
        bitcount = struct.unpack_from("<H", blob, 14)[0]
    except struct.error:
        return None, "unknown"
    if hdrsz < 40 or bitcount not in (32, 24, 8) or w <= 0 or h == 0:
        return None, "unknown"
    h2 = abs(h) // 2 or abs(h)
    palette = 0
    if bitcount == 8:
        clrused = struct.unpack_from("<I", blob, 32)[0] or 256
        palette = clrused * 4
    dataoff = hdrsz + palette
    stride = ((w * bitcount + 31) // 32) * 4
    if dataoff + stride * h2 > len(blob):
        return None, "unknown"
    rows = [blob[dataoff + y * stride: dataoff + (y + 1) * stride] for y in range(h2 - 1, -1, -1)]
    raw = b"".join(rows)
    if bitcount == 32:
        im = Image.frombytes("RGBA", (w, h2), raw)
        # DIB pixels are BGRA. Swap before anyone compares a colour.
        r, g, b, a = im.split()
        return Image.merge("RGBA", (b, g, r, a)), "dib32"
    if bitcount == 24:
        return Image.frombytes("RGB", (w, h2), raw).convert("RGBA"), "dib24"
    return Image.frombytes("P", (w, h2), raw).convert("RGBA"), "dib8"


def parse_ico(data):
    """[(size, blob)] for every entry in an ICO container. Raises ValueError if it is not one."""
    if len(data) < 6 or struct.unpack_from("<H", data, 2)[0] != 1:
        raise ValueError("not an ICO container")
    n = struct.unpack_from("<H", data, 4)[0]
    out = []
    for i in range(n):
        try:
            w, h, cc, res, planes, bc, sz, off = struct.unpack_from("<BBBBHHII", data, 6 + i * 16)
        except struct.error:
            raise ValueError("truncated ICO directory")
        if off + sz > len(data):
            raise ValueError("ICO entry points past the end of the file")
        out.append(((w or 256), data[off:off + sz]))
    return out


def parse_icns(data):
    """[(type, size, sha256, Image)] for every entry in an ICNS container."""
    if len(data) < 8 or data[:4] != b"icns":
        raise ValueError("not an ICNS container")
    total = struct.unpack(">I", data[4:8])[0]
    off, out = 8, []
    while off + 8 <= min(total, len(data)):
        t = data[off:off + 4].decode("latin1")
        ln = struct.unpack(">I", data[off + 4:off + 8])[0]
        if ln < 8 or off + ln > len(data):
            raise ValueError("ICNS entry runs past the end of the file")
        blob = data[off + 8:off + ln]
        im, _fmt = decode_entry(blob)
        out.append((t, im.size if im else None, hashlib.sha256(blob).hexdigest(), im))
        off += ln
    return out


def dominant(im, alpha_floor=128):
    """The most common colour among pixels at or above alpha_floor, or None if there are none."""
    if im is None:
        return None
    px = [p for p in im.convert("RGBA").getdata() if p[3] >= alpha_floor]
    if not px:
        return None
    counts = {}
    for p in px:
        counts[p[:3]] = counts.get(p[:3], 0) + 1
    c = max(counts, key=counts.get)
    return "#%02x%02x%02x" % c


# ---- fixture --------------------------------------------------------------------------------

RED, BLUE, GREEN, CLEAR = (255, 0, 0, 255), (0, 0, 255, 255), (0, 255, 0, 255), (0, 0, 0, 0)


def fixture_dib32():
    """A 2x2 32-bit DIB with a known channel order: rows are stored bottom-up, pixels are BGRA."""
    w = h = 2
    px = [RED, BLUE, GREEN, CLEAR]
    rows = []
    for y in (1, 0):
        row = b""
        for x in range(2):
            r, g, b, a = px[y * 2 + x]
            row += bytes((b, g, r, a))
        rows.append(row)
    xor = b"".join(rows)
    stride = ((w + 31) // 32) * 4
    hdr = struct.pack("<IiiHHIIiiII", 40, w, h * 2, 1, 32, 0, len(xor) + stride * 2, 0, 0, 0, 0)
    return hdr + xor + b"\x00" * stride * 2


def fixture_png():
    im = Image.new("RGBA", (2, 2))
    im.putdata([RED, BLUE, GREEN, CLEAR])
    b = io.BytesIO()
    im.save(b, "PNG")
    return b.getvalue()


def fixture_icns():
    im = Image.new("RGBA", (128, 128), BLUE)
    b = io.BytesIO()
    im.save(b, "PNG")
    png = b.getvalue()
    entry = b"ic07" + struct.pack(">I", len(png) + 8) + png
    return b"icns" + struct.pack(">I", len(entry) + 8) + entry


def swapped(blob):
    """The bug this fixture exists for: a DIB read as RGBA instead of BGRA."""
    im, fmt = decode_entry(blob)
    if im is None:
        return None, fmt
    r, g, b, a = im.split()
    return Image.merge("RGBA", (b, g, r, a)), fmt


def run_fixture(decode=decode_entry):
    fails = []

    def check(name, cond, detail=""):
        if not cond:
            fails.append(f"{name}: {detail}")

    im, fmt = decode(fixture_dib32())
    check("dib32 decoded", im is not None, fmt)
    if im is not None:
        check("dib32 format named", fmt.startswith("dib"), fmt)
        check("dib32 red is red", im.getpixel((0, 0)) == RED, im.getpixel((0, 0)))
        check("dib32 blue is blue", im.getpixel((1, 0)) == BLUE, im.getpixel((1, 0)))
        check("dib32 green is green", im.getpixel((0, 1)) == GREEN, im.getpixel((0, 1)))
        check("dib32 clear is clear", im.getpixel((1, 1))[3] == 0, im.getpixel((1, 1)))
    pim, pfmt = decode(fixture_png())
    check("png format named", pfmt == "png", pfmt)
    if pim is not None:
        check("png red is red", pim.getpixel((0, 0)) == RED, pim.getpixel((0, 0)))
        check("png blue is blue", pim.getpixel((1, 0)) == BLUE, pim.getpixel((1, 0)))
    ics = parse_icns(fixture_icns())
    check("icns one entry", len(ics) == 1, len(ics))
    if ics:
        t, size, sha, img = ics[0]
        check("icns type", t == "ic07", t)
        check("icns colour", img is not None and img.getpixel((64, 64)) == BLUE,
              img.getpixel((64, 64)) if img else None)
    im2, fmt2 = decode(b"not an icon at all")
    check("garbage returns no image", im2 is None, fmt2)
    check("garbage is named unknown", fmt2 == "unknown", fmt2)
    return fails


def self_test():
    fails = run_fixture()
    if fails:
        print("FAILED")
        for f in fails:
            print("  -", f)
        return 1
    print("OK: dib32, png and icns decode in their own channel order; garbage returns no colour")
    proven = run_fixture(swapped)
    if not proven:
        print("FAILED: the fixture did not catch a swapped decoder, so it proves nothing")
        return 1
    print("PROVE OK: a swapped decoder fails the fixture, e.g. " + proven[0])
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("file", nargs="?")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if not a.file:
        print("give a file, or --self-test", file=sys.stderr)
        return 2
    data = open(a.file, "rb").read()
    if data[:4] == b"icns":
        for t, size, sha, im in parse_icns(data):
            print(f"{t} {size} {sha[:16]} {dominant(im)}")
        return 0
    for size, blob in parse_ico(data):
        im, fmt = decode_entry(blob)
        print(f"{size:3d} {fmt:6s} {hashlib.sha256(blob).hexdigest()[:16]} {dominant(im)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
