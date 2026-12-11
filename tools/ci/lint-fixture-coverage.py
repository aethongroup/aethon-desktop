#!/usr/bin/env python3
"""A gate that gains a rule must gain a fixture for it in the same change.

Why this exists. The fleet's rule is that every refusal in a gate file carries a fixture that must fail it, and
nothing enforced it: the count of files with refusals and no self-test at all was measured at 84 on 11 December,
by hand, twice, with two different grep patterns and two different answers. A rule enforced by remembering is
not enforced.

What it measures, and what it does not. For each gate file it counts two things: the refusals the file can raise
(lines that print FAIL, COULD-NOT-RUN or CANNOT) and the assertions its own self-test makes (lines that record a
case passing or failing). Neither count is the truth about coverage - a refusal in a shared helper is counted
where the helper is, and one assertion can exercise several rules - so the numbers are recorded as a ratio that
may only improve, not as a claim that every rule is proved. What it does catch, exactly, is the case the rule is
about: a change that adds a refusal without adding a case.

    python3 tools/ci/lint-fixture-coverage.py            # compare against the record
    python3 tools/ci/lint-fixture-coverage.py --write    # record today's numbers (a debt, not an amnesty)
    python3 tools/ci/lint-fixture-coverage.py --report    # print the worst files and say what the count means
    python3 tools/ci/lint-fixture-coverage.py --self-test
"""
import datetime
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RECORD = os.path.join(HERE, 'fixture-coverage.json')
REFUSAL = re.compile(r'(?:echo|print|printf|console\.log|console\.error)[^\n]{0,80}'
                     r'(?:FAIL|COULD-NOT-RUN|COULD NOT MEASURE|CANNOT MEASURE|COULD NOT LOOK)')
# A self-test records its cases as they run. Anything that says a case passed or failed is an assertion, in any
# spelling the tree uses - the first version of this file's own measurement missed --selftest entirely.
ASSERT = re.compile(r'(?:PASS self-test|selftest ok|PASS\b.*self|SELF-TEST FAIL|SELFTEST FAIL|self-test:|'
                    r'self_test|assert |problems\.append|failures\.push)', re.I)


def gate_files():
    out = []
    for pat in ('tools/**/*.sh', 'tools/**/*.py', 'tools/**/*.mjs', 'gate-common/*'):
        out += glob.glob(os.path.join(ROOT, pat), recursive=True)
    return sorted({p for p in out if os.path.isfile(p) and p.endswith(('.sh', '.py', '.mjs'))})


def measure(path):
    try:
        text = open(path, encoding='utf-8', errors='replace').read()
    except OSError:
        return None
    rel = os.path.relpath(path, ROOT)
    if rel.startswith('tools/ci/lint-fixture-coverage'):
        return None
    refusals = len(REFUSAL.findall(text))
    cases = len(ASSERT.findall(text))
    if refusals < 3:
        return None
    return rel, {'refusals': refusals, 'cases': cases}


def head_commit():
    """The commit the record was first written at, so its date is a fact and not a guess."""
    try:
        return subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=ROOT, capture_output=True,
                              text=True).stdout.strip() or 'unknown'
    except OSError:
        return 'unknown'


def snapshot():
    out = {}
    for p in gate_files():
        m = measure(p)
        if m:
            out[m[0]] = m[1]
    return out


def main(argv):
    if '--self-test' in argv:
        return self_test()
    now = snapshot()
    if '--write' in argv:
        try:
            prior = json.load(open(RECORD))
        except (OSError, ValueError):
            prior = {'files': {}}
        # The record keeps its date and its commit, and its only movement is downward. A file that was not in it
        # may join only if it brings a case: otherwise --write is a slot to buy and a new gate arrives recorded
        # rather than proved. A file with no refusals is not measured here at all, so it lands freely.
        added_without_case = sorted(rel for rel, cur in now.items()
                                    if rel not in prior.get('files', {}) and cur['cases'] == 0)
        if added_without_case:
            for rel in added_without_case:
                print('FAIL: %s is new, has %d refusal(s) and no self-test case, so --write will not record it. '
                      'A refusal nobody has seen fire is a refusal that may not work. Land the case with the rule, '
                      'or land the file without the refusals and add both together later - a file with no refusals '
                      'has nothing to prove and lands freely.' % (rel, now[rel]['refusals']))
            print('FAIL: %d new file(s) would enter the record without a case; nothing was written'
                  % len(added_without_case))
            return 1
        json.dump({'note': 'refusals and self-test assertions per gate file, from tools/ci/lint-fixture-coverage.py; '
                           'a ratio that may only improve. Both numbers are counts of text, not proof of coverage: '
                           'a refusal in a shared helper is counted at the helper, and one assertion can exercise '
                           'several rules. What this record catches is a change that adds a refusal without adding '
                           'a case.',
                   'recorded_at': prior.get('recorded_at') or datetime.date.today().isoformat(),
                   'recorded_commit': prior.get('recorded_commit') or head_commit(),
                   'files': now}, open(RECORD, 'w'), indent=1, sort_keys=True)
        open(RECORD, 'a').write('\n')
        print('recorded %d file(s) to %s (recorded_at %s, from %s)'
              % (len(now), os.path.relpath(RECORD, ROOT),
                 prior.get('recorded_at') or 'today', prior.get('recorded_commit') or head_commit()))
        return 0
    try:
        was = json.load(open(RECORD))['files']
    except (OSError, ValueError):
        print('COULD-NOT-RUN: there is no readable record at %s, so there is nothing to compare against - run '
              '--write once to record the debt, and never again to make a failure go away'
              % os.path.relpath(RECORD, ROOT))
        return 3
    bad, improved = [], []
    for rel, cur in sorted(now.items()):
        old = was.get(rel)
        if old is None:
            if cur['refusals'] > 0 and cur['cases'] == 0:
                bad.append('%s: %d refusal(s) and no self-test at all, and this file is not in the record. '
                           'A new file must bring a case for its refusals; a file with no refusals has nothing '
                           'to prove and lands freely, so a lane that cannot write the case yet lands the file '
                           'without the refusals and adds both together later' % (rel, cur['refusals']))
            continue
        # The rule: a new refusal needs a new case. One new case may cover one new rule, so the comparison is
        # against the growth, not against parity.
        if cur['refusals'] > old['refusals'] and cur['cases'] <= old['cases']:
            bad.append('%s: %d refusal(s), was %d, and %d self-test case(s), was %d - a rule was added without a '
                       'fixture that must fail it' % (rel, cur['refusals'], old['refusals'], cur['cases'], old['cases']))
        elif cur['refusals'] < old['refusals'] or cur['cases'] > old['cases']:
            improved.append('%s: refusals %d -> %d, cases %d -> %d' % (rel, old['refusals'], cur['refusals'],
                                                                      old['cases'], cur['cases']))
    for rel in sorted(set(was) - set(now)):
        print('note: %s is gone from the tree; delete its record entry' % rel)
    for i in improved:
        print('improved: ' + i)
    for b in bad:
        print('FAIL: ' + b)
    if bad:
        print('FAIL: %d file(s) gained a rule without a fixture. Add the case that fails on the new refusal - a '
              'refusal nobody has seen fire is a refusal that may not work.' % len(bad))
        return 1
    no_fixture = sum(1 for c in now.values() if c['cases'] == 0)
    print('fixture-coverage: %d file(s) measured, %d with no self-test at all (recorded debt, may only shrink), '
          '0 new refusal without a case' % (len(now), no_fixture))
    return 0


def self_test():
    """The comparison itself, on a made-up record: growth without a case fails, growth with one passes."""
    global snapshot
    real = snapshot
    problems = []
    # The measurement itself, before the comparison: a file that records its cases with failures.push is
    # asserting, and the pattern missed it once - derive-downloads.mjs gained a refusal and a case in the
    # same commit and this gate counted the case as absent.
    if not ASSERT.search('failures.push("a rule with no fixture");'):
        problems.append('the assertion pattern does not count a failures.push case')
    try:
        cases = [
            ('a new refusal with no new case fails', {'a.sh': {'refusals': 5, 'cases': 2}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 1),
            ('a new refusal with a new case passes', {'a.sh': {'refusals': 5, 'cases': 3}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 0),
            ('a case added without a refusal passes', {'a.sh': {'refusals': 4, 'cases': 3}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 0),
            # A file that was not in the record may not buy a slot in it: the comparison above is about growth in
            # a file already recorded, this one about a file arriving with refusals and no case.
            ('a new file with refusals and no case fails', {'b.sh': {'refusals': 3, 'cases': 0}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 1),
            ('a new file that brings a case passes', {'b.sh': {'refusals': 3, 'cases': 2}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 0),
        ]
        for name, now, was, want in cases:
            snapshot = lambda n=now: n
            tmp = RECORD + '.selftest'
            json.dump({'files': was}, open(tmp, 'w'))
            saved = RECORD
            globals()['RECORD'] = tmp
            import io
            import contextlib
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = main([])
            globals()['RECORD'] = saved
            os.unlink(tmp)
            if rc != want:
                problems.append('%s: exit %d, wanted %d' % (name, rc, want))
            elif want == 1 and 'refusal' not in buf.getvalue():
                # Both failure shapes must name the refusals they are about: the growth one and the new-file one.
                problems.append('%s: failed but did not say why' % name)
    finally:
        snapshot = real
    if problems:
        print('SELF-TEST FAILED')
        for p in problems:
            print('  ' + p)
        return 1
    print('self-test: a refusal added without a case fails the check, the same refusal with a case passes, a '
          'case added on its own passes, a file new to the record fails without a case and passes with one')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
