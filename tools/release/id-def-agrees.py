#!/usr/bin/env python3
"""The id_def a deploy records must be the one the tree was stamped under.

usage: id-def-agrees.py <product> [--products PATH] [--resolver PATH] [--self-test]

Why this is its own file with its own fixtures: the rule it enforces used to be four lines of inline
python inside LUCID's deploy, comparing products.json's declared id_def against `build-id.py
--current-def`. That comparison asks the wrong question - --current-def prints the tool's newest
definition, not the definition a product is stamped under - and on 2026-12-22 the two stopped being
the same number when ID_DEF moved to 5 for PRISM alone (c74cb13). LUCID declares 4, derives its ids
under 4, and the deploy refused every run with "which definition stamped this build cannot be
answered": a guard reporting a fault that was not there.

A check nobody has seen fail is a check nobody can trust, so --self-test plants both states and
requires both answers.
"""
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))


def declared_def(products_path, product):
    spec = json.load(open(products_path, encoding='utf-8'))
    if product not in spec:
        return None, 'products.json has no %s entry' % product
    entry = ((spec[product].get('web') or {}).get('build') or {})
    val = entry.get('id_def')
    if val is None:
        return None, '%s declares no id_def in products.json' % product
    return int(val), None


def resolved_def(resolver, product):
    if resolver is None:
        resolver = os.path.join(HERE, 'build-id.py')
    cmd = [sys.executable, resolver, product, '--resolved-def'] if resolver.endswith('.py') else [resolver, product]
    r = subprocess.run(cmd, capture_output=True, text=True)
    out = (r.stdout or '').strip()
    if r.returncode != 0 or not out.isdigit():
        return None, 'the resolver answered %r (exit %d): %s' % (out, r.returncode, (r.stderr or '').strip()[-300:])
    return int(out), None


def check(product, products_path, resolver):
    """Returns (exit code, message). 0 agree, 1 disagree, 3 could not be answered."""
    dec, err = declared_def(products_path, product)
    if err:
        return 3, 'COULD-NOT-RUN [id-def]: %s, so nothing about which definition stamped this build was measured' % err
    res, err = resolved_def(resolver, product)
    if err:
        return 3, 'COULD-NOT-RUN [id-def]: %s, so the definition %s is stamped under is unknown' % (err, product)
    if dec != res:
        return 1, ('FAIL [id-def]: %s declares id_def %d in products.json and build-id.py resolves %d for it, so '
                   'which definition stamped this build cannot be answered. Refusing to write a number that '
                   'disagrees with the derivation.' % (product, dec, res))
    return 0, 'PASS [id-def]: %s declares id_def %d and build-id.py resolves %d for it, so the number written beside the id is the one the id was derived under' % (product, dec, res)


def self_test():
    bad = 0
    n = 0
    with tempfile.TemporaryDirectory() as d:
        products = os.path.join(d, 'products.json')
        resolver = os.path.join(d, 'resolver.py')
        json.dump({'p': {'web': {'build': {'id_def': 4}}}}, open(products, 'w'))
        # a resolver that answers 5: the product declares 4, so this must go red
        open(resolver, 'w').write('import sys\nprint(5)\n')
        rc, msg = check('p', products, resolver)
        n += 1
        if rc == 1 and 'declares id_def 4' in msg and 'resolves 5' in msg:
            print('PASS self-test: declares-4-resolves-5 -> exit 1, and it says which two numbers disagree')
        else:
            bad += 1
            print('SELF-TEST FAIL declares-4-resolves-5: exit %d, said %r' % (rc, msg))
        # a resolver that agrees: the same declaration must pass
        open(resolver, 'w').write('import sys\nprint(4)\n')
        rc, msg = check('p', products, resolver)
        n += 1
        if rc == 0 and 'resolves 4' in msg:
            print('PASS self-test: declares-4-resolves-4 -> exit 0, and it names both numbers')
        else:
            bad += 1
            print('SELF-TEST FAIL declares-4-resolves-4: exit %d, said %r' % (rc, msg))
        # a resolver that cannot answer is a could-not-run, never a pass and never a disagreement
        open(resolver, 'w').write('import sys\nsys.stderr.write("no products.json here\\n")\nsys.exit(2)\n')
        rc, msg = check('p', products, resolver)
        n += 1
        if rc == 3 and 'COULD-NOT-RUN' in msg:
            print('PASS self-test: resolver-fails -> exit 3, and it says the question was not answered')
        else:
            bad += 1
            print('SELF-TEST FAIL resolver-fails: exit %d, said %r' % (rc, msg))
        # a product the spec does not carry is the same kind of nothing
        rc, msg = check('absent', products, resolver)
        n += 1
        if rc == 3 and 'no absent entry' in msg:
            print('PASS self-test: unknown-product -> exit 3, and it names the missing entry')
        else:
            bad += 1
            print('SELF-TEST FAIL unknown-product: exit %d, said %r' % (rc, msg))
    if bad:
        print('SELF-TEST FAILED: %d of %d cases did not behave' % (bad, n))
        return 1
    print('SELF-TEST PASS: %d cases - agreement passes, disagreement fails naming both numbers, and a resolver '
          'that cannot answer is a could-not-run rather than either verdict' % n)
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    args = [a for a in argv[1:]]
    product = None
    products = os.path.join(HERE, 'products.json')
    resolver = None
    i = 0
    while i < len(args):
        a = args[i]
        if a == '--products':
            products = args[i + 1]; i += 2; continue
        if a == '--resolver':
            resolver = args[i + 1]; i += 2; continue
        if product is None:
            product = a; i += 1; continue
        return 2
    if product is None:
        sys.stderr.write('usage: id-def-agrees.py <product> [--products PATH] [--resolver PATH] [--self-test]\n')
        return 2
    rc, msg = check(product, products, resolver)
    print(msg, file=sys.stdout if rc == 0 else sys.stderr)
    return rc


if __name__ == '__main__':
    sys.exit(main(sys.argv))
