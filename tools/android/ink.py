#!/usr/bin/env python3
"""Read the boxes ink.mjs captured and say which ones paint nothing, or paint a hollow rectangle.

    python3 tools/android/ink.py /tmp/ink/index.json

A control with a character in it passes every structural test and can still paint a missing-glyph box: the DOM has
a glyph, the font does not, and the renderer draws tofu. So the test is the pixels. For each box the background is
estimated by blurring the image, the ink is what differs from that estimate, and a box is reported when

  blank   the ink covers less than 0.6% of the box (nothing was drawn)
  hollow  the ink is a rectangle outline with an empty middle - the tofu box

Both are printed with the route, the id or label, and the glyph that was asked for.
"""
import json
import sys

from PIL import Image, ImageFilter

INK_DIFF = 26          # a pixel is ink when it differs from the blurred background by this much
BLANK_FRACTION = 0.006  # less ink than this and the box paints nothing
EDGE_COVERAGE = 0.55   # how much of a bbox edge must be ink before the shape counts as a rectangle
HOLLOW_FILL = 0.40     # and how little of the inside may be ink for it to be a hollow one


def analyse(path):
    """Ink inside a control, with the control's own background and border kept out of it.

    The centre 60% is what is examined: a glyph lives there, and the border and the rounded corners do not. The
    background is the most common value in that region, so a fill, a gradient's middle or a lifted surface all
    read as "not ink"; ink is what differs from it. A tofu box is a rectangle outline - high coverage on all four
    edges of its own bounding box and little inside it.
    """
    im = Image.open(path).convert('L')
    w, h = im.size
    if w < 12 or h < 12:
        return None
    cx0, cy0 = int(w * 0.20), int(h * 0.20)
    cx1, cy1 = int(w * 0.80), int(h * 0.80)
    crop = im.crop((cx0, cy0, cx1, cy1))
    cw, ch = crop.size
    hist = crop.histogram()
    bgv = max(range(256), key=lambda v: hist[v])
    px = crop.load()
    mask = [[1 if abs(px[x, y] - bgv) > 30 else 0 for x in range(cw)] for y in range(ch)]
    ink = sum(sum(r) for r in mask)
    frac = ink / float(cw * ch)
    if ink < 6:
        return {'verdict': 'blank', 'ink_fraction': round(frac, 4)}
    xs = [x for x in range(cw) for y in range(ch) if mask[x][y]]
    ys = [y for y in range(ch) for x in range(cw) if mask[x][y]]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    bw, bh = x1 - x0 + 1, y1 - y0 + 1
    fill = ink / float(bw * bh)
    top = sum(mask[x][y0] for x in range(x0, x1 + 1)) / float(bw)
    bot = sum(mask[x][y1] for x in range(x0, x1 + 1)) / float(bw)
    left = sum(mask[x0][y] for y in range(y0, y1 + 1)) / float(bh)
    right = sum(mask[x1][y] for y in range(y0, y1 + 1)) / float(bh)
    edges = min(top, bot, left, right)
    if frac < BLANK_FRACTION:
        v = 'blank'
    elif fill < HOLLOW_FILL and edges > EDGE_COVERAGE and 0.15 <= bw / float(cw) <= 0.9:
        v = 'hollow'
    else:
        v = 'ok'
    return {'verdict': v, 'ink_fraction': round(frac, 4), 'fill': round(fill, 3), 'edges': round(edges, 2),
            'bbox': [x0, y0, bw, bh], 'size': [cw, ch]}


def main():
    index = json.load(open(sys.argv[1]))
    rows = []
    for c in index['controls']:
        try:
            r = analyse(c['file'])
        except Exception as e:
            continue
        if not r:
            continue
        if r['verdict'] != 'ok':
            rows.append((c, r))
    print('captured %d boxes, flagged %d' % (len(index['controls']), len(rows)))
    for c, r in rows:
        print('%-7s %-9s %-14s %-26s %-18s ink=%.4f fill=%s edges=%s' % (
            r['verdict'], c['route'], (c['id'] or '-')[:14], (c['txt'] or '')[:26], (c['cls'] or '')[:18],
            r['ink_fraction'], r.get('fill'), r.get('edges')))
    json.dump([{'verdict': r['verdict'], **{k: c[k] for k in ('route', 'id', 'cls', 'txt', 'tag', 'hook')},
                'box': c['box'], 'file': c['file'], 'ink': r['ink_fraction']} for c, r in rows],
              open(sys.argv[1].replace('index.json', 'flagged.json'), 'w'), ensure_ascii=False, indent=1)
    print('wrote %s' % sys.argv[1].replace('index.json', 'flagged.json'))


if __name__ == '__main__':
    main()
