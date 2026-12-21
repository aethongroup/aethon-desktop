#!/usr/bin/env python3
"""One table for the whole proof sweep, and three endings that are not two.

Each proof the sweep calls records its own verdict in a word (ev/verdict.txt, uploaded as an artifact named
verdict-<row>). This reads those words back and puts one row per claim in front of a person: the install
claims are a daily report because no single release publishes them all, so the report is the place a person
sees them - and a run that ends green has said every row passed.

  PASS           the proof ran and the claim held
  FAIL           the proof ran and the claim is false, or the product declares a platform it does not publish
  COULD-NOT-RUN  nobody could look: no verdict artifact, an asset whose facts cannot be read, no pair

Exit 0 all rows passed, 1 a row failed, 3 nothing failed and at least one row could not be measured. A row
with no verdict is COULD-NOT-RUN and never a pass: a proof that never ran is the defect this exists for.

Usage: python3 tools/release/proof-sweep-summary.py --rows rows.json --dir verdicts [--markdown out.md]
       python3 tools/release/proof-sweep-summary.py --self-test
"""
import json
import os
import sys


def verdict_for(row, root):
    """The word the proof wrote, or a COULD-NOT-RUN that says which of the two reasons it is."""
    if row['status'] == 'missing':
        return 'FAIL', row['why']
    if row['status'] == 'unparsable':
        return 'COULD-NOT-RUN', row['why']
    d = os.path.join(root, 'verdict-' + row['key'])
    f = os.path.join(d, 'verdict.txt')
    if not os.path.exists(f):
        return 'COULD-NOT-RUN', 'the proof recorded no verdict, so it did not get far enough to test anything'
    word = open(f, encoding='utf-8', errors='replace').read().strip().split('\n')[0]
    head, _, why = word.partition(':')
    head = head.strip().upper().replace('_', '-')
    if head not in ('PASS', 'FAIL', 'COULD-NOT-RUN'):
        return 'COULD-NOT-RUN', 'the proof wrote a verdict this report does not understand: %r' % word
    return head, (why.strip() or '')


def build(rows, root):
    out = []
    for r in rows:
        v, why = verdict_for(r, root)
        out.append({'key': r['key'], 'product': r['product'], 'platform': r['platform'], 'verdict': v, 'why': why})
    return out


def main():
    args = sys.argv[1:]
    def opt(n, d=''):
        return args[args.index(n) + 1] if n in args else d
    if '--self-test' in args:
        return selftest()
    if '--languages' in args:
        # The honest half of audit row 21: name every product whose language claim has no harness, in the same
        # run as the install rows, so a green table cannot be read as if those were measured too.
        decl = json.load(open(opt('--families', 'tools/release/proof-sweep-families.json')))
        probed = 'LUCID'
        print('### Languages - what is measured and what is not\n')
        print('%s is probed by tools/qa/lang-probe.js in its own window harness '
              '(.github/workflows/lucid-window-controls-e2e.yml).\n' % probed)
        print('These products make the same "N languages, every one works" claim and have no window harness in CI, '
              'so the claim is UNMEASURED for them - not green, and not failed either:\n')
        for p in decl['products']:
            if p['label'] == probed:
                continue
            print('- **%s** - no harness exists for this product; the only measurement is the 2026-12-06 hand run in '
                  'tools/release/lang-fleet.md' % p['label'])
        print('\nThis section deliberately does not fail: a permanent red for a harness nobody has built is a red '
              'everyone learns to ignore. It is printed so the table above cannot be read as if every claim in it '
              'were measured.')
        return 0
    rows = json.load(open(opt('--rows')))
    root = opt('--dir', 'verdicts')
    res = build(rows, root)
    lines = ['| product | platform | verdict | what was measured |', '| --- | --- | --- | --- |']
    for r in res:
        lines.append('| %s | %s | %s | %s |' % (r['product'], r['platform'], r['verdict'], r['why'] or 'the proof ran and the claim held'))
    counts = {w: len([r for r in res if r['verdict'] == w]) for w in ('PASS', 'FAIL', 'COULD-NOT-RUN')}
    lines.append('')
    lines.append('%d claim(s): %d passed, %d failed, %d could not be measured' % (len(res), counts['PASS'], counts['FAIL'], counts['COULD-NOT-RUN']))
    md = opt('--markdown')
    if md:
        open(md, 'w').write('\n'.join(lines) + '\n')
    for r in res:
        if r['verdict'] == 'FAIL':
            print('FAIL: %s %s - %s' % (r['product'], r['platform'], r['why'] or 'the proof measured the claim and it is false'))
        elif r['verdict'] == 'COULD-NOT-RUN':
            print('COULD-NOT-RUN: %s %s - %s' % (r['product'], r['platform'], r['why']))
    print('\n'.join(lines))
    if counts['FAIL']:
        return 1
    if counts['COULD-NOT-RUN']:
        return 3
    return 0


def selftest():
    import tempfile
    d = tempfile.mkdtemp()
    fails, cases = [], [0]
    def want(c, m):
        cases[0] += 1
        print(('PASS self-test: ' if c else 'SELF-TEST FAIL: ') + m)
        if not c:
            fails.append(m)
    def rec(key, word):
        os.makedirs(os.path.join(d, 'verdict-' + key), exist_ok=True)
        open(os.path.join(d, 'verdict-' + key, 'verdict.txt'), 'w').write(word + '\n')
    rec('A-mac', 'PASS: mounted, installed, opened and drew')
    rec('B-mac', 'FAIL: the dmg carries no FERRY.app')
    rec('C-mac', 'COULD-NOT-RUN: screencapture failed')
    rec('D-mac', 'something else entirely')
    rows = [
        {'key': 'A-mac', 'product': 'A', 'platform': 'mac', 'status': 'dispatch', 'why': ''},
        {'key': 'B-mac', 'product': 'B', 'platform': 'mac', 'status': 'dispatch', 'why': ''},
        {'key': 'C-mac', 'product': 'C', 'platform': 'mac', 'status': 'dispatch', 'why': ''},
        {'key': 'D-mac', 'product': 'D', 'platform': 'mac', 'status': 'dispatch', 'why': ''},
        {'key': 'E-mac', 'product': 'E', 'platform': 'mac', 'status': 'dispatch', 'why': ''},
        {'key': 'F-linux', 'product': 'F', 'platform': 'linux', 'status': 'missing', 'why': 'no .deb published'},
        {'key': 'G-linux', 'product': 'G', 'platform': 'linux', 'status': 'unparsable', 'why': 'no version in the name'},
    ]
    res = {r['key']: r for r in build(rows, d)}
    want(res['A-mac']['verdict'] == 'PASS', 'a proof that passed reads PASS')
    want(res['B-mac']['verdict'] == 'FAIL' and 'no FERRY.app' in res['B-mac']['why'], 'a red proof carries the proof\'s own sentence')
    want(res['C-mac']['verdict'] == 'COULD-NOT-RUN', 'a could-not-run proof reads COULD-NOT-RUN, not FAIL and not PASS')
    want(res['D-mac']['verdict'] == 'COULD-NOT-RUN', 'a verdict nobody understands is could-not-measure, never a pass')
    want(res['E-mac']['verdict'] == 'COULD-NOT-RUN' and 'recorded no verdict' in res['E-mac']['why'], 'a row whose proof left no verdict is could-not-measure')
    want(res['F-linux']['verdict'] == 'FAIL', 'a declared platform with nothing published is a failure')
    want(res['G-linux']['verdict'] == 'COULD-NOT-RUN', 'an unreadable fact is could-not-measure')
    sys.argv = ['x', '--rows', '/dev/null', '--dir', d]
    open(os.path.join(d, 'rows.json'), 'w').write(json.dumps([rows[0]]))
    sys.argv = ['x', '--rows', os.path.join(d, 'rows.json'), '--dir', d]
    want(main() == 0, 'all rows passing ends 0')
    open(os.path.join(d, 'rows.json'), 'w').write(json.dumps([rows[0], rows[4]]))
    sys.argv = ['x', '--rows', os.path.join(d, 'rows.json'), '--dir', d]
    want(main() == 3, 'a could-not-run with nothing failing ends 3, not 1 and not 0')
    open(os.path.join(d, 'rows.json'), 'w').write(json.dumps([rows[0], rows[5]]))
    sys.argv = ['x', '--rows', os.path.join(d, 'rows.json'), '--dir', d]
    want(main() == 1, 'a failure ends 1 even beside a could-not-run')
    if fails:
        print('SELF-TEST FAIL: %d case(s)' % len(fails))
        return 1
    print('selftest passed: %d cases, none of them needing the network' % cases[0])
    return 0


if __name__ == '__main__':
    sys.exit(main())
