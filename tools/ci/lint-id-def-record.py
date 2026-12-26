#!/usr/bin/env python3
"""A product's id definition and the record of it move in the same commit, or the change is refused.

THE FAULT THIS EXISTS FOR, measured on 2026-12-13:

    ident moved from id_def 2 to 3 in tools/release/products.json at 6fa1bdbab, from another lane's tree, at
    18:29. Nothing objected at merge time. At 23:20 LUCID's 1.10.34 cut was refused with

        ident is at id_def 3 and is not in the baseline - a store may not be added to this list

    and twenty minutes went into a file that was correct about everything except a sentence. The ratchet that
    said that (tools/release/id-def-ratchet.mjs) is right and is not replaced here. It runs at release time,
    so the release lane is the one that discovers another lane's edit, and the words it uses describe a new
    store because it cannot tell the two apart.

WHAT THIS CHECKS. For every product in tools/release/products.json that declares id_def, the entry in
tools/release/id-def-baseline.json:

  FAIL  the two disagree, in either direction. A definition that moved without its record is a change nobody
        reviewed, and the record is what every later reader trusts.
  FAIL  products.json declares a definition and the baseline has no entry for the product.
  FAIL  the baseline records a product that products.json no longer declares.

A product that legitimately reaches a higher definition passes, as long as the baseline says so in the same
commit. That is the normal path and it is silent.

Every message names the product, both numbers, and both files, because the fault this replaces was a message
that named none of them.

Exit: 0 the two files agree, 1 they disagree, 3 nothing could be measured.
"""
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import findings  # noqa: E402  the one shape for a finding, shared with every reader of these gates

PRODUCTS = 'tools/release/products.json'
BASELINE = 'tools/release/id-def-baseline.json'

# A gap someone is deliberately holding, named here so it is visible rather than silent. Each entry says why
# it is held and what closes it. An entry that no longer differs is itself a finding: an allowance nobody
# needs is a lie about the state of the tree, and it hides the next real gap behind a stale excuse.
ALLOWED = {}
# EMPTY ON 26 DECEMBER 2026, and cortex is why. The entry here said products.json had moved cortex to 3
# while the baseline still recorded 2, and that the gap was held on purpose because the stale 2 supplied
# the "the list shrank" credit the ratchet needs for --require-shrink. By the time anyone read it, both
# numbers had moved again: products.json said 4 for cortex and 4 for forge, the baseline said 2 for both,
# and the allowance's own sentence described a 3 that no longer existed. Recording both at 4 IS the
# shrink - the below-3 list goes from cortex and forge to empty - so the allowance is spent, and the
# record now says what the tree says. Nothing is below the floor, so --require-shrink has nothing left to
# move; that refusal belongs to the ratchet's rule, not to a stale record kept alive to feed it.


def _stores(doc):
    """Every product that declares id_def, by its top-level key, the same reading the ratchet uses."""
    out = {}
    def walk(o, path):
        if not isinstance(o, dict):
            return
        if 'id_def' in o:
            out[path.lstrip('/').split('/')[0]] = int(o['id_def'])
        for k, v in o.items():
            walk(v, path + '/' + k)
    walk(doc, '')
    return out


def compare(products, baseline, products_path=PRODUCTS, baseline_path=BASELINE):
    """The findings, each naming the product, both numbers and both files."""
    problems = []
    for p in sorted(products):
        if p not in baseline:
            problems.append('%s: %s declares id_def %d and %s has no entry for it. Every product that declares a '
                            'definition is recorded there - add the entry in the commit that moves it.'
                            % (p, products_path, products[p], baseline_path))
        elif baseline[p] != products[p]:
            problems.append('%s: %s says id_def %d and %s records %d. A definition change belongs with its record, '
                            'so update %s in the same commit, or put the definition back.'
                            % (p, products_path, products[p], baseline_path, baseline[p], baseline_path))
    for p in sorted(baseline):
        if p.startswith('_'):
            continue
        if p not in products:
            problems.append('%s: %s records id_def %d and %s no longer declares the product. Remove the entry '
                            'deliberately, not by drift.' % (p, baseline_path, baseline[p], products_path))
    return problems


def _read(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def classify(products, baseline, products_path=PRODUCTS, baseline_path=BASELINE):
    """Split the findings into the ones that fail and the ones held deliberately, and notice a stale excuse."""
    fails, held = [], []
    for p in compare(products, baseline, products_path, baseline_path):
        (held if p.split(':')[0] in ALLOWED else fails).append(p)
    for name in sorted(ALLOWED):
        if name not in products or name not in baseline or products[name] == baseline[name]:
            fails.append('stale allowance: %s - %s and %s agree about it, so remove the entry from ALLOWED in '
                         'this file rather than leaving an excuse that describes nothing'
                         % (name, products_path, baseline_path))
    return fails, held



def _line_of(path, name):
    """The line in the file where this product's entry starts, or 0 when it cannot be found.

    A finding has to name a file and a line: that pair plus the objection is how two runs decide whether a
    defect is the same one, and a finding with no line cannot be compared at all. Zero is what findings.py
    uses for "no position", so an unreadable file never turns into a guessed line one.
    """
    try:
        with open(path, encoding='utf-8') as fh:
            for i, line in enumerate(fh, 1):
                if '"%s"' % name in line:
                    return i
    except OSError:
        pass
    return 0

def check(products_path=PRODUCTS, baseline_path=BASELINE):
    try:
        products = _stores(_read(products_path))
        baseline = {k: v for k, v in _read(baseline_path).items() if not k.startswith('_')}
        baseline = {k: int(v) for k, v in baseline.items()}
    except Exception as e:
        print('COULD-NOT-RUN: %s or %s could not be read (%s), so whether a definition moved was not measured'
              % (products_path, baseline_path, e), file=sys.stderr)
        return 3
    fails, held = classify(products, baseline, products_path, baseline_path)
    for p in held:
        print('note: %s\n      held deliberately: %s' % (p, ALLOWED[p.split(':')[0]]))
    for p in fails:
        # In the shape every reader of these gates expects: <path>:<line>  <objection>, with nothing in front
        # of the path - findings.parse rejects "FAIL: path:12 ...", which is what this gate printed until
        # 2026-12-15, so a defect it found could never be called pre-existing and every push read it as new.
        # The path is products.json and the line is where that product's entry starts, read from the file
        # rather than guessed; 0 when it cannot be found, which is the honest token for "no position".
        findings.emit(products_path, _line_of(products_path, p.split(':', 1)[0]), p)
    if fails:
        print('FAIL: %d product(s) declare a definition %s does not record, each named above'
              % (len(fails), baseline_path))
        return 1
    print('id definitions: %d product(s) declare one; %s agrees with every one of them%s'
          % (len(products), baseline_path, '' if not held else ', with %d held deliberately and named above' % len(held)))
    return 0


def self_test():
    """Every case plants the fault and requires the finding, and the passing case requires silence."""
    cases = []
    with tempfile.TemporaryDirectory() as d:
        def write(products, baseline):
            pp = os.path.join(d, 'products.json')
            bp = os.path.join(d, 'id-def-baseline.json')
            with open(pp, 'w', encoding='utf-8') as f:
                json.dump(products, f)
            with open(bp, 'w', encoding='utf-8') as f:
                json.dump(baseline, f)
            return pp, bp

        def run(products, baseline):
            pp, bp = write(products, baseline)
            return compare(_stores(products), {k: int(v) for k, v in baseline.items() if not k.startswith('_')}, pp, bp)

        def case(name, products, baseline, want_problem, want_words=()):
            got = run(products, baseline)
            ok = (len(got) == 1) if want_problem else (got == [])
            text = ' '.join(got)
            missing = [w for w in want_words if w not in text]
            cases.append((ok and not missing, name, got, missing))

        # the normal path, twice over: nothing to say
        case('two products recorded at the numbers they declare', {'a': {'id_def': 3}, 'b': {'id_def': 2}},
             {'a': 3, 'b': 2}, False)
        # a definition that moved and its record moved with it: the normal path, and it must be silent
        case('a product reaching a higher definition WITH its record updated', {'a': {'id_def': 3}},
             {'a': 3}, False)
        # a definition that moved and the record did not: the fault of 2026-12-13
        case('a product reaching a higher definition without its record', {'a': {'id_def': 3}},
             {'a': 2}, True, ('a:', 'id_def 3', 'records 2'))
        # a definition that moved backwards
        case('a product whose definition went backwards', {'a': {'id_def': 2}},
             {'a': 3}, True, ('a:', 'id_def 2', 'records 3'))
        # a product that declares a definition and has no entry at all
        case('a product with no entry in the baseline', {'a': {'id_def': 3}}, {}, True, ('a:', 'no entry'))
        # a baseline entry whose product is gone
        case('a baseline entry with no product behind it', {}, {'a': 2}, True, ('a:', 'no longer declares'))

    # the allowance: a gap someone is holding passes and is named, and an allowance nobody needs fails
    with tempfile.TemporaryDirectory() as d:
        pp = os.path.join(d, 'products.json')
        bp = os.path.join(d, 'id-def-baseline.json')
        saved = dict(ALLOWED)
        try:
            for pdoc, bdoc, want_fail, want_held, name in (
                    ({'a': {'id_def': 3}}, {'a': 2}, False, True, 'a held gap passes and is named'),
                    ({'a': {'id_def': 3}}, {'a': 3}, True, False, 'an allowance nobody needs is a finding')):
                with open(pp, 'w', encoding='utf-8') as f:
                    json.dump(pdoc, f)
                with open(bp, 'w', encoding='utf-8') as f:
                    json.dump(bdoc, f)
                ALLOWED.clear()
                ALLOWED['a'] = 'held for this case'
                fails, held = classify(_stores(pdoc), bdoc, pp, bp)
                ok = (bool(fails) == want_fail) and (bool(held) == want_held)
                cases.append((ok, name, fails + held, ()))
        finally:
            ALLOWED.clear()
            ALLOWED.update(saved)

    bad = [c for c in cases if not c[0]]
    for ok, name, got, missing in cases:
        if ok:
            print('ok    ' + name)
        else:
            print('FAIL  ' + name + ('' if not missing else ' (the message never said: ' + ', '.join(missing) + ')'))
            for line in got:
                print('        ' + line)
    print(('SELF-TEST PASS: %d cases' % len(cases)) if not bad else ('SELF-TEST FAIL: %d of %d' % (len(bad), len(cases))))
    return 1 if bad else 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    sys.exit(check())
