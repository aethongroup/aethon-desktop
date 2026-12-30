#!/usr/bin/env python3
"""How much of the screen changed between two raw screencaps, and whether that is more than animation.

WHY THIS EXISTS. The sign-in gate judged its tap on the accessibility tree, and on 2026-12-30 that tree
could not see the sheet: LUCID's sign-in modal comes from datumhq's auth-modal.v1.js and is drawn in an
iframe, so the labelled nodes were identical before and after a tap that had plainly opened it. The
screenshot in the same run shows "Welcome back", Email, Password, Sign in and Continue with DATUM. A gate
that fails a working thing is worse than no gate, so the check needs a second instrument that can see what
the tree cannot - and one that is strong enough that a spinner cannot satisfy it.

WHY RAW, NOT PNG. `adb exec-out screencap` (no -p) prints a 12-byte header - width, height, format, each
uint32 little-endian - followed by width*height*4 bytes of RGBA. Comparing that needs no decoder, no
ImageMagick and no library the runner might not have. The PNGs stay as the human-readable evidence.

WHAT IT MEASURES, NAMED. A grid of sample points over the whole screen, one every --stride pixels in each
direction. A sample counts as changed when any channel differs by more than --delta. The answer is the
percentage of samples that changed, printed with the sample count and both thresholds, so the number in the
log is the number a person can check.

  exit 0  the screen changed by at least --threshold percent of its samples (something was drawn)
  exit 1  it did not: an animation moves a few percent, a sheet opening moves most of the screen
  exit 3  the frames could not be read, or they are not the same size - not a verdict about the app
"""
import sys

HEADER = 12


def read_frame(path):
    with open(path, 'rb') as f:
        blob = f.read()
    if len(blob) < HEADER:
        return None, 'the file is %d byte(s), too short to be a screencap header' % len(blob)
    w = int.from_bytes(blob[0:4], 'little')
    h = int.from_bytes(blob[4:8], 'little')
    if w <= 0 or h <= 0 or w > 20000 or h > 20000:
        return None, 'the header names %dx%d, which is not a screen' % (w, h)
    want = HEADER + w * h * 4
    if len(blob) < want:
        return None, 'the header names %dx%d (%d bytes) and the file is %d byte(s)' % (w, h, want, len(blob))
    return (w, h, blob), None


def diff_pct(before, after, stride, delta):
    (w1, h1, b), (w2, h2, a) = before, after
    if (w1, h1) != (w2, h2):
        return None, 'the frames are %dx%d and %dx%d' % (w1, h1, w2, h2)
    changed = samples = 0
    for y in range(stride // 2, h1, stride):
        row = HEADER + y * w1 * 4
        for x in range(stride // 2, w1, stride):
            i = row + x * 4
            samples += 1
            if (abs(a[i] - b[i]) > delta or abs(a[i + 1] - b[i + 1]) > delta
                    or abs(a[i + 2] - b[i + 2]) > delta):
                changed += 1
    return (100.0 * changed / samples if samples else 0.0), None


def self_test():
    """Both directions, on synthetic frames: identical is 0, a sheet-sized change is above the threshold,
    and a small change - the size of a spinner or a caret - is below it. A rule tested only in the passing
    direction cannot tell a measurement from a constant."""
    import os
    import tempfile
    d = tempfile.mkdtemp()
    w, h = 120, 200
    def write(name, paint):
        p = os.path.join(d, name)
        body = bytearray(w * h * 4)
        for y in range(h):
            for x in range(w):
                i = (y * w + x) * 4
                r, g, b = paint(x, y)
                body[i], body[i + 1], body[i + 2], body[i + 3] = r, g, b, 255
        with open(p, 'wb') as f:
            f.write(w.to_bytes(4, 'little') + h.to_bytes(4, 'little') + (1).to_bytes(4, 'little') + bytes(body))
        return p
    home = write('home.raw', lambda x, y: (16, 18, 24))
    same = write('same.raw', lambda x, y: (16, 18, 24))
    sheet = write('sheet.raw', lambda x, y: (16, 18, 24) if y < 20 else (60, 64, 80))
    spinner = write('spinner.raw', lambda x, y: (200, 200, 200) if (x < 12 and y < 12) else (16, 18, 24))
    cases = []
    cases.append(('identical frames are 0%', diff_pct(read_frame(home)[0], read_frame(same)[0], 4, 24)[0] == 0.0))
    pct_sheet = diff_pct(read_frame(home)[0], read_frame(sheet)[0], 4, 24)[0]
    cases.append(('a sheet over the screen is above 25 percent (%.1f)' % pct_sheet, pct_sheet >= 25.0))
    # A CHANGE OF A FEW LEVELS IS NOT A SHEET. The first version of this fixture painted the sheet 6-16 levels
    # away from the home screen and read 0 percent, which is the threshold doing its job on a change no eye
    # would call a sheet - the case that made me check the fixture rather than the code.
    pct_spin = diff_pct(read_frame(home)[0], read_frame(spinner)[0], 4, 24)[0]
    cases.append(('a 12x12 spinner is below 25 percent (%.1f)' % pct_spin, pct_spin < 25.0))
    bad = os.path.join(d, 'short.raw')
    open(bad, 'wb').write(b'\x00\x01')
    cases.append(('a file too short to be a screencap is refused', read_frame(bad)[0] is None))
    wrong = diff_pct(read_frame(home)[0], read_frame(write('other.raw', lambda x, y: (16, 18, 24)))[0], 4, 24)
    cases.append(('two frames of the same size compare', wrong[1] is None))
    wrong_size = os.path.join(d, 'small.raw')
    with open(wrong_size, 'wb') as f:
        f.write((60).to_bytes(4, 'little') + (100).to_bytes(4, 'little') + (1).to_bytes(4, 'little') + bytes(60 * 100 * 4))
    cases.append(('frames of different sizes are refused, not compared', diff_pct(read_frame(home)[0], read_frame(wrong_size)[0], 4, 24)[0] is None))
    bad_cases = [n for n, ok in cases if not ok]
    for n, ok in cases:
        print('%s: %s' % ('PASS' if ok else 'FAIL', n))
    if bad_cases:
        print('self-test FAILED: ' + '; '.join(bad_cases))
        return 1
    print('self-test: all %d cases called correctly' % len(cases))
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    args = [a for a in argv[1:] if not a.startswith('--')]
    threshold, stride, delta = 25.0, 24, 24
    for a in argv[1:]:
        if a.startswith('--threshold='):
            threshold = float(a.split('=', 1)[1])
        elif a.startswith('--stride='):
            stride = int(a.split('=', 1)[1])
        elif a.startswith('--delta='):
            delta = int(a.split('=', 1)[1])
    if len(args) != 2:
        print('usage: raw-frame-diff.py <before.raw> <after.raw> [--threshold=25] [--stride=24] [--delta=24]')
        return 3
    before, err1 = read_frame(args[0])
    if err1:
        print('COULD-NOT-RUN: the before-frame could not be read - %s' % err1)
        return 3
    after, err2 = read_frame(args[1])
    if err2:
        print('COULD-NOT-RUN: the after-frame could not be read - %s' % err2)
        return 3
    pct, err = diff_pct(before, after, stride, delta)
    if err:
        print('COULD-NOT-RUN: the two frames cannot be compared - %s' % err)
        return 3
    print('screen change: %.1f%% of the sampled pixels differ by more than %d in a channel (grid %d px, %dx%d screen), threshold %.0f%%'
          % (pct, delta, stride, before[0], before[1], threshold))
    return 0 if pct >= threshold else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
