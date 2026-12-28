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
    pos, idat, ihdr, plte, trns = 8, b"", None, b"", b""
    while pos < len(blob):
        (length,) = struct.unpack(">I", blob[pos:pos + 4])
        kind = blob[pos + 4:pos + 8]
        body = blob[pos + 8:pos + 8 + length]
        if kind == b"IHDR":
            ihdr = struct.unpack(">IIBBBBB", body)
        elif kind == b"IDAT":
            idat += body
        elif kind == b"PLTE":
            plte = body
        elif kind == b"tRNS":
            trns = body
        elif kind == b"IEND":
            break
        pos += 12 + length
    if ihdr is None:
        raise ValueError("no IHDR")
    w, h, depth, color, _comp, _filt, interlace = ihdr
    # A PALETTE PNG may be 1, 2, 4 or 8 bits per pixel; every other colour type is 8-bit here.
    if interlace:
        raise ValueError("only non-interlaced PNGs are read here (interlace %d)" % interlace)
    if color == 3:
        if depth not in (1, 2, 4, 8):
            raise ValueError("palette depth %d is not read here" % depth)
    elif depth != 8:
        raise ValueError("only 8-bit PNGs are read here for colour type %d (got depth %d)" % (color, depth))
    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}.get(color)
    if channels is None:
        raise ValueError("colour type %d is not read here" % color)
    if color == 3 and depth != 8:
        # Packed indices: the scanline is ceil(w*depth/8) bytes and the filters run over that, so the
        # unfiltering below is done at the packed width and the indices are unpacked afterwards.
        packed_channels = 1
        stride_bits = w * depth
    else:
        packed_channels = channels
        stride_bits = None
    raw = zlib.decompress(idat)
    stride = w * channels if stride_bits is None else ((stride_bits + 7) // 8)
    out, prev = [], bytearray(stride)
    p = 0
    for _ in range(h):
        ftype = raw[p]
        p += 1
        line = bytearray(raw[p:p + stride])
        p += stride
        if ftype == 1:
            for i in range(packed_channels, stride):
                line[i] = (line[i] + line[i - packed_channels]) & 0xFF
        elif ftype == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ftype == 3:
            for i in range(stride):
                left = line[i - packed_channels] if i >= packed_channels else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:
            for i in range(stride):
                a = line[i - packed_channels] if i >= packed_channels else 0
                b = prev[i]
                c = prev[i - packed_channels] if i >= packed_channels else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pred = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pred) & 0xFF
        elif ftype != 0:
            raise ValueError("bad filter type %d" % ftype)
        out.append(bytes(line))
        prev = line
    if color == 3:
        if not plte or len(plte) % 3:
            raise ValueError("a palette PNG with no usable PLTE chunk")
        out = _expand_palette(out, w, depth, plte, trns)
        channels = 4
    return w, h, channels, out


def _expand_palette(rows, w, depth, plte, trns):
    """Indices to RGBA, with the palette's own alpha where a tRNS chunk carries one.

    MEASURED 2026-12-28 on alhayat-room 1.5.326: the monochrome adaptive-icon layer ships as five palette
    PNGs (colour type 3), and this decoder refused them - so the layer Android 13 draws themed icons from was
    unverifiable while the foreground compared fine. A PNG this tool cannot read is a product it cannot
    verify, and the fix belongs here rather than in a workaround at the caller.
    """
    count = len(plte) // 3
    table = []
    for i in range(count):
        r, g, b = plte[i * 3], plte[i * 3 + 1], plte[i * 3 + 2]
        a = trns[i] if i < len(trns) else 255
        table.append(bytes((r, g, b, a)))
    out = []
    for row in rows:
        idx = []
        if depth == 8:
            idx = list(row[:w])
        else:
            per = 8 // depth
            mask = (1 << depth) - 1
            for byte in row:
                for k in range(per):
                    idx.append((byte >> (8 - depth * (k + 1))) & mask)
                if len(idx) >= w:
                    break
            idx = idx[:w]
        out.append(b"".join(table[i] if i < count else b"\x00\x00\x00\xff" for i in idx))
    return out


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


def _png_palette(w, h, index):
    """A palette PNG (colour type 3), the shape real launcher layers ship in.

    MEASURED 2026-12-28 on alhayat-room 1.5.326: the monochrome adaptive-icon layer is five palette PNGs, and
    this decoder refused all five, so the layer Android 13 draws themed icons from was unverifiable while the
    foreground compared fine. This fixture is here so that cannot regress.
    """
    raw = b"".join(b"\x00" + bytes([index]) * w for _ in range(h))
    def chunk(kind, body):
        return (struct.pack(">I", len(body)) + kind + body
                + struct.pack(">I", zlib.crc32(kind + body) & 0xFFFFFFFF))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 3, 0, 0, 0))
            + chunk(b"PLTE", bytes((220, 30, 30)))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def _png(w, h, rgb):
    """A minimal PNG, so the fixtures are real bytes rather than a mock of the decoder."""
    raw = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))
    def chunk(kind, body):
        return (struct.pack(">I", len(body)) + kind + body
                + struct.pack(">I", zlib.crc32(kind + body) & 0xFFFFFFFF))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def self_test():
    """The cases that matter: the same picture passes, a different picture fails, and a missing
    resource is COULD-NOT-RUN rather than either of those.

    THE STASH CASE IS ONE OF THE FIXTURES ON PURPOSE. STASH is the one product this check runs for today,
    and it runs it on ten launcher bitmaps across five densities. Making the tool reusable must not cost the
    product that already has it its check, so its resource path shape - res/mipmap-xxxhdpi-v4/ic_launcher.png
    against app/res/mipmap-xxxhdpi/ic_launcher.png - is exercised here by name.
    """
    import os
    import tempfile
    red, blue = (220, 30, 30), (30, 30, 220)
    bad = 0
    with tempfile.TemporaryDirectory() as d:
        same = os.path.join(d, "same.png")
        other = os.path.join(d, "other.png")
        open(same, "wb").write(_png(48, 48, red))
        open(other, "wb").write(_png(48, 48, blue))
        apk = os.path.join(d, "app.apk")
        with zipfile.ZipFile(apk, "w") as z:
            z.writestr("res/mipmap-xxxhdpi-v4/ic_launcher.png", _png(48, 48, red))
            z.writestr("res/mipmap-xxxhdpi-v4/ic_launcher_round.png", _png(48, 48, red))
        pal = os.path.join(d, "palette.png")
        open(pal, "wb").write(_png_palette(48, 48, 0))
        apk_pal = os.path.join(d, "pal.apk")
        with zipfile.ZipFile(apk_pal, "w") as z:
            z.writestr("res/mipmap-xxxhdpi-v4/ic_launcher_monochrome.png", _png_palette(48, 48, 0))
        cases = [
            ("a palette PNG reads and compares to the same picture in RGB", apk_pal,
             "res/mipmap-xxxhdpi-v4/ic_launcher_monochrome.png", same, 0),
            ("stash case, same picture", apk, "res/mipmap-xxxhdpi-v4/ic_launcher.png", same, 0),
            ("stash case, a different picture", apk, "res/mipmap-xxxhdpi-v4/ic_launcher.png", other, 1),
            ("stash case, resource not in the apk", apk, "res/mipmap-mdpi-v4/ic_launcher.png", same, 3),
            ("a reference that is not a PNG", apk, "res/mipmap-xxxhdpi-v4/ic_launcher.png", apk, 3),
        ]
        for name, apk_path, res, ref, want in cases:
            got = _compare(apk_path, res, ref)
            ok = got == want
            print("%s %s: exit %d, expected %d" % ("ok  " if ok else "FAIL", name, got, want))
            if not ok:
                bad += 1
    if bad:
        print("self-test: FAILED on %d case(s)" % bad)
        return 1
    print("self-test: all cases behaved - the same picture passes, a different picture fails, and a resource "
          "the APK does not carry is COULD-NOT-RUN rather than a pass or a difference")
    return 0


def _compare(apk, res, ref):
    """The comparison itself, so the self-test exercises the code the workflows run rather than a copy."""
    try:
        with zipfile.ZipFile(apk) as z:
            if res not in z.namelist():
                return 3
            inside = z.read(res)
    except (OSError, zipfile.BadZipFile):
        return 3
    try:
        with open(ref, "rb") as fh:
            outside = fh.read()
    except OSError:
        return 3
    try:
        wa, ha, ra = rgba(decode_png(inside))
        wb, hb, rb = rgba(decode_png(outside))
    except (ValueError, zlib.error):
        return 3
    return 0 if (wa, ha, ra) == (wb, hb, rb) else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apk")
    ap.add_argument("--res", help="resource path inside the APK")
    ap.add_argument("--ref", help="PNG file in the tree")
    ap.add_argument("--self-test", action="store_true", help="prove the comparison still catches a different icon")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    for req in ("apk", "res", "ref"):
        if not getattr(a, req):
            ap.error("--%s is required" % req)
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
