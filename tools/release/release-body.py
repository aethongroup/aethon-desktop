#!/usr/bin/env python3
"""release-body.py - compose a release body out of attributable proof blocks, so one lane's write cannot
silently delete another lane's measured claim.

The defect this exists for. FERRY 0.1.13 was published twice: the Android lane published at 07:33 with a
body that said the APK had been installed on an emulator and read back, and desktop finalize rewrote the
body at 08:40 with `gh release edit --notes`, which SETS the body. The Android sentence was not edited or
appended to, it was replaced. Nothing was false afterwards; something measured had simply stopped being
said. (Run 49488542318 wrote it, run 49498203817 replaced it.)

Why not "keep any sentence that mentions this version". Because prose is not evidence: a sentence naming
v0.1.13 may have been written about a different tag, by a lane that never measured anything, or by a
person. Authority has to come from the lane that made the measurement, declaring it, for this tag. So a
claim is a BLOCK with a marker the writer emits:

    <!-- proof: lane=android tag=ferry-v0.1.13 evidence=run:49488542318 -->
    installed: this publish installed these bytes on an Android emulator and read versionName 0.1.13 back
    out of the package before uploading them.
    <!-- /proof -->

Composing rules:
  * a block for this tag is kept, whatever lane wrote it;
  * a block for another tag is dropped, so a stale claim cannot ride along on a new release;
  * the composing lane's own block is replaced, never duplicated, so a retry is idempotent;
  * loose text outside any block is NOT kept and is reported, because unmarked prose carries no claim of
    authority - that is the rule this exists to enforce, and keeping it "because it looks useful" is how
    the defect comes back.

Concurrency, stated honestly: the releases API has no conditional write, so two lanes composing at the
same moment both read the body and the second write wins, dropping the first lane's block. This script
cannot lock; what it can do is make the loss visible - `verify` re-reads the body and names any expected
lane that is missing - so a caller can compose and write again until every lane is present, and a caller
that never sees its lane must stop rather than report success.

usage:
  release-body.py compose --tag T --lane L --sentence S [--evidence E] [--current FILE] [-o OUT]
  release-body.py check FILE
  release-body.py verify FILE --expect LANE=TAG [--expect LANE=TAG ...]
  release-body.py --self-test

exit: 0 ok, 1 a measured problem, 3 could not run, 2 usage.
"""
import argparse
import re
import sys

MARK = re.compile(r'^<!-- proof: (.+) -->$')
END = '<!-- /proof -->'


def die(code, msg):
    print(msg)
    sys.exit(code)


def parse(text):
    """(blocks, loose) - blocks is [(lane, tag, evidence, sentence)], loose is a list of lines."""
    blocks, loose = [], []
    lines = text.split('\n')
    i = 0
    while i < len(lines):
        m = MARK.match(lines[i].strip())
        if not m:
            if lines[i].strip():
                loose.append(lines[i])
            i += 1
            continue
        fields = {}
        for part in m.group(1).split():
            if '=' not in part:
                raise ValueError('a proof marker has a field that is not key=value: %r' % part)
            k, v = part.split('=', 1)
            fields[k] = v
        for need in ('lane', 'tag'):
            if not fields.get(need):
                raise ValueError('a proof marker names no %s: %r' % (need, lines[i].strip()))
        body = []
        i += 1
        while i < len(lines) and lines[i].strip() != END:
            body.append(lines[i])
            i += 1
        if i >= len(lines):
            raise ValueError('the proof block for lane %s is never closed with %s' % (fields['lane'], END))
        i += 1
        blocks.append((fields['lane'], fields['tag'], fields.get('evidence', ''), '\n'.join(body).strip()))
    return blocks, loose


def render(blocks, lane, tag):
    """The lane's own block first, then every other lane for this tag in a stable order."""
    mine = [b for b in blocks if b[0] == lane and b[1] == tag]
    others = sorted((b for b in blocks if not (b[0] == lane and b[1] == tag)), key=lambda b: b[0])
    out = []
    for l, t, e, s in mine + others:
        out.append('<!-- proof: lane=%s tag=%s%s -->' % (l, t, (' evidence=%s' % e) if e else ''))
        out.append(s)
        out.append(END)
    return '\n'.join(out) + ('\n' if out else '')


def compose(args):
    if '\n' in args.sentence:
        die(2, 'the sentence must be one line: a multi-line claim cannot be checked by a reader')
    if '<!--' in args.sentence or '-->' in args.sentence:
        die(2, 'the sentence contains marker syntax, so it would be read as structure rather than as a claim')
    if any(c in args.sentence for c in '=<>'):
        die(2, 'the sentence contains =, < or >, which a proof marker cannot carry; keep the claim plain prose')
    current = ''
    if args.current:
        try:
            current = open(args.current, encoding='utf-8').read()
        except OSError as e:
            die(3, 'COULD-NOT-RUN: the current body could not be read (%s), so nothing was composed' % e)
    try:
        blocks, loose = parse(current)
    except ValueError as e:
        die(1, 'REFUSING: the current body is not well formed (%s), so composing over it would lose whatever it means' % e)
    kept = [b for b in blocks if b[1] == args.tag and b[0] != args.lane]
    dropped = [b for b in blocks if b[1] != args.tag]
    mine = (args.lane, args.tag, args.evidence or '', args.sentence)
    body = render(kept + [mine], args.lane, args.tag)
    for l, t, e, s in kept:
        print('kept: lane %s, tag %s, evidence %s' % (l, t, e or '(none)'))
    for l, t, e, s in dropped:
        print('dropped: lane %s, tag %s (not this release)' % (l, t))
    if loose:
        print('dropped: %d line(s) of unmarked prose, which carry no lane and no tag, so no claim of authority' % len(loose))
    if args.out:
        with open(args.out, 'w', encoding='utf-8') as fh:
            fh.write(body)
        print('composed %s for lane %s: %d block(s) written' % (args.out, args.lane, len(kept) + 1))
    else:
        sys.stdout.write(body)
    return 0


def check(path):
    try:
        text = open(path, encoding='utf-8').read()
    except OSError as e:
        die(3, 'COULD-NOT-RUN: %s could not be read (%s)' % (path, e))
    try:
        blocks, loose = parse(text)
    except ValueError as e:
        die(1, 'FAIL: %s is not well formed: %s' % (path, e))
    lanes = [b[0] for b in blocks]
    dupes = sorted({l for l in lanes if lanes.count(l) > 1})
    if dupes:
        die(1, 'FAIL: %s carries more than one block for lane(s): %s' % (path, ', '.join(dupes)))
    for l, t, e, s in blocks:
        if not s:
            die(1, 'FAIL: lane %s declares no sentence, so its block says nothing' % l)
    print('PASS: %s carries %d proof block(s) (%s); %d line(s) of unmarked prose'
          % (path, len(blocks), ', '.join('%s@%s' % (l, t) for l, t, e, s in blocks) or 'none', len(loose)))
    return 0


def verify(path, expects):
    try:
        text = open(path, encoding='utf-8').read()
    except OSError as e:
        die(3, 'COULD-NOT-RUN: %s could not be read (%s)' % (path, e))
    try:
        blocks, _ = parse(text)
    except ValueError as e:
        die(1, 'FAIL: %s is not well formed: %s' % (path, e))
    have = {(l, t) for l, t, e, s in blocks}
    missing = [x for x in expects if x not in have]
    if missing:
        die(1, 'FAIL: %s is missing the proof block(s): %s - another writer overwrote them, so this write is not done'
               % (path, ', '.join('%s@%s' % m for m in missing)))
    print('PASS: %s carries every expected block (%s)' % (path, ', '.join('%s@%s' % m for m in expects)))
    return 0


def self_test():
    import os
    import tempfile
    T = tempfile.mkdtemp()
    n = bad = 0

    def case(name, want_rc, must, fn):
        nonlocal n, bad
        out, rc = fn()
        n += 1
        if rc != want_rc or (must and must not in out):
            bad += 1
            print('SELF-TEST FAIL %s: exit %s, wanted %s, looking for %r\n%s' % (name, rc, want_rc, must, out))
        else:
            print('PASS self-test: %s -> exit %s: %s' % (name, rc, out.strip().split('\n')[0][:110]))

    def run(argv):
        import subprocess
        p = subprocess.run([sys.executable, os.path.abspath(__file__)] + argv, capture_output=True, text=True)
        return (p.stdout + p.stderr, p.returncode)

    android = ('<!-- proof: lane=android tag=ferry-v0.1.13 evidence=run:49488542318 -->\n'
               'installed: this publish installed these bytes on an Android emulator and read versionName 0.1.13 back out.\n'
               '<!-- /proof -->\n')
    p_and = os.path.join(T, 'android.md')
    open(p_and, 'w').write(android)

    # 1. the Android block survives a desktop compose for the same tag
    def c1():
        out = os.path.join(T, 'c1.md')
        o = run(['compose', '--tag', 'ferry-v0.1.13', '--lane', 'desktop', '--sentence',
                 'FERRY desktop 0.1.13, built from the shell v7393a06.', '--evidence', 'run:49498203817',
                 '--current', p_and, '-o', out])
        return (o[0] + open(out).read(), o[1])
    case('a same-tag lane block is kept when another lane composes', 0, 'installed: this publish installed', c1)

    # 2. a block for another tag is dropped, not carried along
    stale = os.path.join(T, 'stale.md')
    open(stale, 'w').write(android.replace('ferry-v0.1.13', 'ferry-v0.1.12'))
    def c2():
        out = os.path.join(T, 'c2.md')
        o = run(['compose', '--tag', 'ferry-v0.1.13', '--lane', 'desktop', '--sentence', 'FERRY desktop 0.1.13.',
                 '--current', stale, '-o', out])
        body = open(out).read()
        return (o[0] + body, o[1] if 'installed:' not in body else 1)
    case("a block for another tag is dropped", 0, 'dropped: lane android, tag ferry-v0.1.12', c2)

    # 3. unmarked prose naming the version is NOT authority: it is dropped and reported
    prose = os.path.join(T, 'prose.md')
    open(prose, 'w').write('installed on an emulator for ferry-v0.1.13, honest.\n')
    def c3():
        out = os.path.join(T, 'c3.md')
        o = run(['compose', '--tag', 'ferry-v0.1.13', '--lane', 'desktop', '--sentence', 'FERRY desktop 0.1.13.',
                 '--current', prose, '-o', out])
        body = open(out).read()
        return (o[0] + body, o[1] if 'installed on an emulator' in body else 0)
    case('prose that merely names the version is not kept', 0, 'unmarked prose', c3)

    # 4. composing twice with the same inputs is byte-identical (a retry cannot duplicate a block)
    def c4():
        a = os.path.join(T, 'i1.md'); b = os.path.join(T, 'i2.md')
        run(['compose', '--tag', 'ferry-v0.1.13', '--lane', 'desktop', '--sentence', 'FERRY desktop 0.1.13.',
             '--current', p_and, '-o', a])
        run(['compose', '--tag', 'ferry-v0.1.13', '--lane', 'desktop', '--sentence', 'FERRY desktop 0.1.13.',
             '--current', a, '-o', b])
        return ('identical' if open(a).read() == open(b).read() else 'differed', 0)
    case('a retry is idempotent', 0, 'identical', c4)

    # 5. two blocks for one lane are refused, not silently collapsed
    dup = os.path.join(T, 'dup.md')
    open(dup, 'w').write(android + android)
    case('a duplicate lane block is refused by check', 1, 'more than one block for lane', lambda: run(['check', dup]))

    # 6. verify names the lane a concurrent writer destroyed
    def c6():
        out = os.path.join(T, 'c6.md')
        run(['compose', '--tag', 'ferry-v0.1.13', '--lane', 'desktop', '--sentence', 'FERRY desktop 0.1.13.',
             '--current', '', '-o', out])
        return run(['verify', out, '--expect', 'desktop=ferry-v0.1.13', '--expect', 'android=ferry-v0.1.13'])
    case('verify names a block another writer removed', 1, 'missing the proof block(s): android@ferry-v0.1.13', c6)

    # 7. verify passes when every lane is present
    case('verify passes when every lane is present', 0, 'carries every expected block',
         lambda: run(['verify', os.path.join(T, 'c1.md'), '--expect', 'android=ferry-v0.1.13',
                      '--expect', 'desktop=ferry-v0.1.13']))

    # 8. an unclosed marker is refused rather than half-parsed
    broken = os.path.join(T, 'broken.md')
    open(broken, 'w').write('<!-- proof: lane=android tag=ferry-v0.1.13 -->\ninstalled: ...\n')
    case('an unclosed block is refused', 1, 'never closed', lambda: run(['check', broken]))

    # 9. a marker with no tag is refused
    notag = os.path.join(T, 'notag.md')
    open(notag, 'w').write('<!-- proof: lane=android -->\nx\n<!-- /proof -->\n')
    case('a marker with no tag is refused', 1, 'names no tag', lambda: run(['check', notag]))

    # 10. a sentence carrying marker syntax is refused, so a claim cannot forge structure
    case('a sentence carrying marker syntax is refused', 2, 'marker syntax',
         lambda: run(['compose', '--tag', 't', '--lane', 'desktop', '--sentence', 'x <!-- proof: lane=a tag=t -->']))

    # 11. an unreadable current body is could-not-run, never a fresh body that silently drops everything
    case('an unreadable current body is could-not-run', 3, 'COULD-NOT-RUN',
         lambda: run(['compose', '--tag', 't', '--lane', 'desktop', '--sentence', 'x', '--current', os.path.join(T, 'absent.md')]))

    if bad == 0:
        print('SELF-TEST PASS: %d cases - a same-tag block survives another lane\'s write, another tag\'s block '
              'and unmarked prose are dropped, a retry is idempotent, a destroyed block is named by verify, and '
              'malformed structure is refused rather than half-parsed' % n)
        return 0
    print('SELF-TEST FAILED: %d of %d cases did not behave' % (bad, n))
    return 1


def main():
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument('cmd', nargs='?')
    ap.add_argument('file', nargs='?')
    ap.add_argument('--tag'); ap.add_argument('--lane'); ap.add_argument('--sentence')
    ap.add_argument('--evidence', default=''); ap.add_argument('--current'); ap.add_argument('-o', '--out')
    ap.add_argument('--expect', action='append', default=[])
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if a.cmd == 'compose':
        if not (a.tag and a.lane and a.sentence):
            die(2, 'usage: compose --tag T --lane L --sentence S [--evidence E] [--current FILE] [-o OUT]')
        return compose(a)
    if a.cmd == 'check' and a.file:
        return check(a.file)
    if a.cmd == 'verify' and a.file:
        exp = []
        for e in a.expect:
            if '=' not in e:
                die(2, 'usage: verify FILE --expect LANE=TAG')
            l, t = e.split('=', 1)
            exp.append((l, t))
        if not exp:
            die(2, 'usage: verify FILE --expect LANE=TAG [--expect ...]')
        return verify(a.file, exp)
    die(2, 'usage: release-body.py compose|check|verify ... | --self-test')


if __name__ == '__main__':
    sys.exit(main())
