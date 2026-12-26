#!/usr/bin/env python3
"""A carrier's id_def must be the definition its id was derived under.

usage: carrier-id-def.py [--root DIR] [--product NAME]... [--self-test]

THE FAULT THIS EXISTS FOR, measured 2026-12-26 at 00:33 EET on aethon-desktop main: ident-web/version.json
carried build v00b9415 with id_def 6, while that id had been derived under definition 4 - build-id.py
resolves a product's number as "explicit flag, else the product's declared id_def in products.json, else
ID_DEF", and products.json declares 4 for ident, lucid, cortex and alhayat-room. The deploy rewrote the
served record to id_def 4 from the same declaration, so the repository and the site labelled one id two
different ways. lucid-web/version.json carried no id_def at all.

Two ids are only comparable when both were produced by the same definition, and the number beside an id is
what a later reader trusts to decide that. A number written by a different rule than the one that produced
the id is worse than no number: it makes an incomparable pair look comparable.

WHERE IT COMES FROM. tools/release/stamp-build.mjs asked build-id.py for `--current-def`, which answers
"what is the newest definition this tool knows" - not "what definition is this product stamped under". The
two stopped being the same number when ID_DEF moved ahead of the per-product declarations. The fix in that
file is to ask the same question the derivation asks; this file is the assertion that notices if any writer
ever asks the other one again.

WHAT IT CHECKS. For every product whose products.json entry declares a served web tree, and for each of
those trees present in this checkout:

  0  the carrier's id_def is the number build-id.py resolves for that product
  1  the carrier names a different number, or names none at all
  3  nothing could be measured: no carrier in the tree (a build writes it), or the resolver did not answer

A tree that is not in this checkout is named as not measured, never skipped silently.
"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PRODUCTS = os.path.join(HERE, 'products.json')
RESOLVER = os.path.join(HERE, 'build-id.py')


def resolved_def(product, resolver=None):
    resolver = resolver or RESOLVER
    r = subprocess.run([sys.executable, resolver, product, '--resolved-def'],
                       capture_output=True, text=True)
    out = (r.stdout or '').strip()
    if r.returncode != 0 or not out.isdigit():
        return None, 'build-id.py answered %r (exit %d): %s' % (out, r.returncode, (r.stderr or '').strip()[-200:])
    return int(out), None


def carrier_of(root, served):
    """The file in a served tree that records the definition beside the id, or None."""
    d = os.path.join(root, served)
    if not os.path.isdir(d):
        return None, 'not in this checkout'
    p = os.path.join(d, 'version.json')
    if not os.path.exists(p):
        return None, 'no version.json in the tree - a build writes it'
    return p, None


def check_product(product, spec, root):
    """(verdict, message) where verdict is 'ok', 'fail' or 'notmeasured'."""
    served = ((spec.get('web') or {}).get('build') or {}).get('served') or []
    if not served:
        return 'notmeasured', '%s declares no web.build.served, so there is no carrier to read' % product
    want, err = resolved_def(product)
    if err:
        return 'notmeasured', '%s: the definition could not be resolved - %s' % (product, err)
    seen = 0
    problems = []
    notes = []
    for tree in served:
        p, why = carrier_of(root, tree)
        if p is None:
            notes.append('%s: %s' % (tree, why))
            continue
        seen += 1
        try:
            doc = json.load(open(p, encoding='utf-8'))
        except Exception as e:
            problems.append('%s: version.json is unreadable (%s)' % (tree, e))
            continue
        got = doc.get('id_def')
        if got is None:
            problems.append('%s: version.json names no id_def, so the definition its id came from cannot be '
                            'answered (it resolves %d here)' % (tree, want))
        elif int(got) != want:
            problems.append('%s: version.json says id_def %s, and build-id.py resolves %d for %s - the number '
                            'beside the id was written by a different rule than the one that produced it'
                            % (tree, got, want, product))
    if problems:
        return 'fail', '; '.join(problems)
    if not seen:
        return 'notmeasured', '%s: %s' % (product, '; '.join(notes) or 'no served tree present')
    return 'ok', '%s: id_def %d is the definition the derivation used (%s)' % (product, want, ', '.join(served))


def self_test():
    import tempfile
    bad = 0
    n = 0
    with tempfile.TemporaryDirectory() as d:
        root = os.path.join(d, 'root')
        served = 'p-web'
        os.makedirs(os.path.join(root, served))
        spec = {'web': {'build': {'served': [served]}}}

        def write(doc):
            json.dump(doc, open(os.path.join(root, served, 'version.json'), 'w'))

        def run():
            return check_product('p', spec, root)

        def case(label, want_verdict, write_doc=None, resolver_value=None, expect_in=''):
            nonlocal bad, n
            n += 1
            if write_doc is not None:
                write(write_doc)
            global RESOLVER
            saved = RESOLVER
            if resolver_value is not None:
                fake = os.path.join(d, 'resolver.py')
                open(fake, 'w').write('import sys\nprint(%d)\n' % resolver_value)
                RESOLVER = fake
            verdict, msg = run()
            RESOLVER = saved
            if verdict != want_verdict or (expect_in and expect_in not in msg):
                bad += 1
                print('SELF-TEST FAIL %s: got %r %r, wanted %r containing %r' % (label, verdict, msg, want_verdict, expect_in))
            else:
                print('PASS self-test: %s' % label)

        case('a carrier that names the resolved definition passes', 'ok',
             {'build': 'v00b9415', 'id_def': 4}, 4, 'id_def 4')
        case('a carrier labelled with the tool\'s newest definition is refused', 'fail',
             {'build': 'v00b9415', 'id_def': 6}, 4, 'says id_def 6')
        case('a carrier that names no definition is refused', 'fail',
             {'build': 'v00b9415'}, 4, 'names no id_def')
        case('a resolver that cannot answer is not measured, not a pass', 'notmeasured', None, None)
        os.remove(os.path.join(root, served, 'version.json'))
        case('a tree with no carrier is not measured and says why', 'notmeasured', None, None)
    if bad:
        print('SELF-TEST FAILED: %d of %d cases did not behave' % (bad, n))
        return 1
    print('SELF-TEST PASS: %d cases - agreement passes, a different number fails naming both, a carrier with no '
          'number fails, and an unreadable or absent carrier is not measured rather than green' % n)
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    root = '.'
    only = []
    i = 0
    while i < len(argv):
        if argv[i] == '--root':
            root = argv[i + 1]
            i += 2
        elif argv[i] == '--product':
            only.append(argv[i + 1])
            i += 2
        else:
            print('COULD-NOT-RUN: usage is carrier-id-def.py [--root DIR] [--product NAME]... [--self-test]')
            return 3
    spec = json.load(open(PRODUCTS, encoding='utf-8'))
    products = only or [k for k, v in spec.items() if isinstance(v, dict) and not k.startswith('_')]
    fails = 0
    measured = 0
    for product in products:
        if product not in spec:
            print('NOT MEASURED  %s: products.json has no such product' % product)
            continue
        verdict, msg = check_product(product, spec[product], root)
        if verdict == 'ok':
            measured += 1
            print('ok            %s' % msg)
        elif verdict == 'fail':
            fails += 1
            print('FAIL          %s' % msg)
        else:
            print('NOT MEASURED  %s' % msg)
    if fails:
        print('FAIL: %d product(s) carry an id_def that is not the definition their id was derived under' % fails)
        return 1
    if not measured:
        print('COULD-NOT-RUN: no carrier could be read in %s, so nothing about id_def was measured' % root)
        return 3
    print('PASS: %d carrier(s) name the definition their id was derived under' % measured)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
