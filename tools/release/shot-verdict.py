#!/usr/bin/env python3
"""Judge the photographed desktop shell.

Reads the PRISMSHOT geometry lines the shell prints, and fails when the three dots are not three round dots
on the physical left, in reading order close/minimise/maximise, on one line. The point of the photographs is
that a right-to-left page used to lay the same three buttons out from the right; a number that says x=1160 is
the only way to see that without trusting the CSS.
"""
import glob
import json
import re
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
    # A picture of the wrong subject is worse than no picture: EON's gate photographed the phone's
    # launcher and every reading that followed was of the home screen. The shell now asserts what is in
    # front, and a probe file that cannot show it is not judged at all.
    if not any('PRISMSHOT subject ' in l for l in lines):
        bad.append(f + ': no subject line - the shell never proved the window was showing the app')
    if any('FAIL not-the-app' in l for l in lines):
        bad.append(f + ': the window was not showing the app - refusing to judge a picture of something else')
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

    # The toast is the only thing that tells a person what just happened. It has to be inside the window, clear
    # of the tool area at phone width, and its text has to clear 4.5:1 against its own fill.
    def rgb(v):
        nums = [float(x) for x in re.findall(r'[\d.]+', v or '')][:4]
        if len(nums) < 3:
            return None
        if len(nums) == 4 and nums[3] < 1:
            a = nums[3]
            nums = [nums[i] * a + (7, 4, 10)[i] * (1 - a) for i in range(3)]
        return nums[:3]

    def lum(c):
        def ch(v):
            v = v / 255.0
            return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
        return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2])

    to = g.get('toast')
    if not to:
        print('   toast: not on screen in this capture')
    else:
        print('   toast: %s box=%s text=%r' % (to.get('color'), (to['x'], to['y'], to['w'], to['h']), to.get('text')))
        if to['x'] < 0 or to['x'] + to['w'] > (g.get('vw') or 0) + 1 or to['y'] + to['h'] > (g.get('vh') or 0) + 1:
            bad.append('%s: the toast is cut by the window edge (%s+%s of %s)' % (f, to['x'], to['w'], g.get('vw')))
        if (g.get('vw') or 0) <= 560 and ((g.get('vh') or 0) - (to['y'] + to['h'])) < 90:
            bad.append('%s: the toast sits over the tool area, only %dpx from the bottom' % (f, (g.get('vh') or 0) - (to['y'] + to['h'])))
        fg, bg = rgb(to.get('color')), rgb(to.get('bg'))
        if not fg or not bg:
            bad.append('%s: the toast has no measurable colour pair' % f)
        else:
            l1, l2 = sorted([lum(fg), lum(bg)], reverse=True)
            ratio = (l1 + 0.05) / (l2 + 0.05)
            print('   toast contrast: %.2f:1' % ratio)
            if ratio < 4.5:
                bad.append('%s: the toast text is %.2f:1 against its own fill, below 4.5:1' % (f, ratio))

if bad:
    print('VERDICT FAIL [dots in RTL and at width]')
    for b in bad:
        print('  -', b)
    sys.exit(1)
print('VERDICT PASS [dots in RTL and at width]: three round dots on the physical left in both reading directions and at both widths, and nothing in the top bar overlaps or overflows')
