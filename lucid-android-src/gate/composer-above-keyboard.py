#!/usr/bin/env python3
"""Does the composer sit on the keyboard? The distance between two edges, measured from the frame.

WHY THIS EXISTS. Twice in one day the composer was wrong against the keyboard, and both times a person
read a screenshot to find out: first it sat under the keys (run 51042568196, no lift at all), then it
floated a third of the screen too high (run 51049050695, the lift counted twice - the row moved 1137px
for an 872px keyboard). A frame a person reads once is not a check.

WHAT IT MEASURES. Two facts, and nothing about the controls inside the row:
  - the keyboard's top edge: the first row, scanning up from the bottom, that is not mostly light;
  - the composer's bottom edge: the first row above the keyboard that carries content across the row.
    The composer is a card spanning most of the width, so its bottom edge is a long horizontal line of
    pixels brighter than the page's own background, whatever is drawn inside it.
That is why the send button's shape does not matter here. An earlier version tried to find the send
control and got stuck on it being a ring with an arrow inside, with two accent circles on the same row.

THE THRESHOLD COMES FROM THE FRAME: the page's background is the darkest common value in the band above
the keyboard, and content is what is clearly brighter than it. A fixed threshold reads the purple glow
around the call button as content and drags the composer's edge downward.

THE TWO FAILURES ARE NAMED DIFFERENTLY:
  exit 1  UNDER  - the composer's own rect (when the caller has it) ends below the keyboard's top edge,
                   so the keys are covering it. This is the defect that started this.
  exit 2  NOT ON THE KEYBOARD - nothing sits on the keyboard; the nearest content is N px above it.
  exit 3  COULD-NOT-RUN - unreadable frame, no keyboard found, or nothing at all above the keyboard.
  exit 0  PASS - the gap is within the tolerance.
"""
import subprocess
import sys
import tempfile
import os

# How far above the keyboard's top edge the composer's bottom edge may sit. The card's own bottom padding
# is about 8dp and main set an 8dp tolerance on top of it; the over-lift measured 184dp.
MAX_GAP_DP = 24.0


def _parse_ppm(data):
    parts = []
    i = 0
    while len(parts) < 4 and i < len(data):
        while i < len(data) and data[i:i + 1].isspace():
            i += 1
        if data[i:i + 1] == b'#':
            while i < len(data) and data[i:i + 1] != b'\n':
                i += 1
            continue
        j = i
        while j < len(data) and not data[j:j + 1].isspace():
            j += 1
        parts.append(data[i:j])
        i = j
    i += 1
    if parts[0] != b'P6':
        return None
    return int(parts[1]), int(parts[2]), data[i:]


def read_ppm(path):
    """A P6 PPM, because ImageMagick is on the runner and PIL may not be.

    THE FILE IS READ BY ITS CONTENT, NOT BY ITS NAME. The gate wrote a PNG under a .raw name, and
    ImageMagick decides a file's format from the extension: on 2026-12-22 that made this function return
    None and the check reported COULD-NOT-RUN on a frame that was perfectly readable (run 51121292916).
    The magic bytes now say what the file is, so a name can never decide whether a measurement happens.
    """
    try:
        head = open(path, 'rb').read(8)
    except OSError:
        return None
    if head[:2] == b'P6':
        return _parse_ppm(open(path, 'rb').read())
    # PNG, whatever the file is called.
    src = ('png:' + path) if head[:8] == b'\x89PNG\r\n\x1a\n' else path
    with tempfile.TemporaryDirectory() as td:
        out = os.path.join(td, 'f.ppm')
        r = subprocess.run(['magick', src, '-alpha', 'off', out], capture_output=True)
        if r.returncode != 0:
            r = subprocess.run(['convert', src, '-alpha', 'off', out], capture_output=True)
        if r.returncode != 0 or not os.path.exists(out):
            return None
        return _parse_ppm(open(out, 'rb').read())


def lum(buf, w, x, y):
    o = (y * w + x) * 3
    return (buf[o] + buf[o + 1] + buf[o + 2]) / 3.0


def keyboard_top(w, h, buf):
    step = max(1, w // 40)
    for y in range(h - 1, -1, -1):
        light = 0
        n = 0
        for x in range(0, w, step):
            n += 1
            if lum(buf, w, x, y) > 150:
                light += 1
        if light / n < 0.5:
            top = y + 1
            return top if top < h else None
    return None


def background(w, kb, buf):
    vals = []
    for y in range(0, kb, max(1, kb // 60)):
        for x in range(0, w, max(1, w // 40)):
            vals.append(lum(buf, w, x, y))
    vals.sort()
    return vals[len(vals) // 10] if vals else 0.0


def content_row(w, kb, buf, thresh):
    step = max(1, w // 60)
    need = 0.40
    for y in range(kb - 1, -1, -1):
        bright = 0
        n = 0
        for x in range(0, w, step):
            n += 1
            if lum(buf, w, x, y) > thresh:
                bright += 1
        if n and bright / n >= need:
            return y
    return None


def judge(frame, dpr=2.628, max_gap_dp=MAX_GAP_DP, composer_bottom=None):
    got = read_ppm(frame)
    if not got:
        return 3, 'COULD-NOT-RUN: the frame at %s could not be read' % frame
    w, h, buf = got
    kb = keyboard_top(w, h, buf)
    if kb is None:
        return 3, 'COULD-NOT-RUN: no keyboard was found in the frame at %s, so there is nothing to measure the composer against' % frame
    bg = background(w, kb, buf)
    thresh = bg + 45
    if composer_bottom is not None and composer_bottom > kb:
        return 1, ('FAIL: the composer is UNDER the keyboard - its own rect ends at device y %d, below the '
                   "keyboard's top edge at %d, so the keys are covering it" % (composer_bottom, kb))
    row = content_row(w, kb, buf, thresh)
    if row is None:
        return 3, ('COULD-NOT-RUN: nothing above the keyboard in %s is brighter than the page background '
                   '(threshold %.0f over a background of %.0f), so where the composer is cannot be read from '
                   'this frame' % (frame, thresh, bg))
    gap = kb - row
    max_gap = max_gap_dp * dpr
    if gap <= max_gap:
        return 0, ('PASS: the composer sits on the keyboard - its bottom edge is %dpx (%.0fdp) above the '
                   "keyboard's top edge at %d, tolerance %.0fdp" % (gap, gap / dpr, kb, max_gap_dp))
    return 2, ('FAIL: the composer is NOT on the keyboard - the nearest content above the keyboard is %dpx '
               '(%.0fdp) above its top edge at %d, more than the %.0fdp allowed. A row that is floating has a '
               'large gap with a composer in it; a row that is behind the keys has an empty screen above them'
               % (gap, gap / dpr, kb, max_gap_dp))


def synth(path, w, h, kb_top, card_bottom, card_h=180):
    """A frame with a light keyboard block and one wide card, for the arithmetic's own cases."""
    with open(path, 'wb') as f:
        f.write(b'P6\n%d %d\n255\n' % (w, h))
        rows = []
        for y in range(h):
            row = bytearray()
            for x in range(w):
                if y >= kb_top:
                    row += bytes((242, 242, 247))
                elif card_h > 0 and card_bottom - card_h <= y <= card_bottom and 40 <= x <= w - 40:
                    row += bytes((90, 90, 110))
                else:
                    row += bytes((6, 6, 13))
            rows.append(bytes(row))
        f.write(b''.join(rows))


def selftest():
    tmp = tempfile.TemporaryDirectory()
    td = tmp.name
    cases = []
    p = os.path.join(td, 'pass.ppm')
    synth(p, 400, 800, 600, 590)
    cases.append((p, 1, 0, None, 'a composer sitting on the keyboard'))
    p = os.path.join(td, 'over.ppm')
    synth(p, 400, 800, 600, 300)
    cases.append((p, 1, 2, None, 'a composer floating far above the keyboard'))
    p = os.path.join(td, 'under.ppm')
    synth(p, 400, 800, 600, 700)
    cases.append((p, 1, 1, 700, "a composer behind the keys, with the app's own rect saying so"))
    p = os.path.join(td, 'empty.ppm')
    synth(p, 400, 800, 600, 100, card_h=0)
    cases.append((p, 1, 3, None, 'nothing above the keyboard at all - could-not-run, not a pass'))
    real = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')
    over = os.path.join(real, 'composer-over-lift-411.png')
    under = os.path.join(real, 'composer-under-keyboard-411.png')
    cases.append((over, 2.628, 2, None, 'run 51049050695, the 1137px lift for an 872px keyboard'))
    cases.append((under, 2.628, 2, None, 'run 51042568196, no lift: nothing sits on the keyboard'))
    bad = 0
    for path, dpr, want, cb, why in cases:
        if not os.path.exists(path):
            bad += 1
            print('  FAIL the fixture %s is missing, so this case measured nothing (%s)' % (path, why))
            continue
        code, msg = judge(path, dpr, MAX_GAP_DP, cb)
        if code == want:
            print('  ok   %s (%s)' % (msg, why))
        else:
            bad += 1
            print('  FAIL got exit %d, wanted %d (%s): %s' % (code, want, why, msg))
    tmp.cleanup()
    print('selftest: %d/%d case(s) behaved' % (len(cases) - bad, len(cases)))
    return 0 if bad == 0 else 1


def main():
    args = sys.argv[1:]
    if '--self-test' in args:
        return selftest()
    if not args:
        print('usage: composer-above-keyboard.py FRAME [--dpr N] [--max-gap-dp N] [--composer-bottom PX] | --self-test', file=sys.stderr)
        return 3
    frame = args[0]
    if '--keyboard-top' in args:
        # One number, for the probe that puts every keyboard figure in one block. It prints the keyboard's
        # top edge in device pixels, or nothing readable as a number when there is no keyboard in the frame.
        img = read_ppm(frame)
        if img is None:
            print('UNREADABLE')
            return 3
        w, h, buf = img
        top = keyboard_top(w, h, buf)
        print(top if top is not None else 'NONE')
        return 0 if top is not None else 2
    dpr = 2.628
    max_gap = MAX_GAP_DP
    cb = None
    if '--dpr' in args:
        dpr = float(args[args.index('--dpr') + 1])
    if '--max-gap-dp' in args:
        max_gap = float(args[args.index('--max-gap-dp') + 1])
    if '--composer-bottom' in args:
        cb = int(args[args.index('--composer-bottom') + 1])
    code, msg = judge(frame, dpr, max_gap, cb)
    print(msg)
    return code


if __name__ == '__main__':
    sys.exit(main())
