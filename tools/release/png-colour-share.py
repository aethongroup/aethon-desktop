#!/usr/bin/env python3
"""Say what share of a screenshot is one colour, without any library.

Why this exists: a WebView's page text is invisible to `uiautomator dump`, so a screen has to be judged by its pixels.
Reading a PNG with the standard library is a few lines of zlib and the five filter types, and it keeps the check honest
on a runner that has no image tools installed.

Usage: png-colour-share.py FILE RRGGBB [TOLERANCE]
Prints one line: share=<0..1> of=<RRGGBB> pixels=<n>
"""
import sys, zlib, struct

def read_png(path):
    data = open(path, 'rb').read()
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise SystemExit('not a PNG: ' + path)
    pos, idat, w, h, depth, ctype = 8, b'', 0, 0, 8, 6
    while pos < len(data):
        (length,) = struct.unpack('>I', data[pos:pos + 4])
        ctag = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + length]
        if ctag == b'IHDR':
            w, h, depth, ctype = struct.unpack('>IIBB', body[:10])
        elif ctag == b'IDAT':
            idat += body
        elif ctag == b'IEND':
            break
        pos += 12 + length
    if depth != 8 or ctype not in (2, 6):
        raise SystemExit('unsupported PNG: depth=%d colour-type=%d' % (depth, ctype))
    channels = 3 if ctype == 2 else 4
    raw = zlib.decompress(idat)
    stride = w * channels
    out, prev = [], bytearray(stride)
    p = 0
    for _ in range(h):
        f = raw[p]; p += 1
        line = bytearray(raw[p:p + stride]); p += stride
        if f == 1:
            for i in range(channels, stride):
                line[i] = (line[i] + line[i - channels]) & 0xFF
        elif f == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif f == 3:
            for i in range(stride):
                left = line[i - channels] if i >= channels else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif f == 4:
            for i in range(stride):
                a = line[i - channels] if i >= channels else 0
                b = prev[i]
                c = prev[i - channels] if i >= channels else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xFF
        elif f != 0:
            raise SystemExit('unknown PNG filter %d' % f)
        out.append(bytes(line))
        prev = line
    return w, h, channels, out

def main():
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    path, hexcol = sys.argv[1], sys.argv[2].lstrip('#')
    tol = int(sys.argv[3]) if len(sys.argv) > 3 else 6
    want = tuple(int(hexcol[i:i + 2], 16) for i in (0, 2, 4))
    w, h, ch, rows = read_png(path)
    hit = total = 0
    for row in rows:
        for x in range(0, len(row), ch):
            total += 1
            if all(abs(row[x + k] - want[k]) <= tol for k in range(3)):
                hit += 1
    print('share=%.4f of=%s pixels=%d size=%dx%d' % (hit / total, hexcol.upper(), total, w, h))

if __name__ == '__main__':
    main()
