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
# A row is one of two shapes. A PAYLOAD row names the shipped artefact the probe drives. A URL row names the
# served page instead, and needs no artefact at all: the language a person picked is the same question on the
# site as in the desktop build, and the site answers it without an Electron runner. PRISM is the case that made
# this necessary - its payload is an Electron main process, so the payload recipe throws on 'electron' before
# any page exists, while the served page answers the same question directly.
REQUIRED = ('probe', 'port')
REQUIRED_PAYLOAD = ('payload_tag', 'payload_asset', 'payload_sha256', 'app_dir')
# A row says what to run and with what: the interpreter, and the arguments with {port} and {case} substituted.
# Without this the runner could only invoke one probe by name, which is a matrix with one row.
DEFAULT_ARGS = ['--port', '{port}', '--case', '{case}']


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
        if not p.get('url'):
            missing += [k for k in REQUIRED_PAYLOAD if not p.get(k)]
        if missing:
            out.append('%s is marked pointed but names no %s' % (p.get('label', '?'), ', '.join(missing)))
        if p.get('url') and p.get('payload_tag'):
            out.append('%s names both a url and a payload, so it is not clear which one the probe drives' % p.get('label', '?'))
        if p.get('pointed'):
            if not p.get('interpreter'):
                out.append('%s is marked pointed but names no interpreter, so the runner would have to guess what to run' % p.get('label'))
            args = p.get('args', DEFAULT_ARGS)
            if not isinstance(args, list) or not args:
                out.append('%s is marked pointed but names no args, so the probe would be invoked with nothing' % p.get('label'))
            elif p.get('cases') and not any('{case}' in a for a in args):
                out.append('%s names cases but its args carry no {case}, so every case would run the same thing' % p.get('label'))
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
         'app_dir': 'work', 'probe': 'tools/probe/x.py', 'port': 9333, 'interpreter': 'python3',
         'args': ['--port', '{port}', '--case', '{case}'], 'cases': ['pick', 'clobber']},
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

    nointerp = {'products': [{'label': 'AAA', 'pointed': True, 'payload_tag': 't', 'payload_asset': 'a',
                              'payload_sha256': 'b', 'app_dir': 'work', 'probe': 'p', 'port': 1}]}
    want(any('names no interpreter' in g for g in problems(nointerp)), 'a pointed row with no interpreter is refused, so nothing is run by guesswork')
    nocase = {'products': [{'label': 'AAA', 'pointed': True, 'payload_tag': 't', 'payload_asset': 'a',
                            'payload_sha256': 'b', 'app_dir': 'work', 'probe': 'p', 'port': 1,
                            'interpreter': 'node', 'args': ['--key', 'k'], 'cases': ['pick']}]}
    want(any('carry no {case}' in g for g in problems(nocase)), 'a row with cases whose args carry no {case} is refused, because every case would run the same thing')
    if fails:
        print('SELF-TEST FAIL: %d case(s)' % len(fails))
        return 1
    # A url row needs no artefact: the served page answers the same question, and requiring a payload for it is
    # how PRISM stayed unmeasurable while its site was measurable all along.
    urlrow = {'products': [{'label': 'BBB', 'pointed': True, 'url': 'https://example.invalid/',
                            'probe': 'p', 'port': 1, 'interpreter': 'python3', 'args': ['--case', '{case}'],
                            'cases': ['clobber']}]}
    want(not problems(urlrow), 'a pointed row that names a served url instead of a payload is accepted: ' + '; '.join(problems(urlrow)))
    both = {'products': [{'label': 'CCC', 'pointed': True, 'url': 'https://example.invalid/', 'payload_tag': 't',
                          'payload_asset': 'a', 'payload_sha256': 'b', 'app_dir': 'work', 'probe': 'p', 'port': 1,
                          'interpreter': 'python3', 'args': ['--case', '{case}'], 'cases': ['clobber']}]}
    want(any('both a url and a payload' in g for g in problems(both)), 'a row naming both a url and a payload is refused, because which one it drives is a guess')
    neither = {'products': [{'label': 'DDD', 'pointed': True, 'probe': 'p', 'port': 1, 'interpreter': 'python3',
                             'args': ['--case', '{case}'], 'cases': ['clobber']}]}
    want(any('payload_tag' in g for g in problems(neither)), 'a row naming neither a url nor a payload is refused by name')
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
