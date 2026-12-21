#!/usr/bin/env python3
"""Read lang-probe-products.json and say which products the language probe can measure today.

The probe is tools/qa/lang-probe.js and it is already parameterised; what was missing was one place that says
which products it can be pointed at, and one that says which it cannot. The audit's row 21 is "98 languages,
every one works" being a count of packs rather than of behaviour: a product that is silently absent from a green
table is how that count stayed unchallenged, so an unpointed product is NAMED with what it needs.

  lang-probe-run.py --matrix        the pointed products, as the JSON a workflow matrix takes
  lang-probe-run.py --unmeasured    one line per product that cannot be measured, and why
  lang-probe-run.py --selftest      the cases, none of them needing the network

Exit: 0 the question was answered, 3 nothing could be measured, 1 the file is wrong.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(HERE, 'lang-probe-products.json')
# What a pointed entry must name: the artefact the probe loads, and how to ask the running page. The probe
# itself is a file path, because the probe for this behaviour is the app lane's (tools/probe/lang-persistence.py)
# and there is deliberately no second one.
REQUIRED = ('payload_tag', 'payload_asset', 'payload_sha256', 'app_dir', 'probe', 'port', 'cases')


def load(path=CONFIG):
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)


def pointed(decl):
    return [p for p in decl['products'] if p.get('pointed')]


def unpointed(decl):
    return [p for p in decl['products'] if not p.get('pointed')]


def problems(decl):
    """A pointed entry missing a field is a probe that would run and measure nothing. Refuse it by name."""
    out = []
    for p in pointed(decl):
        missing = [k for k in REQUIRED if not p.get(k)]
        if missing:
            out.append('%s is marked pointed but names no %s' % (p.get('label', '?'), ', '.join(missing)))
        if p.get('pointed') and not isinstance(p.get('cases'), list):
            out.append('%s is marked pointed but names no cases, so the probe would run nothing' % p.get('label'))
    labels = [p.get('label') for p in decl['products']]
    if len(labels) != len(set(labels)):
        out.append('two products share a label, so a matrix row could not be told apart')
    for p in unpointed(decl):
        if not p.get('needs'):
            out.append('%s cannot be measured and does not say what it needs' % p.get('label', '?'))
    return out


def selftest():
    fails = []
    n = [0]

    def want(cond, msg):
        n[0] += 1
        print(('PASS self-test: ' if cond else 'SELF-TEST FAIL: ') + msg)
        if not cond:
            fails.append(msg)

    good = {'products': [
        {'label': 'AAA', 'pointed': True, 'payload_tag': 't', 'payload_asset': 'a', 'payload_sha256': 'b',
         'app_dir': 'work', 'probe': 'tools/probe/x.py', 'port': 9333, 'cases': ['pick', 'clobber']},
        {'label': 'BBB', 'pointed': False, 'needs': 'a payload'},
    ]}
    want(len(pointed(good)) == 1 and pointed(good)[0]['label'] == 'AAA', 'the matrix carries only pointed products')
    want(len(unpointed(good)) == 1 and unpointed(good)[0]['label'] == 'BBB', 'an unpointed product is named, not dropped')
    want(problems(good) == [], 'a complete pointed entry and a stated unpointed entry are clean')

    missing = {'products': [{'label': 'AAA', 'pointed': True, 'payload_tag': 't'}]}
    got = problems(missing)
    want(any('names no' in g for g in got), 'a pointed entry missing its fields is refused by name')

    noNeeds = {'products': [{'label': 'BBB', 'pointed': False}]}
    want(any('does not say what it needs' in g for g in problems(noNeeds)), 'an unpointed product must say what it needs')

    dup = {'products': [dict(good['products'][0]), dict(good['products'][0])]}
    want(any('share a label' in g for g in problems(dup)), 'two products with one label are refused')

    if fails:
        print('SELF-TEST FAIL: %d case(s)' % len(fails))
        return 1
    print('selftest passed: %d cases, none of them needing the network' % n[0])
    return 0


def main():
    argv = sys.argv[1:]
    if '--selftest' in argv or '--self-test' in argv:
        return selftest()
    decl = load()
    bad = problems(decl)
    if bad:
        for b in bad:
            print('FAIL: ' + b)
        return 1
    if '--matrix' in argv:
        print(json.dumps(pointed(decl)))
        return 0
    if '--unmeasured' in argv:
        ps = unpointed(decl)
        for p in ps:
            print('UNMEASURED %s: %s' % (p['label'], p['needs']))
        print('%d product(s) can be measured today, %d cannot' % (len(pointed(decl)), len(ps)))
        return 0 if pointed(decl) else 3
    print(__doc__)
    return 0


if __name__ == '__main__':
    sys.exit(main())
