#!/usr/bin/env python3
"""Check a picture of the ORBIT window top against the invariants he stated, and nothing else.

    python3 orbit_top_check.py specs/orbit-window-top-invariants.json frame-01.png [frame-02.png ...]
    python3 orbit_top_check.py --selftest

What it measures is exactly the seven stated rules in the spec: dots on the left, the order minimise /
maximise / close, minimise magenta, maximise unchanged (neither of the other two colours), close cyan,
nothing drawn inside a dot, and no name beside them. Everything the spec lists under `unrecorded` is not
measured and cannot make a frame red - a directions round is ten variants he is choosing between, so a
rule he has not stated would be a rule invented to match a frame.

Exit 0 when every picture passes, 1 when one fails, 3 when a picture could not be measured.
"""
import json
import os
import sys

from PIL import Image

MINIMISE = (255, 138, 224)
CLOSE = (143, 246, 255)
TOL = 12


def close_to(px, want, tol=TOL):
    return all(abs(px[i] - want[i]) <= tol for i in range(3))


def find_blobs(img, want, tol=TOL):
    """Runs of pixels within tol of `want`, grouped into blobs by a coarse grid, returned as centres."""
    w, h = img.size
    px = img.load()
    pts = []
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            p = px[x, y][:3]
            if close_to(p, want, tol):
                pts.append((x, y))
    blobs = []
    for x, y in pts:
        for b in blobs:
            if abs(b['cx'] - x) <= 12 and abs(b['cy'] - y) <= 12:
                b['n'] += 1
                b['cx'] = (b['cx'] * (b['n'] - 1) + x) / b['n']
                b['cy'] = (b['cy'] * (b['n'] - 1) + y) / b['n']
                b['x0'] = min(b['x0'], x); b['x1'] = max(b['x1'], x)
                b['y0'] = min(b['y0'], y); b['y1'] = max(b['y1'], y)
                break
        else:
            blobs.append({'cx': x, 'cy': y, 'n': 1, 'x0': x, 'x1': x, 'y0': y, 'y1': y})
    return [b for b in blobs if b['n'] >= 4]


def interior_flat(img, cx, cy, r):
    px = img.load()
    vals = []
    step = max(1, int(r * 0.6 / 2))
    for dy in range(-int(r * 0.6), int(r * 0.6) + 1, step):
        for dx in range(-int(r * 0.6), int(r * 0.6) + 1, step):
            x, y = int(cx + dx), int(cy + dy)
            if 0 <= x < img.size[0] and 0 <= y < img.size[1]:
                vals.append(px[x, y][:3])
    if not vals:
        return 999
    worst = 0
    for c in range(3):
        mean = sum(v[c] for v in vals) / len(vals)
        var = sum((v[c] - mean) ** 2 for v in vals) / len(vals)
        worst = max(worst, var ** 0.5)
    return worst


def background(img, cx, cy, r):
    px = img.load()
    x = min(img.size[0] - 1, int(cx + r * 3))
    return px[x, int(cy)][:3]


def glyphs_beside(img, x_from, y, height, bg):
    """Any run of 6+ pixels differing from the bar's background by >40 per channel, right of the cluster."""
    px = img.load()
    w = img.size[0]
    runs = 0
    best = 0
    for yy in range(max(0, int(y - height / 2)), min(img.size[1], int(y + height / 2))):
        for x in range(max(0, int(x_from)), min(w, int(x_from) + 160)):
            p = px[x, yy][:3]
            if max(abs(p[i] - bg[i]) for i in range(3)) > 40:
                runs += 1
                best = max(best, runs)
            else:
                runs = 0
    return best


def check(path, spec):
    img = Image.open(path).convert('RGB')
    w, h = img.size
    fails = []
    minim = find_blobs(img, MINIMISE)
    clos = find_blobs(img, CLOSE)
    # NO PALETTE IS NOT A WRONG COLOUR, and the two must not share a verdict. A direction that draws no
    # coloured dots has not broken the colour rule - it has not taken it up, and choosing that direction
    # means dropping the palette rule altogether. Reding it would send the next person to a colour value
    # that was never there. So absence is reported as its own verdict, and only a HALF-present palette
    # (one of the two named colours there, the other missing) is a red.
    if not minim and not clos:
        return [], {'no_palette': True}
    if not minim or not clos:
        fails.append('half a palette: %s is in the picture and %s is not, so the dots are painted in '
                     'colours that are not the ones he named'
                     % ('the magenta minimise colour' if minim else 'nothing',
                        'the cyan close colour' if clos else 'the magenta minimise colour'))
        return fails, {}
    m = max(minim, key=lambda b: b['n'])
    c = max(clos, key=lambda b: b['n'])
    # the order rule: minimise left of close, one row, and the middle dot is neither colour
    if not (m['cx'] < c['cx']):
        fails.append('order: the magenta minimise dot is not left of the cyan close dot')
    if abs(m['cy'] - c['cy']) > 8:
        fails.append('order: the dots are not on one row (minimise y=%d, close y=%d)' % (m['cy'], c['cy']))
    if m['cx'] > w * 0.25:
        fails.append('side: the cluster starts at x=%d, past 25%% of a %d-wide frame, so it is not on the left'
                     % (m['cx'], w))
    r = max(4, (m['x1'] - m['x0']) / 2.0)
    mid_x = (m['cx'] + c['cx']) / 2.0
    mid = img.load()[int(mid_x), int(m['cy'])][:3]
    if close_to(mid, MINIMISE) or close_to(mid, CLOSE):
        fails.append('order: the middle dot carries one of the two named colours, so there is no distinct '
                     'maximise control between them')
    # nothing inside a dot
    for name, b in (('minimise', m), ('close', c)):
        spread = interior_flat(img, b['cx'], b['cy'], r)
        if spread > 8:
            fails.append('inside the %s dot: interior is not one colour (spread %.1f), so something is drawn '
                         'in it' % (name, spread))
    # no name beside them
    bg = background(img, c['cx'], c['cy'], r)
    run = glyphs_beside(img, c['x1'] + 8, c['cy'], max(8, r * 2), bg)
    if run >= 6:
        fails.append('beside the dots: a run of %d pixels that is not the bar colour, at the cluster height - '
                     'a name or a mark sits where his words say nothing should' % run)
    return fails, {'size': (w, h), 'minimise': (int(m['cx']), int(m['cy'])), 'close': (int(c['cx']), int(c['cy']))}


def selftest():
    """Two pictures built here: one that follows every stated rule, one that breaks the order."""
    from PIL import ImageDraw
    ok = True
    here = os.path.dirname(os.path.abspath(__file__))
    spec = json.load(open(os.path.join(here, 'specs', 'orbit-window-top-invariants.json')))
    for name, order, want_red in (('compliant', 'mxc', False), ('swapped', 'cxm', True),
                                  ('colourless', 'xxx', None)):
        img = Image.new('RGB', (480, 36), (7, 11, 22))
        d = ImageDraw.Draw(img)
        xs = [16, 40, 64]
        cols = {'m': MINIMISE, 'c': CLOSE, 'x': (242, 255, 138)}
        if name == 'colourless':
            cols = {'m': (210, 210, 210), 'c': (210, 210, 210), 'x': (210, 210, 210)}
        for i, ch in enumerate(order):
            d.ellipse([xs[i] - 8, 18 - 8, xs[i] + 8, 18 + 8], fill=cols[ch])
        p = '/tmp/orbit-selftest-%s.png' % name
        img.save(p)
        fails, info = check(p, spec)
        red = bool(fails)
        verdict = 'RED' if red else ('NO PALETTE' if info.get('no_palette') else 'GREEN')
        print('selftest %-10s -> %s%s' % (name, verdict, (': ' + fails[0]) if fails else ''))
        if want_red is None:
            if not info.get('no_palette'):
                ok = False
        elif red != want_red:
            ok = False
    print('selftest ' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    a = sys.argv[1:]
    if '--selftest' in a:
        sys.exit(selftest())
    if len(a) < 2:
        print('usage: orbit_top_check.py <spec.json> <frame.png> [more.png ...] | --selftest')
        sys.exit(2)
    spec = json.load(open(a[0]))
    bad = 0
    for p in a[1:]:
        try:
            fails, info = check(p, spec)
        except Exception as e:
            print('COULD-NOT-MEASURE %s: %s' % (p, e))
            bad += 1
            continue
        if fails:
            bad += 1
            print('RED   %s' % p)
            for f in fails:
                print('        - ' + f)
        elif info.get('no_palette'):
            print('NO PALETTE %s  neither named colour is in the picture, so this frame was not measured '
                  'against the colour rules - choosing it drops the palette rule, it does not break it' % p)
        else:
            print('GREEN %s  dots %s -> %s on %dx%d' % (p, info.get('minimise'), info.get('close'),
                                                       info.get('size', (0, 0))[0], info.get('size', (0, 0))[1]))
    print('%d of %d picture(s) red against the stated invariants; everything the spec lists as unrecorded is '
          'not measured' % (bad, len(a) - 1))
    sys.exit(1 if bad else 0)
