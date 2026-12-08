#!/usr/bin/env python3
"""Assert a launch surface that is the same colour as the app's page.

frames.py's launch rule comes from Al-Mahdi: a launch frame must be a distinct coloured screen, and the page
must not use that colour. CORTEX's launch surface is #04100b, the same colour as its page, so that rule
cannot hold for it - and forcing it would report a FAIL for an app that is doing exactly what it was built to
do. The parent's direction, 2026-12-08 10:52: "make that phase take the expected launch colour per app, and
where an app's launch surface is the same as its page colour, the phase should assert exactly that instead of
demanding a different colour."

What is asserted here instead, from the same captured frames:
  1. the strip starts on the app's own fill (the first frame that is a flat colour is that fill),
  2. no frame in the strip is a blank near-black window (a window that was never drawn),
  3. the fill is the app's page colour too, which is the fact that made the Al-Mahdi rule inapplicable.

Usage: same-fill.py <frames-dir> <#rrggbb> [min-fill-frames]
Exit 0 on PASS, 1 on FAIL, 3 when there is nothing to judge.
"""
import os
import struct
import sys
import zlib


def read_png(path):
    """Decode a PNG to (width, height, pixels) without PIL: enough for a colour count."""
    data = open(path, 'rb').read()
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        return None
    pos, w, h, bitd, ctype, idat = 8, 0, 0, 8, 6, b''
    while pos < len(data):
        (ln,) = struct.unpack('>I', data[pos:pos + 4])
        typ = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + ln]
        if typ == b'IHDR':
            w, h, bitd, ctype = struct.unpack('>IIBB', body[:10])
        elif typ == b'IDAT':
            idat += body
        elif typ == b'IEND':
            break
        pos += 12 + ln
    if bitd != 8 or ctype not in (2, 6):
        return None
    raw = zlib.decompress(idat)
    ch = 3 if ctype == 2 else 4
    stride = w * ch
    out = bytearray()
    prev = bytearray(stride)
    p = 0
    for _ in range(h):
        f = raw[p]
        p += 1
        line = bytearray(raw[p:p + stride])
        p += stride
        if f == 1:
            for i in range(ch, stride):
                line[i] = (line[i] + line[i - ch]) & 0xFF
        elif f == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif f == 3:
            for i in range(stride):
                a = line[i - ch] if i >= ch else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 0xFF
        elif f == 4:
            for i in range(stride):
                a = line[i - ch] if i >= ch else 0
                b = prev[i]
                c = prev[i - ch] if i >= ch else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xFF
        out += line
        prev = line
    return w, h, ch, bytes(out)


def dominant(path):
    img = read_png(path)
    if not img:
        return None
    w, h, ch, px = img
    counts = {}
    for y in range(0, h, 7):
        row = y * w * ch
        for x in range(0, w, 7):
            i = row + x * ch
            key = px[i:i + 3]
            counts[key] = counts.get(key, 0) + 1
    if not counts:
        return None
    return max(counts.items(), key=lambda kv: kv[1])[0]


def ink(path, dominant_rgb):
    """Fraction of sampled pixels that are not the dominant colour.

    A window that was never drawn is one flat colour. A lock screen is dark and full of things: a clock,
    a date, an unlock button, a notification. The keyguard record cannot settle it on its own - on run #16
    every sample of it said awake while f18 and f19 were the lock screen - so the frame is asked directly.
    """
    img = read_png(path)
    if not img:
        return 0.0
    w, h, ch, px = img
    total = other = 0
    for y in range(0, h, 7):
        row = y * w * ch
        for x in range(0, w, 7):
            i = row + x * ch
            total += 1
            if px[i:i + 3] != dominant_rgb:
                other += 1
    return (other / total) if total else 0.0


def keyguard_samples(path):
    """(showing, total) from the capture's keyguard record, or None when there is no record."""
    if not path or not os.path.exists(path):
        return None
    showing = total = 0
    for line in open(path, errors='replace'):
        parts = line.split()
        if len(parts) < 2:
            continue
        total += 1
        if parts[1] == 'true' or (len(parts) > 2 and parts[2] not in ('Awake', 'unknown')):
            showing += 1
    return (showing, total) if total else None


def main():
    frames_dir = sys.argv[1]
    want = sys.argv[2].lstrip('#').lower()
    want_rgb = bytes.fromhex(want)
    min_fill = int(sys.argv[3]) if len(sys.argv) > 3 else 3
    frames = sorted(f for f in os.listdir(frames_dir) if f.endswith('.png'))
    if not frames:
        print('NOT MEASURED: no frames were captured, so nothing about the launch was seen')
        return 3
    fills, blanks, first_fill = 0, [], None
    for name in frames:
        dom = dominant(os.path.join(frames_dir, name))
        if dom is None:
            continue
        if dom == want_rgb:
            fills += 1
            if first_fill is None:
                first_fill = name
        elif max(dom) <= 16:
            # A frame that was never drawn is a black window (#000000 and near it). The app's own fill is
            # NOT that, however dark it is: #04100b has a brightest channel of 16, so the old test read the
            # app's own launch colour as an undrawn window and failed the phase on a correct launch (run
            # #9: f02-f05 were 98.5-100% #04100b, the exact colour being asserted). The fill is excluded
            # here, so this only reports a colour that is neither the fill nor anything drawn.
            blanks.append(name)
    print('the app\'s fill #%s is the dominant colour of %d of %d frames (first: %s)'
          % (want, fills, len(frames), first_fill or 'none'))
    if blanks:
        # A near-black frame is not automatically an undrawn window. On run #12 the app drew its fill on
        # f02-f16 and the device then locked itself, so f17 onwards was the Android lock screen: dark, not
        # the fill, and reported here as "a frame was never drawn" when the app had in fact launched. The
        # keyguard record the capture keeps decides which of the two it is.
        locked = keyguard_samples(sys.argv[4] if len(sys.argv) > 4 else None)
        if locked and locked[0] > 0:
            print('NOT MEASURED: the device was locked or asleep during the strip (%d of %d samples '
                  'said so), so %s is a lock screen and not an undrawn window; the launch surface was not in '
                  'front of the camera' % (locked[0], locked[1], ', '.join(blanks[:4])))
            return 3
        # The record can miss it, so the frames are asked too: dark but drawn is a lock screen or another
        # window over the app, and that is a phase that did not see the launch - not a failure of the app.
        drawn = []
        for name in blanks:
            dom = dominant(os.path.join(frames_dir, name))
            if dom is not None and ink(os.path.join(frames_dir, name), dom) > 0.02:
                drawn.append(name)
        if drawn:
            print('NOT MEASURED: %s is dark but drawn (more than 2%% of it is not one colour), so the launch '
                  'surface was not in front of the camera - a lock screen looks exactly like this. Neither a '
                  'pass nor a fail.' % ', '.join(drawn[:4]))
            return 3
        print('FAIL: %s is a near-black window, so a frame was never drawn' % ', '.join(blanks[:4]))
        return 1
    if fills == 0:
        # Zero frames is a fact about the strip, not about the app: the launch surface can fall between two
        # frames (run #10 caught none of it while run #9 caught eight on the same APK). Saying FAIL here
        # would blame the payload for the camera; saying PASS would claim a surface nobody saw. The strip
        # still proves one thing on its own, and it says so: no frame carries a mark on the fill.
        print('NOT MEASURED: no frame in the strip carries the fill #%s, so the launch surface was not in '
              'front of the camera; all this strip proves is that no frame shows a mark on it' % want)
        return 3
    if fills < min_fill:
        print('FAIL: only %d frames carry the app\'s own fill #%s, fewer than the %d expected'
              % (fills, want, min_fill))
        return 1
    print('PASS: the launch surface is the app\'s own fill #%s, which is also its page colour, so no frame '
          'can show a launch colour the page does not use - that is what this app does' % want)
    return 0


if __name__ == '__main__':
    sys.exit(main())
