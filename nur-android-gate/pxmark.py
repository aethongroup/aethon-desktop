#!/usr/bin/env python3
"""Is the mark visible on this screen?

Reads a PNG that `adb exec-out screencap -p` wrote and answers one question: is there anything in
the middle of the screen that is not the field around it? A mark that is drawn in a colour close to
its own background is present in the view tree, present in the PNG's bytes, and invisible to a
person - which is the fault this row exists for. No third-party library: the runner has no
ImageMagick (it failed on exactly that on 2026-12-08), so the PNG is decoded here.

Usage: pxmark.py SHOT.png [--tolerance N]
Exit 0 when the middle differs from the field by at least the tolerance, 1 when it does not,
2 when the file could not be read.
Prints: field=#rrggbb ink=#rrggbb distance=N where distance is the largest Euclidean RGB distance
between the field colour and any pixel in the middle box.
"""
import sys, zlib, struct, math

def read_png(path):
    d = open(path, 'rb').read()
    assert d[:8] == b'\x89PNG\r\n\x1a\n', 'not a PNG'
    pos, idat, w = 8, b'', None
    while pos < len(d):
        ln, typ = struct.unpack('>I4s', d[pos:pos+8])
        body = d[pos+8:pos+8+ln]
        if typ == b'IHDR':
            w, h, depth, ctype, comp, filt, inter = struct.unpack('>IIBBBBB', body)
            if depth != 8 or inter != 0 or ctype not in (2, 6):
                raise ValueError('unsupported PNG: depth %d ctype %d interlace %d' % (depth, ctype, inter))
            bpp = 3 if ctype == 2 else 4
        elif typ == b'IDAT':
            idat += body
        elif typ == b'IEND':
            break
        pos += 12 + ln
    raw = zlib.decompress(idat)
    stride = w * bpp
    out, prev = [], bytearray(stride)
    p = 0
    for _ in range(h):
        f = raw[p]; p += 1
        line = bytearray(raw[p:p+stride]); p += stride
        if f == 1:
            for i in range(bpp, stride): line[i] = (line[i] + line[i-bpp]) & 0xFF
        elif f == 2:
            for i in range(stride): line[i] = (line[i] + prev[i]) & 0xFF
        elif f == 3:
            for i in range(stride):
                left = line[i-bpp] if i >= bpp else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif f == 4:
            for i in range(stride):
                a = line[i-bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i-bpp] if i >= bpp else 0
                pa, pb, pc = abs(b-c), abs(a-c), abs(a+b-2*c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xFF
        out.append(bytes(line)); prev = line
    return w, h, bpp, out

def px(rows, bpp, x, y):
    r = rows[y]
    i = x * bpp
    return r[i], r[i+1], r[i+2]

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    tol = 60
    if '--tolerance' in sys.argv:
        tol = int(sys.argv[sys.argv.index('--tolerance') + 1])
    if not args:
        print('usage: pxmark.py SHOT.png [--tolerance N]'); return 2
    try:
        w, h, bpp, rows = read_png(args[0])
    except Exception as e:
        print('could not read %s: %s' % (args[0], e)); return 2
    # the field: four patches well inside the screen, away from the bars and from the mark
    pts = [(60, 120), (w-100, 120), (60, h-160), (w-100, h-160)]
    tally = {}
    for (x0, y0) in pts:
        for y in range(y0, min(y0+40, h)):
            for x in range(x0, min(x0+40, w)):
                tally[px(rows, bpp, x, y)] = tally.get(px(rows, bpp, x, y), 0) + 1
    field = max(tally.items(), key=lambda kv: kv[1])[0]
    cx, cy = w // 2, h // 2
    best, bestd, moved, colours = field, 0.0, 0, set()
    for y in range(max(0, cy-160), min(h, cy+160)):
        for x in range(max(0, cx-160), min(w, cx+160)):
            c = px(rows, bpp, x, y)
            colours.add(c)
            d = math.dist(c, field)
            if d > 10:
                moved += 1
            if d > bestd:
                bestd, best = d, c
    print('field=#%02x%02x%02x ink=#%02x%02x%02x distance=%d tolerance=%d distinct=%d moved=%d'
          % (field + best + (round(bestd), tol, len(colours), moved)))
    # Two different faults, two different sentences: an empty field and a mark painted in its own
    # field colour both fail, and the next reader has to know which one they are looking at.
    if bestd >= tol:
        print('PASS: something is drawn in the middle and it is not the field colour')
        return 0
    if moved <= 5:
        print('FAIL: nothing is drawn in the middle at all - the field is flat there, so the mark is absent, not invisible')
        return 3
    print('FAIL: the middle is drawn but in the field own colour, so the mark is there and cannot be seen')
    return 1

if __name__ == '__main__':
    sys.exit(main())
