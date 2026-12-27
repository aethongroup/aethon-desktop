#!/usr/bin/env python3
"""Classify every product's viewport heights into four shapes, per selector, and count them.

A viewport height in CSS is written two ways, and the fallback only works in one order:

  vh only     `height: 100vh`                     needs `100dvh` added AFTER it - a browser that knows dvh takes the
                                                  later declaration and an old one keeps the first.
  dvh only    `height: 100dvh`                    needs the `vh` line added BEFORE it - the room's harness runs
                                                  Chromium 101.0.4951.61, which predates dvh, so a dvh-only
                                                  declaration is dropped and the element gets no height at all.
  both        `100vh` then `100dvh`               already right, and counted as right rather than skipped, so the
                                                  number of "checked and fine" is visible instead of being
                                                  indistinguishable from "not looked at".
  wrong order `100dvh` then `100vh`               the fallback is backwards: the later plain `vh` wins on every
                                                  modern browser, so the dvh line is dead and the page behaves as
                                                  if it were never added. A count of units cannot see this -
                                                  that is why it is its own category and not folded into "both".

Counting units is not the same as checking the pair. A product with dvh=8 vh=31 can still carry a selector whose pair is
backwards, and a sweep that only reports the totals calls it clean. So every pair is read per selector: same selector,
same property, and the order of the two declarations is what decides the category.

Usage:
  python3 tools/ci/dvh-sweep.py                 every product under the repository root
  python3 tools/ci/dvh-sweep.py --product maktab
  python3 tools/ci/dvh-sweep.py --json
  python3 tools/ci/dvh-sweep.py --wrong-order    only the selectors whose fallback is backwards
  python3 tools/ci/dvh-sweep.py --self-test     planted stylesheets, one per shape, including a backwards pair

Exit: 0 when it measured; 3 when it could not read the tree at all.
"""
import argparse
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# `height: 100vh`, `min-height:calc(100dvh - 48px)`, `max-height: 82svh` - the unit is what matters, not the property.
DECL = re.compile(r'([a-zA-Z-]+)\s*:\s*([^;{}]{0,80}?)(\d+(?:\.\d+)?)(d|s|l)?vh\b')
COMMENT = re.compile(r'/\*.*?\*/', re.S)
BLOCK = re.compile(r'([^{}]+)\{([^{}]*)\}')
SKIP_DIRS = {'.git', 'node_modules', 'dist', 'build', 'out', '.next', 'vendor'}

DYNAMIC = ('dvh', 'svh', 'lvh')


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


def unit_of(m):
    return (m.group(4) or '') + 'vh'


def _parse(selector, chunk):
    out = []
    for d in DECL.finditer(chunk):
        out.append((selector, d.group(1).lower(), unit_of(d)))
    return out


def declarations(text):
    """[(selector, property, unit)] in source order, every declaration once.

    A brace-tracking scan rather than a block regex, because the regex form silently dropped declarations and a sweep
    that loses two of them still prints a clean total: the first version of this file counted 8 dvh in alhayat-room by
    scanning the whole text and 6 by matching blocks, and the difference was never a property of the stylesheet. One
    scanner feeds both the unit counts and the pairs, so the two numbers cannot disagree again.
    """
    text = COMMENT.sub('', text)
    stack = []
    buf = ''
    out = []
    for ch in text:
        if ch == '{':
            stack.append(' '.join(buf.split()))
            buf = ''
        elif ch == '}':
            if buf.strip() and stack:
                out.extend(_parse(stack[-1], buf))
            buf = ''
            if stack:
                stack.pop()
        elif ch == ';':
            if stack and buf.strip():
                out.extend(_parse(stack[-1], buf))
            buf = ''
        else:
            buf += ch
    return out


def pairs(text):
    """[(selector, property, [units in source order])] for every selector that declares a viewport height.

    A selector's declaration order is what decides whether the fallback works, so the units are kept in the order the
    file writes them, per property. `height:100vh;min-height:100dvh` is two properties and two independent pairs, which
    is why the property is part of the key and not just the selector.
    """
    grouped = {}
    order = []
    for selector, prop, unit in declarations(text):
        key = (selector, prop)
        if key not in grouped:
            grouped[key] = []
            order.append(key)
        grouped[key].append(unit)
    out = []
    for selector, prop in order:
        units = grouped[(selector, prop)]
        if any(u == 'vh' for u in units) or any(u in DYNAMIC for u in units):
            out.append((selector, prop, units))
    return out


def classify(units):
    plain = [i for i, u in enumerate(units) if u == 'vh']
    dyn = [i for i, u in enumerate(units) if u in DYNAMIC]
    if dyn and not plain:
        return 'dvh only'
    if plain and not dyn:
        return 'vh only'
    if not plain and not dyn:
        return 'none'
    # both units present: the first plain vh has to come before the first dynamic one, or the fallback is backwards.
    return 'both' if plain[0] < dyn[0] else 'wrong order'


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
        found = pairs(text)
        if not found:
            continue
        slot = per.setdefault(prod, {'files': [], 'counts': {}, 'pairs': [], 'wrong': []})
        if rel not in slot['files']:
            slot['files'].append(rel)
        for selector, prop, units in found:
            shape = classify(units)
            slot['counts'][shape] = slot['counts'].get(shape, 0) + 1
            for u in units:
                slot['counts'][u] = slot['counts'].get(u, 0) + 1
            if shape == 'wrong order':
                slot['wrong'].append({'file': rel, 'selector': selector, 'property': prop, 'units': units})
            slot['pairs'].append({'file': rel, 'selector': selector, 'property': prop, 'units': units, 'shape': shape})
    for slot in per.values():
        slot['files'].sort()
        # the product's own shape is the worst thing in it: a backwards pair anywhere outranks a clean total, because
        # that pair is a live defect on the selector it sits on.
        for shape in ('wrong order', 'dvh only', 'vh only', 'both'):
            if slot['counts'].get(shape):
                slot['shape'] = shape
                break
        else:
            slot['shape'] = 'none'
    return per


def self_test():
    cases = [
        ('vh only', '.a{min-height:100vh}', 1),
        ('dvh only', '.a{min-height:100dvh}', 1),
        ('both', '.a{height:100vh;height:100dvh}', 1),
        ('wrong order', '.a{height:100dvh;height:100vh}', 1),
        ('dvh only', '.a{height:100svh}', 1),
    ]
    bad = 0
    for want, css, want_n in cases:
        got = [classify(u) for _, _, u in pairs(css)]
        ok = got == [want] * want_n
        print(('PASS: ' if ok else 'FAIL: ') + '%s -> %s' % (want, got))
        if not ok:
            bad += 1
    # TWO PROPERTIES, TWO PAIRS: one right and one backwards must not be averaged into "both".
    got = sorted(classify(u) for _, _, u in pairs('.a{height:100vh;height:100dvh;min-height:100dvh;min-height:100vh}'))
    ok = got == ['both', 'wrong order']
    print(('PASS: ' if ok else 'FAIL: ') + 'two properties on one selector are two pairs -> %s' % got)
    if not ok:
        bad += 1
    # A COMMENTED-OUT DECLARATION IS NOT A DECLARATION.
    got = [classify(u) for _, _, u in pairs('.a{/* height:100vh; */ height:100dvh}')]
    ok = got == ['dvh only']
    print(('PASS: ' if ok else 'FAIL: ') + 'a commented declaration is not counted -> %s' % got)
    if not ok:
        bad += 1
    total = len(cases) + 2
    print('dvh-sweep self-test: %d of %d cases behaved' % (total - bad, total))
    return 0 if bad == 0 else 1


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('--product')
    ap.add_argument('--json', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    ap.add_argument('--wrong-order', action='store_true')
    ap.add_argument('--root', default=ROOT)
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    per = sweep(a.root, a.product)
    if not per:
        print('COULD-NOT-RUN: no stylesheet with a viewport height was found under %s, so no product was classified'
              % a.root)
        return 3
    totals = {'vh only': 0, 'dvh only': 0, 'both': 0, 'wrong order': 0}
    for slot in per.values():
        for k in totals:
            totals[k] += slot['counts'].get(k, 0)
    if a.json:
        print(json.dumps({'products': per, 'totals': totals}, indent=1, sort_keys=True))
        return 0
    if a.wrong_order:
        n = 0
        for prod in sorted(per):
            for w in per[prod]['wrong']:
                n += 1
                print('%s  %s  %s: %s' % (prod, w['file'], w['selector'], ' -> '.join(w['units'])))
        print('dvh-sweep: %d selector(s) with the fallback backwards' % n)
        return 0
    print('dvh-sweep: %d product(s) with a viewport height' % len(per))
    for prod in sorted(per):
        s = per[prod]
        units = ' '.join('%s=%d' % (k, s['counts'][k]) for k in ('vh', 'dvh', 'svh', 'lvh') if s['counts'].get(k))
        shapes = ' '.join('%s=%d' % (k, s['counts'][k]) for k in ('vh only', 'dvh only', 'both', 'wrong order')
                          if s['counts'].get(k))
        print('  %-16s %-12s %-22s %s' % (prod, s['shape'], shapes, units))
    print('dvh-sweep totals: %d vh only, %d dvh only, %d both, %d wrong order'
          % (totals['vh only'], totals['dvh only'], totals['both'], totals['wrong order']))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
