#!/usr/bin/env python3
"""One line per platform for the unblock claim, with the count and the cause - not one red row per product.

WHY THIS EXISTS. The macOS gate refuses on every product while the fleet is unsigned, and twenty rows each
saying "Gatekeeper refused" is noise a person learns to skim: the fact is one fact, and it has one cause and one
owner. So the rows are still measured one product at a time (a product can be signed while another is not), and
this collapses them into a sentence per platform: how many open with no unblock step, out of how many, and the
cause stated once with the products it covers.

The verdicts it reads are the words the gates wrote, verdict-<row>-unblock-mac/verdict.txt and
verdict-<row>-unblock-win/verdict.txt, uploaded by desktop-gatekeeper-proof.yml and desktop-motw-proof.yml.

  PASS           a person opens/installs it with no unblock step
  FAIL           the gate measured it and it was refused - the sentence names what refused
  COULD-NOT-RUN  nobody could look (no door, no mount, no mark) - never counted as a pass, never as a FAIL

Exit 0 all measured and all held, 1 any refused, 3 nothing refused and something could not be measured.

Usage: unblock-summary.py --dir verdicts [--markdown out.md]
       unblock-summary.py --self-test
"""
import os
import sys

PLATFORMS = [('mac', 'open without an unblock step'),
             ('win', 'install with no unblock step')]


def read_rows(root, plat):
    rows = []
    if not os.path.isdir(root):
        return rows
    for name in sorted(os.listdir(root)):
        prefix = 'verdict-'
        suffix = '-unblock-' + plat
        if not (name.startswith(prefix) and name.endswith(suffix)):
            continue
        key = name[len(prefix):-len(suffix)]
        f = os.path.join(root, name, 'verdict.txt')
        if not os.path.exists(f):
            rows.append((key, 'COULD-NOT-RUN', 'the gate left no verdict file, so nothing is claimed about it'))
            continue
        word = open(f, encoding='utf-8', errors='replace').read().strip().split('\n')[0]
        head, _, why = word.partition(':')
        head = head.strip().upper().replace('_', '-')
        if head not in ('PASS', 'FAIL', 'COULD-NOT-RUN'):
            rows.append((key, 'COULD-NOT-RUN', 'the gate wrote a verdict this report does not understand: %r' % word))
        else:
            rows.append((key, head, why.strip()))
    return rows


def collapse(rows, want):
    """Rows with this verdict, grouped by the sentence they said: identical sentences are one fact."""
    groups = {}
    for key, word, why in rows:
        if word != want:
            continue
        groups.setdefault(why or '(the gate gave no reason)', []).append(key)
    return groups


def report(plat, verb, rows):
    n = len(rows)
    if n == 0:
        return ['%s: not measured - no gate recorded a verdict, so nothing is claimed about this platform.' % plat], 3
    passed = [r for r in rows if r[1] == 'PASS']
    failed = [r for r in rows if r[1] == 'FAIL']
    cnr = [r for r in rows if r[1] == 'COULD-NOT-RUN']
    out = []
    if failed:
        out.append('%s: %d of %d %s. The cause, stated once:' % (plat, len(passed), n, verb))
        for why, keys in sorted(collapse(rows, 'FAIL').items(), key=lambda kv: -len(kv[1])):
            out.append('  - %d of %d (%s): %s' % (len(keys), n, ', '.join(keys), why))
        if len(collapse(rows, 'FAIL')) == 1:
            out.append('  That is one cause behind every row, not %d separate defects.' % len(failed))
        causes = ' '.join(collapse(rows, 'FAIL')).lower()
        if 'signature' in causes or 'notarization' in causes:
            out.append('  The fix is a Developer ID signature and a notarization ticket: one certificate, the owner\'s, '
                       'and it turns every row above green at once.')
    else:
        out.append('%s: %d of %d %s.' % (plat, len(passed), n, verb))
    if cnr:
        out.append('%s: %d could not be measured - %s' % (plat, len(cnr), '; '.join('%s: %s' % (k, w) for k, _, w in cnr)))
    return out, (1 if failed else (3 if cnr else 0))


def statuses(rows, needle='authenticode: '):
    seen = {}
    for key, word, why in rows:
        i = why.find(needle)
        if i < 0:
            continue
        val = why[i + len(needle):].split(')')[0].split('.')[0].strip()
        seen[val] = seen.get(val, 0) + 1
    return seen


def main():
    args = sys.argv[1:]
    def opt(n, d=''):
        return args[args.index(n) + 1] if n in args else d
    if '--self-test' in args:
        return selftest()
    root = opt('--dir', 'verdicts')
    lines, worst = [], 0
    for plat, verb in PLATFORMS:
        rows = read_rows(root, plat)
        block, rc = report(plat, verb, rows)
        lines += block
        st = statuses(rows)
        if st:
            lines.append('%s: signature status beside it - %s. A runner cannot see the SmartScreen dialog and reputation comes from real-user download volume, so the warning is not what this measures.' % (plat, ', '.join('%s %d' % kv for kv in sorted(st.items()))))
            if all(v == 'NotSigned' for v in st) and not any(r[1] == 'FAIL' for r in rows):
                lines.append('%s: nothing to fix in the installer - it installs. What remains is the certificate: the '
                             'SmartScreen prompt is reputation against an unsigned build, and only signing and real downloads move it.' % plat)
        worst = max(worst, rc) if worst != 1 else 1
    text = '\n'.join(lines)
    md = opt('--markdown')
    if md:
        open(md, 'w').write('### The unblock claims, one line per platform\n\n' + '\n'.join('- ' + l.strip() if not l.startswith('  ') else l for l in lines) + '\n')
    print(text)
    return worst


def selftest():
    import tempfile
    d = tempfile.mkdtemp()
    fails, cases = [], [0]
    def want(c, m):
        cases[0] += 1
        print(('PASS self-test: ' if c else 'SELF-TEST FAIL: ') + m)
        if not c:
            fails.append(m)
    def rec(plat, key, word):
        os.makedirs(os.path.join(d, 'verdict-' + key + '-unblock-' + plat), exist_ok=True)
        open(os.path.join(d, 'verdict-' + key + '-unblock-' + plat, 'verdict.txt'), 'w').write(word + '\n')

    for k in ('A', 'B', 'C'):
        rec('mac', k, 'PASS')
    rows = read_rows(d, 'mac')
    want(len(rows) == 3 and all(r[1] == 'PASS' for r in rows), 'three passing rows are read and all pass')
    block, rc = report('mac', 'open without an unblock step', rows)
    want(rc == 0 and block[0].startswith('mac: 3 of 3'), 'all passing ends 0 and states the count')

    same = 'FAIL: refused on: signature gatekeeper notarization'
    for k in ('D', 'E', 'F'):
        rec('mac', k, same)
    rows = read_rows(d, 'mac')
    block, rc = report('mac', 'open without an unblock step', rows)
    want(rc == 1, 'a refusal ends 1')
    want(sum(1 for l in block if l.startswith('  - ')) == 1, 'the same sentence on several rows collapses to ONE cause line')
    want(any('3 of 6 (D, E, F)' in l for l in block), 'the collapsed line carries the count and the products')
    want(block[0].startswith('mac: 3 of 6'), 'the headline counts what passed out of what was measured')

    rec('mac', 'G', 'COULD-NOT-RUN: hdiutil could not mount it')
    rows = read_rows(d, 'mac')
    block, rc = report('mac', 'open without an unblock step', rows)
    want(rc == 1, 'a refusal outranks a could-not-run')
    want(any('could not be measured' in l for l in block), 'the could-not-run is named separately rather than counted as a pass')

    rec('mac', 'H', 'something else entirely')
    rows = read_rows(d, 'mac')
    want([r for r in rows if r[0] == 'H'][0][1] == 'COULD-NOT-RUN', 'an unreadable verdict is could-not-measure, never a pass')

    want(read_rows(os.path.join(d, 'nope'), 'win') == [], 'a directory that is not there is no rows, not a crash')
    block, rc = report('win', 'install with no unblock step', [])
    want(rc == 3 and 'not measured' in block[0], 'a platform nobody measured says so and ends 3, never 0')

    rec('win', 'I', 'PASS: installs (authenticode: NotSigned)')
    rec('win', 'J', 'PASS: installs (authenticode: Valid)')
    st = statuses(read_rows(d, 'win'))
    want(st == {'NotSigned': 1, 'Valid': 1}, 'the authenticode status is counted beside the verdict, not folded into it')

    if fails:
        print('\n%d self-test case(s) failed' % len(fails))
        return 1
    print('\nself-test: every case passed (%d)' % cases[0])
    return 0


if __name__ == '__main__':
    sys.exit(main())
