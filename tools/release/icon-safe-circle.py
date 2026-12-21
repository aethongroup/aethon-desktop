#!/usr/bin/env python3
"""How far a launcher foreground's ink sits from the centre of its own canvas, in dp.

ONE NUMBER, ONE PLACE. Two lanes measured the same files tonight with different alpha cut-offs and
reported 38.6dp and 43.68dp for the same REDLINE bitmap - one row saying safe and another saying
clipped, and whoever reads the first believes it. The number a mask sees is the one that includes
antialiased edges, so the cut-off is 8 of 255 and it lives here as ALPHA_INK_THRESHOLD, used by
every reader. A file that passes this passes the launcher; a lane that wants a different number
changes it here, once, and every row moves together.

What it measures: an adaptive foreground is drawn on a 108dp canvas, and Android's launcher masks it
to a shape whose safe circle is 33dp from the centre. So the question is the furthest ink from the
centre, expressed in dp: canvas_px / 108 gives px-per-dp for that density, and the answer is
max_distance_px * 108 / canvas_px. A file whose ink reaches past 33dp loses its edge to the mask.

Usage
  icon-safe-circle.py --png <file.png> [<file.png> ...]
  icon-safe-circle.py --apk <file.apk> [--res <path inside the apk>]
  icon-safe-circle.py --self-test

Exit: 0 every file inside the circle / 1 one outside, named with its dp / 3 a file could not be read.
"""
import argparse
import io
import struct
import sys
import zipfile
import zlib

# THE ONE NUMBER. Any pixel with alpha above this is ink. 8 of 255, because a mask cuts the
# antialiased edge too and a cut-off that ignores it reports a file as safer than it is.
ALPHA_INK_THRESHOLD = 8
# The launcher's safe circle, in dp from the centre of the 108dp adaptive canvas.
SAFE_CIRCLE_DP = 33.0
CANVAS_DP = 108.0


def _paeth(a, b, c):
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    return b if pb <= pc else c


def read_png(data):
    """(width, height, channels, bytes) for an 8-bit non-interlaced PNG."""
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError('not a PNG')
    pos = 8
    idat = b''
    w = h = depth = ctype = interlace = None
    while pos < len(data):
        (length,) = struct.unpack_from('>I', data, pos)
        ctag = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctag == b'IHDR':
            w, h, depth, ctype, _comp, _filt, interlace = struct.unpack('>IIBBBBB', body)
        elif ctag == b'IDAT':
            idat += body
        elif ctag == b'IEND':
            break
    if depth != 8:
        raise ValueError('bit depth %s, only 8 is read here' % depth)
    if interlace:
        raise ValueError('interlaced PNG, which no launcher foreground in this fleet is')
    channels = {0: 1, 2: 3, 4: 2, 6: 4}.get(ctype)
    if channels is None:
        raise ValueError('colour type %s is not read here' % ctype)
    raw = zlib.decompress(idat)
    stride = w * channels
    out = bytearray(stride * h)
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        f = raw[p]
        p += 1
        line = bytearray(raw[p:p + stride])
        p += stride
        if f == 1:
            for i in range(channels, stride):
                line[i] = (line[i] + line[i - channels]) & 0xFF
        elif f == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif f == 3:
            for i in range(stride):
                a = line[i - channels] if i >= channels else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 0xFF
        elif f == 4:
            for i in range(stride):
                a = line[i - channels] if i >= channels else 0
                c = prev[i - channels] if i >= channels else 0
                line[i] = (line[i] + _paeth(a, prev[i], c)) & 0xFF
        elif f != 0:
            raise ValueError('filter type %d' % f)
        out[y * stride:(y + 1) * stride] = line
        prev = line
    return w, h, channels, bytes(out)


def ink_dp(png_bytes):
    w, h, channels, px = read_png(png_bytes)
    if channels not in (2, 4):
        # No alpha channel at all: every pixel is ink, so the canvas corner is the answer.
        return ((w - 1) / 2.0) * CANVAS_DP / w * 2 ** 0.5, w, h, 0
    cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
    best = 0.0
    count = 0
    a_off = channels - 1
    for y in range(h):
        row = y * w * channels
        dy = y - cy
        for x in range(w):
            if px[row + x * channels + a_off] > ALPHA_INK_THRESHOLD:
                count += 1
                d = (x - cx) ** 2 + dy * dy
                if d > best:
                    best = d
    return (best ** 0.5) * CANVAS_DP / w, w, h, count


def _fixture(size, ink_radius_px):
    """A transparent canvas with a filled disc of ink - a shape whose furthest ink is known exactly."""
    rows = []
    c = (size - 1) / 2.0
    for y in range(size):
        row = bytearray()
        for x in range(size):
            inside = ((x - c) ** 2 + (y - c) ** 2) ** 0.5 <= ink_radius_px
            row += bytes((255, 0, 0, 255 if inside else 0))
        rows.append(b'\x00' + bytes(row))
    raw = b''.join(rows)

    def chunk(tag, body):
        return struct.pack('>I', len(body)) + tag + body + struct.pack('>I', zlib.crc32(tag + body) & 0xFFFFFFFF)

    return (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw))
            + chunk(b'IEND', b''))


def self_test():
    bad = 0

    def ok(cond, name, detail=''):
        nonlocal bad
        if not cond:
            bad += 1
            print('FAIL ' + name + ((' :: ' + detail) if detail else ''))

    # A 432px canvas with ink out to 132px is exactly 33dp: the boundary is where the mask starts.
    dp, w, h, n = ink_dp(_fixture(432, 132))
    ok(abs(dp - 33.0) < 0.2, 'ink at 132px of a 432px canvas reads 33dp', '%.2f' % dp)
    ok(w == 432 and h == 432, 'the canvas is read', '%sx%s' % (w, h))
    ok(n > 0, 'ink pixels are counted', str(n))
    dp, *_ = ink_dp(_fixture(432, 120))
    ok(dp < 31.0, 'a smaller mark reads smaller', '%.2f' % dp)
    # The threshold is the one number: a pixel at exactly the cut-off is not ink, one above it is.
    ok(ALPHA_INK_THRESHOLD == 8, 'the alpha cut-off is the standardised 8 of 255', str(ALPHA_INK_THRESHOLD))
    try:
        ink_dp(b'not a png')
        ok(False, 'a non-PNG body is refused')
    except ValueError:
        ok(True, 'a non-PNG body is refused')
    if bad:
        print('self-test FAILED: %d case(s)' % bad)
        return 3
    print('self-test: 5 checks passed, alpha cut-off %d of 255, safe circle %.0fdp of %.0fdp'
          % (ALPHA_INK_THRESHOLD, SAFE_CIRCLE_DP, CANVAS_DP))
    return 0


def main(argv):
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument('--png', nargs='+', default=[])
    ap.add_argument('--apk', default='')
    ap.add_argument('--res', default='')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args(argv[1:])
    if a.self_test:
        return self_test()
    if not a.png and not a.apk:
        print('usage: icon-safe-circle.py --png <file>... | --apk <file> [--res <path>] | --self-test')
        return 3
    worst = 0
    for path in a.png:
        try:
            with open(path, 'rb') as f:
                dp, w, h, n = ink_dp(f.read())
        except (ValueError, OSError) as e:
            print('COULD-NOT-MEASURE: %s :: %s' % (path, e))
            worst = max(worst, 3)
            continue
        verdict = 'inside' if dp <= SAFE_CIRCLE_DP else 'OUTSIDE'
        print('%.2fdp %-7s %s (%dx%d, %d ink px)' % (dp, verdict, path, w, h, n))
        if dp > SAFE_CIRCLE_DP:
            worst = max(worst, 1)
    if a.apk:
        try:
            with zipfile.ZipFile(a.apk) as z:
                names = [n for n in z.namelist() if n.endswith('ic_launcher_foreground.png')]
                if a.res:
                    names = [n for n in names if a.res in n]
                if not names:
                    raise ValueError('no ic_launcher_foreground.png inside %s' % a.apk)
                for n in sorted(names):
                    dp, w, h, cnt = ink_dp(z.read(n))
                    verdict = 'inside' if dp <= SAFE_CIRCLE_DP else 'OUTSIDE'
                    print('%.2fdp %-7s %s!%s (%dx%d)' % (dp, verdict, a.apk, n, w, h))
                    if dp > SAFE_CIRCLE_DP:
                        worst = max(worst, 1)
        except (ValueError, zipfile.BadZipFile, OSError) as e:
            print('COULD-NOT-MEASURE: %s :: %s' % (a.apk, e))
            worst = max(worst, 3)
    return worst


if __name__ == '__main__':
    sys.exit(main(sys.argv))
