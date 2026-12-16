#!/usr/bin/env python3
"""Read the opening's hand-over out of the device's own recording.

    python3 gate/handover.py /tmp/rec /tmp/rec/pts.txt

The recording is the finest instrument the gate has for the moment the launch surface goes and the
store's real content arrives: 154 ms a frame on this device against the strip's 290. The app's own
log lines say when it asked for its reveal, which is the app describing itself; this row reads the
pixels and names the frames, so it can be argued with.

Three kinds of frame, by what is on them:
  launch surface  the dominant colour is the opening's light fill within FILL_TOL of it, and the
                  frame is flat enough to be a splash rather than a drawn page. The recorder's h264
                  decode shifts the cream by three, so an exact match finds nothing.
  skeleton        neither: the store's boxes and empty rows, a few hundred colours. This is the
                  frame the mark used to be lifted onto.
  content         at least CONTENT_MIN distinct colours: the page with its data in.

The two lines are set from this device's own numbers and the row prints them, so the line can be
argued with rather than believed: the splash tops out at 3825 colours, the skeleton sits at 270 and
the page at 7995. On a device whose opening is the night fill, where the splash and the page are
both dark, the row says it cannot tell them apart instead of guessing.
"""
import glob
import os
import re
import subprocess
import sys

FILL_TOL = int(os.environ.get('HANDOVER_FILL_TOL', '12'))
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def opening_fills():
    """The fills the app can draw its opening in, read from the app's own resources.

    This used to be a single light colour (#f4efe8) with a tolerance. ALMAHDY's ground became #12161b,
    so on a dark build the reader could never find a launch surface - and a second constant would have
    described the colours someone remembered on the day they looked. The app already says which fills it
    can draw: values/colors.xml is the day ground and values-night/colors.xml the night one, both named
    splash_bg, which is what the window background uses. Changing the ground in the product changes what
    this looks for, with nothing here to edit.
    """
    fills = []
    for rel in ('app/src/main/res/values/colors.xml', 'app/src/main/res/values-night/colors.xml'):
        path = os.path.join(APP, rel)
        if not os.path.exists(path):
            continue
        m = re.search(r'<color name="splash_bg">#([0-9a-fA-F]{6})</color>', open(path, encoding='utf-8').read())
        if m:
            fills.append((tuple(int(m.group(1)[i:i + 2], 16) for i in (0, 2, 4)), rel))
    return fills


FILLS = opening_fills()
CONTENT_MIN = int(os.environ.get('HANDOVER_CONTENT_MIN', '6000'))


def histogram(path):
    """Distinct colours and the dominant one, from one ImageMagick call.

    The histogram has one line per distinct colour, so its line count is the colour count without a
    second invocation: two calls a frame costs 80 s of the gate's time on this machine.
    """
    r = subprocess.run(['magick', path, '-format', '%c', 'histogram:info:-'],
                       capture_output=True, text=True)
    best, count, distinct = None, -1, 0
    for line in r.stdout.splitlines():
        m = re.match(r'\s*(\d+):\s*\(([^)]*)\)', line)
        if not m:
            continue
        distinct += 1
        n = int(m.group(1))
        if n > count:
            count = n
            best = tuple(int(v) for v in re.findall(r'\d+', m.group(2))[:3])
    return distinct, best


def is_fill(c):
    """True when c is one of the app's own opening fills, within FILL_TOL per channel."""
    if c is None:
        return False
    return any(all(abs(a - b) <= FILL_TOL for a, b in zip(c, f)) for f, _ in FILLS)


frames = sorted(glob.glob(os.path.join(sys.argv[1], 'f*.png')))
if not frames:
    print('RESULT no frames in %s, so the hand-over was not read' % sys.argv[1])
    print('SKELETON=-1')
    sys.exit(3)

pts = []
if len(sys.argv) > 2 and os.path.exists(sys.argv[2]):
    for line in open(sys.argv[2]):
        line = line.strip()
        if line:
            try:
                pts.append(float(line))
            except ValueError:
                pts.append(None)


def ms(i):
    if i < len(pts) and pts[i] is not None:
        return int(round(pts[i] * 1000))
    return None


rows = []
for i, f in enumerate(frames):
    c, d = histogram(f)
    rows.append((i, os.path.basename(f), c, d))

splash = [i for (i, n, c, d) in rows if is_fill(d) and c < CONTENT_MIN]
if not splash:
    first = ', '.join('%s=%d colours dom=%s' % (n, c, d) for (i, n, c, d) in rows[:6])
    named = ', '.join('#%02x%02x%02x from %s' % (f[0], f[1], f[2], where) for f, where in FILLS) or \
        'none - the app declares no splash_bg in values/ or values-night/colors.xml'
    print('RESULT no launch surface in %d frame(s): no frame was dominated by any fill the app can draw '
          'its opening in (%s) within %d per channel (the first frames are %s), so the hand-over was '
          'not read' % (len(rows), named, FILL_TOL, first))
    sys.exit(3)

last_surface = splash[-1]
content = None
for (i, n, c, d) in rows:
    if i > last_surface and c >= CONTENT_MIN:
        content = i
        break

if content is None:
    last = rows[-1]
    print('RESULT the launch surface runs %s to %s and no frame after it reached %d colours (the '
          'last frame, %s, has %d), so the recording never showed the page\'s content and the '
          'hand-over was not read' % (rows[splash[0]][1], rows[last_surface][1], CONTENT_MIN,
                                      last[1], last[2]))
    sys.exit(3)

between = [(n, c) for (i, n, c, d) in rows if last_surface < i < content]
a, b = ms(last_surface), ms(content)
gap = ('%d ms' % (b - a)) if (a is not None and b is not None) else 'an unknown number of ms'


def deltas(lo, hi):
    out = []
    for i in range(lo + 1, hi + 1):
        if i < len(pts) and pts[i] is not None and pts[i - 1] is not None:
            out.append(int(round((pts[i] - pts[i - 1]) * 1000)))
    return out


all_d = deltas(0, len(rows) - 1)
median = sorted(all_d)[len(all_d) // 2] if all_d else None
local = deltas(last_surface, content)
step = ''
if median is not None:
    step = ', whose median interval is %d ms' % median
    if local:
        step += (' - but the frames between those two are %s ms apart, so the hand-over is resolved '
                 'no finer than that' % ' and '.join(str(v) for v in local))
skel = ''
if between:
    skel = (' In between: %s - neither the fill nor the page, which is the skeleton the mark used to '
            'be lifted onto.' % ', '.join('%s at %d colours' % (n, c) for (n, c) in between))
else:
    skel = ' No frame in between: the page replaced the launch surface directly.'
print('RESULT the launch surface (%d frame(s), %s to %s, %d to %d colours) ends at %s (%s) and the '
      "page's real content first appears at %s (%s): %s between them, read from %d frame(s) of the "
      "device's own recording%s.%s"
      % (len(splash), rows[splash[0]][1], rows[last_surface][1],
         min(c for (i, n, c, d) in rows if i in splash),
         max(c for (i, n, c, d) in rows if i in splash),
         rows[last_surface][1], ('%d ms' % a) if a is not None else 'no stamp',
         rows[content][1], ('%d ms' % b) if b is not None else 'no stamp',
         gap, len(rows), step, skel))
print('SKELETON=%d' % len(between))
sys.exit(0)
