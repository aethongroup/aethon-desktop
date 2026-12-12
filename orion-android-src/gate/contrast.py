#!/usr/bin/env python3
"""Judge a tile label's contrast against the pixels actually behind it.

The ORION shell agent's rule, 2026-12-08: no tile label's contrast against the pixels
behind it may fall below 4.5:1 at 360 and 390. Then, when the faint plate lands behind
each label, the rule became a baseline: record the ratios the plate produces and go red
only on a regression. Both halves live here.

The measurement is the pixels, not the stylesheet. The gate takes two screenshots of the
same screen: one with the labels painted, one with their colour set to transparent by
bridges.py labels-off. The second one is the background behind the text, exactly as the
compositor made it - wallpaper, plate, grain and all. The text colour comes from the fit
probe's computed style, composited over each background pixel, because a colour with
alpha is not the colour anyone sees.

usage:
  contrast.py --labels reading.json --bare bare.png [--scale 1] [--baseline file.json]
              [--record] [--where 390x844/dark]

Exit 0 pass (or recorded), 1 red, 2 nothing measured.
"""
import argparse
import json
import os
import sys

try:
    from PIL import Image
except Exception:
    print('NOT MEASURED: no image library here, so no pixels were read')
    sys.exit(3)


def parse_color(s):
    s = (s or '').strip()
    if s.startswith('rgb'):
        body = s[s.find('(') + 1:s.rfind(')')]
        parts = [p.strip() for p in body.replace('/', ',').split(',') if p.strip()]
        vals = []
        for p in parts[:4]:
            if p.endswith('%'):
                vals.append(float(p[:-1]) / 100.0)
            else:
                vals.append(float(p))
        while len(vals) < 3:
            vals.append(0.0)
        r, g, b = vals[0], vals[1], vals[2]
        a = vals[3] if len(vals) > 3 else 1.0
        return r, g, b, a
    return None


def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def lum(r, g, b):
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def ratio(fg, bg):
    l1, l2 = lum(*fg), lum(*bg)
    if l1 < l2:
        l1, l2 = l2, l1
    return (l1 + 0.05) / (l2 + 0.05)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--labels', required=True)
    ap.add_argument('--bare', required=True, nargs='+',
                    help='the screen with the glyphs gone and their shadow kept; more than one frame '
                         'is judged frame by frame and the worst kept, which is what a wall that '
                         'animates needs')
    ap.add_argument('--flat', default=[], nargs='*',
                    help='optional: the same screen with the shadow gone too')
    ap.add_argument('--scale', type=float, default=0.0,
                    help='pixels per CSS px; 0 reads it from the fit reading (dpr)')
    ap.add_argument('--baseline', default='')
    ap.add_argument('--record', action='store_true')
    ap.add_argument('--record-missing', action='store_true',
                    help='record labels this baseline has never seen, and judge the rest. Off by '
                         'default: a baseline written from the capture in front of it can never '
                         'catch a regression, and on run 48950563762 that is exactly what it did - '
                         'the landscape rows compared two captures of the same build')
    ap.add_argument('--where', default='')
    ap.add_argument('--floor', type=float, default=4.5)
    a = ap.parse_args()

    try:
        d = json.load(open(a.labels))
    except Exception as e:
        # An empty reading and a malformed one look the same to json.load, and they are different
        # facts: the probe wrote nothing, or it wrote something that is not a reading. Say which, and
        # say how many bytes arrived, because "did not parse" alone sent the next reader to the parser
        # when the file had never been written.
        try:
            size = os.path.getsize(a.labels)
        except OSError:
            size = -1
        if size == 0:
            print('NOT MEASURED: the fit probe wrote an empty reading to %s, so no label was measured' % a.labels)
        elif size < 0:
            print('NOT MEASURED: there is no fit reading at %s, so no label was measured' % a.labels)
        else:
            print('NOT MEASURED: the fit reading at %s did not parse (%s), so no label was measured'
                  % (a.labels, e))
        return 3
    if not a.scale:
        try:
            a.scale = float(d.get('dpr') or 1)
        except Exception:
            a.scale = 1.0
    labels = d.get('labels') or []
    if not labels:
        print('NOT MEASURED: the fit probe reported no tile labels, so contrast was not measured')
        return 3
    frames = []
    for p in a.bare:
        if not os.path.exists(p):
            print('NOT MEASURED: no screenshot of the background behind the labels (%s)' % p)
            return 3
        frames.append(Image.open(p).convert('RGB'))
    img = frames[0]
    W, H = img.size
    frame_px = [f.load() for f in frames]
    flats = []
    for p in (a.flat or []):
        if not os.path.exists(p):
            print('NOT MEASURED: the flat screenshot (shadow removed) is missing (%s)' % p)
            return 3
        fi = Image.open(p).convert('RGB')
        if fi.size != (W, H):
            print('NOT MEASURED: the two screenshots are different sizes (%s and %s)'
                  % (fi.size, (W, H)))
            return 3
        flats.append(fi.load())

    # The baseline key is built from the reading itself - size, theme and language - so the
    # on-device gate and the live harness land on the same key for the same screen. A
    # hand-written key would drift and the baseline would silently stop matching.
    # The renderer is part of the key: a label's rect depends on the font the renderer
    # picks, and Chrome on a desktop and the Android WebView are two different rulers.
    # Comparing a device rect against a desktop rect would invent a layout shift.
    ua = (d.get('ua') or '')
    if not ua:
        print('NOT MEASURED: the reading carries no user agent, so the renderer behind these '
              'rects is unknown and a rect baseline could not be trusted')
        return 3
    tag = 'android' if ('Android' in ua or ' wv' in ua) else 'chrome'
    key_prefix = '%sx%s-%s-%s-%s' % (d.get('vw'), d.get('vh'), d.get('theme'),
                                     d.get('lang') or 'x', tag)
    where = a.where or key_prefix
    rows = []
    for L in labels:
        col = parse_color(L.get('c'))
        if not col:
            print('NOT MEASURED: label %r has a colour this judge cannot read: %r'
                  % (L.get('t'), L.get('c')))
            return 3
        x0 = int(round(L['x'] * a.scale))
        y0 = int(round(L['y'] * a.scale))
        x1 = int(round((L['x'] + L['w']) * a.scale))
        y1 = int(round((L['y'] + L['h']) * a.scale))
        x0, y0 = max(0, x0), max(0, y0)
        x1, y1 = min(W, x1), min(H, y1)
        if x1 - x0 < 2 or y1 - y0 < 2:
            print('NOT MEASURED: label %r falls outside the screenshot' % (L.get('t'),))
            return 3
        r, g, b, al = col
        # Every frame on its own, then the worst frame is the label's reading. A frame is a wall
        # state a person actually sees; combining pixels across frames would mix two states that
        # never appeared together.
        per = []
        for fpx in frame_px:
            rs = []
            for y in range(y0, y1):
                for x in range(x0, x1):
                    br, bg_, bb = fpx[x, y]
                    fg = (r * al + br * (1 - al), g * al + bg_ * (1 - al), b * al + bb * (1 - al))
                    rs.append(ratio(fg, (br, bg_, bb)))
            rs.sort()
            per.append(rs)
        n = len(per[0])
        wf = min(range(len(per)), key=lambda i: per[i][int(n * 0.05)])
        rs = per[wf]
        fs = []
        for fpx in flats:
            cur = []
            for y in range(y0, y1):
                for x in range(x0, x1):
                    fr, fg_, fb = fpx[x, y]
                    ff = (r * al + fr * (1 - al), g * al + fg_ * (1 - al),
                          b * al + fb * (1 - al))
                    cur.append(ratio(ff, (fr, fg_, fb)))
            cur.sort()
            fs.append(cur[int(n * 0.05)])
        rows.append({'label': L.get('t'), 'min': rs[0], 'p05': rs[int(n * 0.05)],
                     'median': rs[n // 2], 'px': n, 'color': L.get('c'),
                     'rect': [L.get('x'), L.get('y'), L.get('w'), L.get('h')],
                     'sh': L.get('sh'), 'bg': L.get('bg'), 'bgi': L.get('bgi'),
                     'flat': (min(fs) if fs else None), 'frame': wf + 1,
                     'frames': len(per)})

    rows.sort(key=lambda r: r['p05'])
    if len(frames) > 1 or len(flats) > 1:
        print('contrast at %s: %d frame(s) of the wall judged one at a time, the worst kept'
              % (where, max(len(frames), len(flats))))
    else:
        print('contrast at %s (text colour against the pixels behind it)' % where)
    for r in rows:
        extra = ''
        if r.get('flat') is not None:
            extra = '  without the shadow %5.2f' % r['flat']
        print('  %-24s min %5.2f  p05 %5.2f  median %5.2f  (%d px, %s)%s'
              % (r['label'], r['min'], r['p05'], r['median'], r['px'], r['color'], extra))

    with_shadow = [r for r in rows if (r.get('sh') or 'none') != 'none']
    with_bg = [r for r in rows
               if (r.get('bg') or '').replace(' ', '') not in ('', 'rgba(0,0,0,0)',
                                                              'transparent')
               or (r.get('bgi') or 'none') != 'none']
    print('  labels carrying a text shadow: %d of %d' % (len(with_shadow), len(rows)))
    if with_bg:
        print('  labels painting their own background: %s'
              % ', '.join('%s %s' % (r['label'], r.get('bg')) for r in with_bg[:4]))
    else:
        print('  no label paints its own background')

    baseline = {}
    if a.baseline and os.path.exists(a.baseline):
        try:
            baseline = json.load(open(a.baseline))
        except Exception:
            baseline = {}

    if a.record_missing and a.baseline and not a.record:
        added = 0
        for r in rows:
            k = '%s|%s' % (key_prefix, r['label'])
            if k not in baseline:
                baseline[k] = round(r['p05'], 3)
                if r.get('flat') is not None:
                    baseline['%s|flat|%s' % (key_prefix, r['label'])] = round(r['flat'], 3)
                baseline['%s|rect|%s' % (key_prefix, r['label'])] = r['rect']
                added += 1
        if added:
            json.dump(baseline, open(a.baseline, 'w'), indent=1, sort_keys=True)
            print('  recorded %d label(s) this baseline had never seen, under %s'
                  % (added, key_prefix))
            rows_unrecorded = []
        else:
            rows_unrecorded = []

    if a.record:
        if a.baseline:
            keys = []
            for r in rows:
                k = '%s|%s' % (key_prefix, r['label'])
                baseline[k] = round(r['p05'], 3)
                keys.append('%s %.2f' % (k, r['p05']))
                if r.get('flat') is not None:
                    baseline['%s|flat|%s' % (key_prefix, r['label'])] = round(r['flat'], 3)
                baseline['%s|rect|%s' % (key_prefix, r['label'])] = r['rect']
            json.dump(baseline, open(a.baseline, 'w'), indent=1, sort_keys=True)
            # Which keys, not just how many: the file this writes is meant to be read, checked and
            # committed by a person, and a count alone does not say what they are committing.
            print('recorded %d label(s) into %s, under %s:' % (len(rows), a.baseline, key_prefix))
            for k in keys:
                print('  %s' % k)
        else:
            print('nothing recorded: no --baseline file was given')
        return 0

    under = [r for r in rows if r['p05'] < a.floor]
    regressions = []
    unbaselined = []
    moved = []
    for r in rows:
        k = '%s|%s' % (key_prefix, r['label'])
        if k in baseline:
            was = baseline[k]
            if r['p05'] < was - 0.2:
                regressions.append((r, was))
        else:
            unbaselined.append(r)
        fk = '%s|flat|%s' % (key_prefix, r['label'])
        if fk in baseline and r.get('flat') is not None:
            if r['flat'] < baseline[fk] - 0.2:
                regressions.append(({'label': r['label'] + ' (without the shadow)',
                                     'p05': r['flat']}, baseline[fk]))
        rk = '%s|rect|%s' % (key_prefix, r['label'])
        if rk in baseline and baseline[rk] and r['rect']:
            was = baseline[rk]
            now = r['rect']
            if any(abs(int(now[i]) - int(was[i])) > 1 for i in range(4)):
                moved.append((r['label'], was, now))

    for r in under:
        print('under %s:1 - %s at %.2f' % (a.floor, r['label'], r['p05']))
    if unbaselined:
        print('%d label(s) have no baseline yet: %s'
              % (len(unbaselined), ', '.join(r['label'] for r in unbaselined)))
    if moved:
        print('FAIL: at %s %d label(s) moved, which a text shadow must not do: %s'
              % (where, len(moved),
                 '; '.join('%s %s was %s' % (t, n, w) for t, w, n in moved)))
        return 1
    if regressions:
        print('FAIL: at %s %d label(s) regressed against the baseline: %s'
              % (where, len(regressions),
                 '; '.join('%s %.2f was %.2f' % (r['label'], r['p05'], was)
                           for r, was in regressions)))
        return 1
    # A key with no committed baseline is not a pass and not a red: nothing was compared. Recording
    # it here would make the row's own capture its baseline, which is how a row stops being able to
    # catch anything. The run ends as COULD-NOT-RUN and names the keys, so the next person knows
    # exactly what to record and commit.
    if unbaselined:
        print('COULD-NOT-RUN: %d label(s) at %s have no committed baseline, so this row compared '
              'nothing: %s'
              % (len(unbaselined), where,
                 ', '.join('%s|%s' % (key_prefix, r['label']) for r in unbaselined)))
        print('              To create one on purpose, run with --record-missing (or --record) and '
              'commit %s.' % (a.baseline or 'the baseline file'))
        return 3
    print('PASS: at %s no label regressed against the baseline (worst p05 %.2f, %s)'
          % (where, rows[0]['p05'], rows[0]['label']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
