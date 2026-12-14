#!/usr/bin/env python3
"""A gate that handles a failed child process must name the exit status, and must say something when the
child printed nothing.

THE RULE IS NARROWER THAN "REPORT BOTH STREAMS", ON PURPOSE. Measured 2026-12-14: 15 catch blocks in this tree
read one stream only, and 11 of them already report the child's message (`e.stderr || e.message`). A lint that
demanded both streams would have flagged those eleven - good code, correctly reporting the reason - and a rule
that cries wolf is worse than no rule, because it teaches the tree to ignore the lint. Two detector versions
also disagreed about the same tree (13 files, then 12 with four new names) until the catch body was found by
counting braces, which was the same warning from the other direction: an instrument that changes its answer
without the tree changing is not measuring the tree.

So this checks the two things that actually go silent, both decidable from the source:

  R1 names the exit status - the body reads `.status` or `.code`, or goes through whyFailed
     (tools/ci/child-failure.mjs). Without it a reader cannot tell a child that exited 1 from one that never
     started.
  R2 says something when the child printed nothing - every `.stdout`/`.stderr` read sits inside a fallback
     (`||` or `??`), or the body goes through whyFailed. A bare `e.stdout` prints a label and a colon and
     nothing else, which is the shape that cost a whole deploy run.

Files that already break these are recorded in tools/ci/child-failure-baseline.json so this fails on a new one
and on a baselined file that has since been fixed. The baseline may only shrink.

Usage:
  python3 tools/ci/lint-child-failures.py [--write-baseline] [--self-test]
Exit: 0 nothing new, 1 a new offender or a stale baseline line, 3 could not read the baseline.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASELINE = os.path.join(ROOT, 'tools/ci/child-failure-baseline.json')
SKIP_DIRS = {'node_modules', '.git', 'dist', 'build'}
SCAN = ('.mjs', '.js')
CATCH_HEAD = re.compile(r'catch\s*\(\s*([A-Za-z_$][\w$]*)\s*\)\s*\{')
CHILD_CALL = re.compile(r'execFileSync|spawnSync|execSync|execFile\b')
STREAM = re.compile(r'\.(stdout|stderr)\b')
STATUS = re.compile(r'\.(status|code)\b|whyFailed')


def catch_body(src, start):
    """src[start:] is just past the opening brace; return the body up to its matching close brace."""
    depth, i, n = 1, start, len(src)
    while i < n and depth:
        c = src[i]
        if c in '"\'`':
            q, i = c, i + 1
            while i < n and src[i] != q:
                i += 2 if src[i] == '\\' else 1
        elif c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return src[start:i]
        i += 1
    return src[start:start + 600]


def breaks(body):
    """Which of R1/R2 this catch body breaks. Empty list means it is fine."""
    if not STREAM.search(body):
        return []
    if 'whyFailed' in body:
        return []
    bad = []
    if not STATUS.search(body):
        bad.append('R1 does not name the exit status')
    bare = []
    for m in STREAM.finditer(body):
        tail = body[m.end():m.end() + 40]
        if '||' not in tail and '??' not in tail:
            bare.append(m.group(0))
    if bare:
        bad.append('R2 reads ' + ', '.join(sorted(set(bare))) + ' with nothing said when it is empty')
    return bad


def offenders():
    found = {}
    for base, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in files:
            if not name.endswith(SCAN):
                continue
            path = os.path.join(base, name)
            try:
                src = open(path, encoding='utf-8', errors='replace').read()
            except Exception:
                continue
            if not CHILD_CALL.search(src):
                continue
            rel = os.path.relpath(path, ROOT)
            hits = {}
            for m in CATCH_HEAD.finditer(src):
                bad = breaks(catch_body(src, m.end()))
                if bad:
                    hits[src[:m.start()].count('\n') + 1] = bad
            if hits:
                found[rel] = hits
    return found


def self_test():
    """Prove each rule fires on its own, and that the wrapper clears both."""
    cases = [
        ('a bare stream read', "catch (e) { console.log('failed: ' + e.stdout); }",
         ['R1', 'R2']),
        ('the message but not the status', "catch (e) { console.log('failed: ' + (e.stderr || e.message)); }",
         ['R1']),
        ('a status with a bare stream', "catch (e) { console.log('exit ' + e.status + ' ' + e.stdout); }",
         ['R2']),
        ('through the wrapper', "catch (e) { fails.push('failed: ' + whyFailed(e)); }", []),
        ('status and a fallback', "catch (e) { const o = String(e.stdout || ''); console.log('exit ' + e.status + ' ' + o); }", []),
    ]
    fails = 0
    for name, body, wants in cases:
        got = [b[:2] for b in breaks(body)]
        if got != wants:
            print('FAIL: %s -> %s, wanted %s' % (name, got or 'clean', wants or 'clean'))
            fails += 1
        else:
            print('PASS: %s -> %s' % (name, ', '.join(got) if got else 'clean'))
    if fails:
        print('lint-child-failures self-test: FAILED (%d)' % fails)
        return 1
    print('lint-child-failures self-test: each rule fires on its own and the wrapper clears both')
    return 0


def main():
    if '--self-test' in sys.argv:
        return self_test()
    now = offenders()
    if '--write-baseline' in sys.argv:
        with open(BASELINE, 'w', encoding='utf-8') as f:
            json.dump({'note': 'Catches that break R1 or R2 of tools/ci/lint-child-failures.py. The rule and why '
                               'it is narrow are in that file. This list may only shrink: fixing a catch means '
                               'deleting its line here.', 'files': now}, f, indent=2, sort_keys=True)
            f.write('\n')
        print('wrote %s with %d file(s)' % (os.path.relpath(BASELINE, ROOT), len(now)))
        return 0
    try:
        base = json.load(open(BASELINE, encoding='utf-8')).get('files', {})
    except Exception as e:
        print('COULD-NOT-RUN: %s could not be read (%s), so nothing here compared against it'
              % (os.path.relpath(BASELINE, ROOT), e))
        return 3
    new = sorted(set(now) - set(base))
    stale = sorted(set(base) - set(now))
    print('child failures: %d file(s) break the rule, %d recorded in the baseline' % (len(now), len(base)))
    bad = 0
    for f in new:
        for line, why in sorted(now[f].items()):
            print('FAIL: %s:%d %s. Use whyFailed from tools/ci/child-failure.mjs.' % (f, line, '; '.join(why)))
            bad = 1
    for f in stale:
        print('FAIL: %s is in the baseline and no longer breaks the rule, so its line is stale - delete it, the '
              'baseline may only shrink' % f)
        bad = 1
    if bad:
        return 1
    print('no catch breaks the rule except the recorded ones')
    return 0


if __name__ == '__main__':
    sys.exit(main())
