#!/usr/bin/env python3
"""Classify every product's viewport heights into the three shapes, and count them.

A viewport height in CSS is written three ways, and each needs a different answer:

  vh only   `height: 100vh`            the room's shape - needs `100dvh` added AFTER it, because a browser that
                                       knows dvh takes the later line and an old one keeps the first.
  dvh only  `height: 100dvh`           maktab's shape - needs the `vh` line added BEFORE it, because a WebView that
                                       predates dvh (the room's harness runs Chromium 101.0.4951.61, where dvh does
                                       not exist) drops the declaration entirely and the element gets no height at all.
  both      `100vh` then `100dvh`      already right, and recorded as right rather than skipped, so the count of
                                       "checked and fine" is visible instead of being indistinguishable from "not looked at".

A sweep that only looks for one shape reports the other two as clean. So this reports, per product, which shape it is in
and how many declarations of each unit it carries, and then the three totals - never a list of the ones that changed.

Usage:
  python3 tools/ci/dvh-sweep.py                 every product under the repository root
  python3 tools/ci/dvh-sweep.py --product maktab
  python3 tools/ci/dvh-sweep.py --json
  python3 tools/ci/dvh-sweep.py --self-test     three planted stylesheets, one per shape

Exit: 0 always when it measured (the shapes are a report, not a gate); 3 when it could not read the tree at all.
"""
import argparse
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# `height: 100vh`, `min-height:calc(100dvh - 48px)`, `max-height: 82svh` - the unit is what matters, not the property.
DECL = re.compile(r'([a-zA-Z-]+)\s*:\s*([^;{}]{0,80}?)(\d+(?:\.\d+)?)(d|s|l)?vh\b')

# Where a product's stylesheets live. A product is the directory that owns them; the sweep does not guess at names, it
# reads every .css file in the tree and groups by the first two path segments, which is how these products are laid out.
SKIP_DIRS = {'.git', 'node_modules', 'dist', 'build', 'out', '.next', 'vendor'}


def stylesheets(root):
    out = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for f in filenames:
            if f.endswith('.css'):
                out.append(os.path.join(dirpath, f))
    return sorted(out)


def product_of(rel):
    parts = rel.split(os.sep)
    if len(parts) >= 3 and parts[0] == 'alhayat-room' and parts[1] == 'maktab':
        return 'maktab'
    return parts[0]


def count(text):
    """{unit: n} for every viewport-height declaration, where unit is 'vh', 'dvh', 'svh' or 'lvh'."""
    out = {}
    for m in DECL.finditer(text):
        unit = (m.group(4) or '') + 'vh'
        out[unit] = out.get(unit, 0) + 1
    return out


def shape(counts):
    plain = counts.get('vh', 0)
    dynamic = counts.get('dvh', 0) + counts.get('svh', 0) + counts.get('lvh', 0)
    if not plain and not dynamic:
        return 'none'
    if dynamic and not plain:
        return 'dvh only'
    if plain and not dynamic:
        return 'vh only'
    return 'both'


def sweep(root=ROOT, only=None):
    per = {}
    for path in stylesheets(root):
        rel = os.path.relpath(path, root)
        prod = product_of(rel)
        if only and prod != only:
            continue
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        c = count(text)
        if not c:
            continue
        slot = per.setdefault(prod, {'files': [], 'counts': {}})
        slot['files'].append(rel)
        for k, v in c.items():
            slot['counts'][k] = slot['counts'].get(k, 0) + v
    for prod, slot in per.items():
        slot['shape'] = shape(slot['counts'])
        slot['files'].sort()
    return per


def self_test():
    cases = [
        ('vh only', 'body{min-height:100vh}\n.card{height:calc(100vh - 48px)}', {'vh': 2}),
        ('dvh only', 'body{min-height:100dvh}\n.sheet{max-height:82dvh}', {'dvh': 2}),
        ('both', 'body{min-height:100vh;min-height:100dvh}', {'vh': 1, 'dvh': 1}),
        ('none', 'body{color:red}', {}),
    ]
    bad = 0
    for want, css, want_counts in cases:
        got_counts = count(css)
        got = shape(got_counts)
        ok = got == want and got_counts == want_counts
        print(('PASS: ' if ok else 'FAIL: ') + '%s -> %s %s' % (want, got, got_counts))
        if not ok:
            bad += 1
    # AND THE ONE THAT MATTERS: a product that writes `100svh` is not "vh only", and a sweep that read the unit as
    # always 'vh' would have called it that and left it alone.
    svh = shape(count('.x{height:100svh}'))
    ok = svh == 'dvh only'
    print(('PASS: ' if ok else 'FAIL: ') + 'svh counts as a dynamic unit, not a plain one -> ' + svh)
    if not ok:
        bad += 1
    print('dvh-sweep self-test: %d of %d cases behaved' % (len(cases) + 1 - bad, len(cases) + 1))
    return 0 if bad == 0 else 1


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('--product')
    ap.add_argument('--json', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    ap.add_argument('--root', default=ROOT)
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    per = sweep(a.root, a.product)
    if not per:
        print('COULD-NOT-RUN: no stylesheet with a viewport height was found under %s, so no product was classified'
              % a.root)
        return 3
    totals = {'vh only': 0, 'dvh only': 0, 'both': 0, 'none': 0}
    for prod in sorted(per):
        totals[per[prod]['shape']] += 1
    if a.json:
        print(json.dumps({'products': per, 'totals': totals}, indent=1, sort_keys=True))
        return 0
    print('dvh-sweep: %d product(s) with a viewport height' % len(per))
    for prod in sorted(per):
        s = per[prod]
        print('  %-24s %-9s %s  (%d file(s): %s)'
              % (prod, s['shape'], ' '.join('%s=%d' % (k, s['counts'][k]) for k in sorted(s['counts'])),
                 len(s['files']), ', '.join(s['files'][:3]) + (' ...' if len(s['files']) > 3 else '')))
    print('dvh-sweep totals: %d vh only, %d dvh only, %d both, %d none'
          % (totals['vh only'], totals['dvh only'], totals['both'], totals['none']))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
