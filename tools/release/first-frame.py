#!/usr/bin/env python3
"""Is the very first painted frame already the opening screen's colour?

The order test watches the page from inside, which means it can only start when the page's own script runs - and
the browser paints before that. This reads the first recorded frame instead: a white frame is the browser's
default canvas showing through before any of the document exists, and on a phone that is the white flash.
"""
import glob
import json
import sys

from PIL import Image

bad = []
for d in sorted(glob.glob('frames-*')):
    files = sorted(glob.glob(d + '/frame-*.jpg'))
    if not files:
        bad.append('%s: no frames' % d)
        continue
    # Only frames from the document itself count. Before the main frame commits, the picture belongs to the
    # browser's own canvas, which no page can paint.
    try:
        meta = json.load(open(d + '/order.json'))
        nav = meta.get('navCommittedEpoch') or 0
        times = {f['file'].split('/')[-1]: f['t'] for f in meta.get('frames', [])}
        after = [f for f in files if nav and times.get(f.split('/')[-1], 0) >= nav]
        if after:
            files = after
        print('%s: %d of the frames are from the document itself' % (d, len(after)))
    except Exception as e:
        print('%s: could not read order.json (%s), using every frame' % (d, e))
    first = files[0]
    im = Image.open(first).convert('RGB').resize((40, 40))
    px = list(im.getdata())
    n = len(px)
    mean = [round(sum(p[i] for p in px) / n) for i in range(3)]
    lum = 0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2]
    print('%s first frame %s mean=%s luminance=%.0f' % (d, first.split('/')[-1], mean, lum))
    if lum > 90:
        bad.append('%s: the first painted frame is light (luminance %.0f), so the browser painted its default '
                   'canvas before the opening screen' % (d, lum))

if bad:
    print('VERDICT FAIL [first frame]')
    for b in bad:
        print('  - ' + b)
    sys.exit(1)
print('VERDICT PASS [first frame]: the first painted frame is already the opening screen\'s background')
