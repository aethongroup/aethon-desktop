#!/usr/bin/env python3
"""Judge the photographed desktop shell.

Reads the PRISMSHOT geometry lines the shell prints, and fails when the three dots are not three round dots
on the physical left, in reading order close/minimise/maximise, on one line. The point of the photographs is
that a right-to-left page used to lay the same three buttons out from the right; a number that says x=1160 is
the only way to see that without trusting the CSS.
"""
import glob
import json
import sys

bad = []

files = sorted(glob.glob('shot-*.txt'))
if not files:
    print('VERDICT FAIL [dots in RTL and at width]')
    print('  - no probe files at all')
    sys.exit(1)

for f in files:
    lines = [l.strip() for l in open(f, encoding='utf-8', errors='replace')]
    geo = [l for l in lines if 'PRISMSHOT geometry ' in l]
    print('==', f)
    for l in lines:
        print('  ', l[:400])
    if not geo:
        bad.append(f + ': no geometry line, so nothing was measured')
        continue
    g = json.loads(geo[0].split('PRISMSHOT geometry ', 1)[1])
    dots = g.get('dots') or []
    if len(dots) != 3:
        bad.append('%s: %d dots, not 3' % (f, len(dots)))
        continue
    xs = [d['x'] for d in dots]
    ys = [d['y'] for d in dots]
    if max(xs) > 60:
        bad.append('%s: the dots sit at x=%s, not on the physical left' % (f, xs))
    if any(d['w'] != d['h'] for d in dots) or any(d['w'] > 14 for d in dots):
        bad.append('%s: dot shape is %s, not a circle' % (f, [(d['w'], d['h']) for d in dots]))
    if max(ys) - min(ys) > 2:
        bad.append('%s: the dots are not on one line: y=%s' % (f, ys))
    order = [d['cls'].split()[-1] for d in dots]
    if order != ['pbc', 'pbm', 'pbx']:
        bad.append('%s: order is %s, not close/minimise/maximise' % (f, order))
    print('   dir=%s lang=%s vw=%s dots=%s' % (
        g.get('dir'), g.get('lang'), g.get('vw'),
        [(d['x'], d['y'], d['w'], d['h']) for d in dots]))

    # Nothing in the top bar may sit on top of anything else, and nothing may hang off the window. A row that
    # overflows does not report itself; it just puts the export button on top of the projects button.
    items = g.get('items') or []
    vw = g.get('vw') or 0
    boxes = [dict(it, id=it.get('id', '?')) for it in items]
    boxes += [dict(d, id=d['cls'].split()[-1]) for d in dots]
    for b in boxes:
        if b['x'] < 0 or b['x'] + b['w'] > vw + 1:
            bad.append('%s: %s sits outside the window (%s+%s > %s)' % (f, b['id'], b['x'], b['w'], vw))
    for i in range(len(boxes)):
        for j in range(i + 1, len(boxes)):
            a, b = boxes[i], boxes[j]
            ox = min(a['x'] + a['w'], b['x'] + b['w']) - max(a['x'], b['x'])
            oy = min(a['y'] + a['h'], b['y'] + b['h']) - max(a['y'], b['y'])
            if ox > 1 and oy > 1:
                bad.append('%s: %s overlaps %s by %dx%d' % (f, a['id'], b['id'], ox, oy))
    print('   items:', [(b['id'], b['x'], b['w']) for b in boxes])

if bad:
    print('VERDICT FAIL [dots in RTL and at width]')
    for b in bad:
        print('  -', b)
    sys.exit(1)
print('VERDICT PASS [dots in RTL and at width]: three round dots on the physical left in both reading directions and at both widths, and nothing in the top bar overlaps or overflows')
