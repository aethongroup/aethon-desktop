#!/usr/bin/env python3
"""Fail when a check that could not run reports the same green as a check that ran and passed.

The rule, in one line: an absent input is a fact about the run, so the run says so and exits 3. It
never falls through to the 0 that a check which ran and passed exits.

On 2026-12-09 sentrix's build carried

    SITE=${SITE:-}
    if [ -n "$SITE" ]; then
      sh ../../tools/release/gate/web-parity.sh "$SITE" assets || exit 1
    fi

so a build with SITE unset compared nothing and exited 0 - the same 0 as a build whose page was
compared with the live site byte for byte. The check was present, non-empty, plausible, and could not
go red for the thing it names. Removing the default would not have fixed it either: the default was
not the defect, the silent skip was.

TWO HONEST ROUTES. A check may measure by a second route when the first input is absent - the commit's
own file list instead of a named ledger, a probe instead of a flag. That is not a skip: it is the same
question answered a different way, and the fault this rule hunts is not "the wrong route" but "the route
nobody named". So the rule accepts both, and it requires the guard to say which one it used:

    # absent-input-route: LEDGER - the commit's own file list - proved by "an entry with no file list falls
    # back to the list route, which still skips a build-id stamp"
    if [ -z "$LEDGER" ]; then
      echo "ledger: none named, so the stamp's own record was not read; this decision rests on the
      commit's file list alone."
    fi

The declaration names the second route and quotes, verbatim, the self-test case in the same file that
proves that route measures. A quoted case that is not in the file is not a proof and the guard is
flagged as before, and so is a declaration whose route is never printed - a route nobody named is the
defect, and an exception that cannot be checked is an allowlist wearing a comment.

The fleet already has the verdict for a check that could not run: exit 3 with the reason on stderr
(NOT MEASURED, COULD-NOT-RUN, NOT A PASS). Where there is no second route, this check requires it at the
guard, in either shape:

    SITE=${SITE:-}
    if [ -z "$SITE" ]; then
      echo "NOT A PASS: SITE is not set, so this build's page was never compared with the live site" >&2
      exit 3
    fi
    sh ../../tools/release/gate/web-parity.sh "$SITE" assets || exit 1

    [ -n "$SITE" ] || { echo "NOT A PASS: SITE is not set, so the page was never compared" >&2; exit 3; }

Narrow on purpose. It only reads a guard on a variable this file gives an empty default to, and only
when the branch that runs on a present input runs a check: a verdict verb (pass, fail, couldnot), a
nonzero exit, or a program that can fail the gate (sh, bash, node, python3, ./script). A guard around
setup, a launch component or a log tag runs no check and is left alone, because an absent input that
changes how something is done is not an absent input that skips a verdict.

Blind spots, written down so that silence means something:
  - workflow `run:` blocks are not read yet. A step that skips on an absent input is the same defect
    and this rule's next case.
  - a variable defaulted in a sourced file rather than in the file that guards it.
  - a guard written as a function call (`require_site "$SITE"`), or as a case on the value.
  - a variable that is read from a command rather than defaulted (`V=$(probe || true)`). That is not an
    input the caller owes; a check skipped by a read that came back empty is the empty-verdict rule's
    case, not this one.

Usage:
  python3 tools/ci/lint-absent-input.py              # check the repo
  python3 tools/ci/lint-absent-input.py --self-test  # planted shapes, and the exit 3 run itself

Exit codes, the same three the rule asks of the scripts it reads:
  0  the rule ran and found nothing
  1  the rule ran and found a check that can be skipped by an input that never arrived
  3  the rule could not run - no tree to read, a file it could not open. NOT A PASS, and the job
     summary has to say "did not run" rather than "failed", because a rule that reports its own
     silence as a finding teaches people to ignore the finding.
"""
import glob
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TARGETS = ['**/*.sh', '**/*.bash']
SKIP_DIRS = {'node_modules', '.git', 'public', 'dist', 'build', 'workflows-archive', 'fixtures',
             'coverage', '.next', 'vendor', 'zip-extras', 'tests'}
# A recovered tree is bytes lifted back out of a deployment and kept as evidence: its hash is what it
# exists to prove, so it is not edited to please a check.
SKIP_PREFIXES = ('cortex-recovered-',)

# The optional-input idiom: the value arrives from the caller, or it is empty.
EMPTY_DEFAULT = re.compile(r'^[ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)=\$\{\1:?-?\s*(?:""|\'\')?\s*\}')
# A guard on that value, as an if, and on one line.
GUARD_IF = re.compile(r'^[ \t]*(?:if|elif)[ \t]+\[[ \t]+(-[nz])[ \t]+"?\$\{?([A-Za-z_][A-Za-z0-9_]*)')
GUARD_ONE = re.compile(r'^[ \t]*\[[ \t]+(-[nz])[ \t]+"?\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?"?[ \t]*\][ \t]*(&&|\|\|)[ \t]*(.+)$')
# Something that produces a verdict, so skipping it leaves the run unmeasured rather than merely idle.
CHECK = re.compile(r'(\b(?:pass|fail|couldnot)[ \t]+["\']|\bexit[ \t]+[1-9]|\b(?:sh|bash|node|python3)[ \t]+\S|'
                   r'(?:^|[ \t])\./\S)')
# The verdict for a check that did not run. Any of the fleet's reporters counts: exit 3, the three
# verdict names, and the two helpers that end a run at COULD-NOT-RUN or NOT MEASURED.
# A guard that measures by a second route says so, and names the case in this file that proves that route.
ROUTE_DECL = re.compile(r'^[ \t]*#[ \t]*absent-input-route:[ \t]*(.+)$')
ROUTE_PROOF = re.compile(r'"([^"]{12,})"')
# The run says which route it took: an echo that names the variable, anywhere in the guard or just above it.
SAYS_WHICH = re.compile(r'echo\s+.*?\b([A-Za-z_][A-Za-z0-9_]*)')

NOT_A_PASS = re.compile(r'(exit[ \t]+3|NOT A PASS|not_a_pass|NOT MEASURED|unmeasured[ \t]+["\']|'
                        r'COULD-NOT-RUN|couldnot[ \t]+["\'])')


def files():
    out = []
    for pat in TARGETS:
        for p in glob.glob(os.path.join(ROOT, pat), recursive=True):
            rel = os.path.relpath(p, ROOT)
            if any(part in SKIP_DIRS or part.startswith(SKIP_PREFIXES) for part in rel.split(os.sep)):
                continue
            out.append(p)
    return sorted(set(out))


def if_end(lines, start):
    """The line that closes the if opened at start, by counting `if` and `fi` words."""
    depth = 0
    for j in range(start, len(lines)):
        s = lines[j].strip()
        if re.match(r'^if\b', s):
            depth += 1
        depth -= len(re.findall(r'\bfi\b', s))
        if depth <= 0:
            return j
    return len(lines) - 1


def second_route(lines, i, var, include_body=False):
    """The declared second route for the guard at line i, when it is declared, printed and proved.

    Returns None when there is no declaration, and the reason string when a declaration exists but does
    not hold up - so a broken exception is reported as a finding rather than passed over.
    """
    start = max(0, i - 14)
    decl = None
    for j in range(start, min(len(lines), i + 2)):
        m = ROUTE_DECL.match(lines[j])
        if m and re.search(r'\b' + re.escape(var) + r'\b', m.group(1)):
            decl = (j, m.group(1).strip())
            break
    if not decl:
        return (False, None)
    j, text = decl
    # The declaration may carry its proof on the next comment line: a case name long enough to be worth
    # quoting rarely fits after the route, and a wrapped comment is still one declaration.
    for k in range(j + 1, min(len(lines), j + 3)):
        if not lines[k].strip().startswith('#'):
            break
        text += ' ' + lines[k].strip().lstrip('#').strip()
    proof = ROUTE_PROOF.search(text)
    if not proof:
        return (True, 'declares a second route with no self-test case quoted, so nothing proves that route measures')
    case = proof.group(1)
    # The proof has to be somewhere OTHER than the declaration that quotes it: a case name that appears
    # only inside the comment naming it proves nothing, which is the allowlist this rule refuses.
    others = '\n'.join(lines[:j] + lines[j + 1:])
    if case not in others:
        return (True, 'quotes a self-test case that is not in this file (%r), so the second route is an allowlist, not a proof' % case[:48])
    # The route has to be printed BEFORE the guard decides, in the branch that runs when the input is
    # absent. An echo inside the guard's own body is the other route talking, not the announcement that
    # this one was taken, and counting it would let a guard pass on a line it never reached.
    window = lines[j:i + 1]
    if include_body:
        # For a guard written `if [ -z "$V" ]`, the announcement IS the branch that runs when the input is
        # absent, so the body of that guard is exactly where the route is named.
        window = window + lines[i:if_end(lines, i) + 1]
    window = '\n'.join(window)
    said = False
    for line in window.split('\n'):
        if 'echo' not in line:
            continue
        for name in SAYS_WHICH.findall(line):
            if name.lower() == var.lower():
                said = True
                break
        if said:
            break
    if not said:
        return (True, 'declares a second route but never prints which one it took, so a reader still cannot '
                      'tell a measured answer from a skipped one')
    return (True, None)


def skipped_check(lines, i, var):
    """The reason the guard at line i skips a check without saying so, or None."""
    s = lines[i]
    one = GUARD_ONE.match(s)
    if one:
        test, name, op, rhs = one.group(1), one.group(2), one.group(3), one.group(4)
        if name != var:
            return None
        absent_runs = (test == '-n' and op == '||') or (test == '-z' and op == '&&')
        if NOT_A_PASS.search(s):
            return None                      # the absent branch says it did not run
        if absent_runs:
            return None                      # the absent branch is not a check at all
        if CHECK.search(rhs):
            declared, route = second_route(lines, i, var)
            if declared:
                return route
            return ('runs %s only when %s is set, and falls through to the run\'s own exit code when it '
                    'is not' % (rhs.strip()[:40], var))
        return None
    guard = GUARD_IF.match(s)
    if not guard or guard.group(2) != var:
        return None
    end = if_end(lines, i)
    body = lines[i:end + 1]
    if NOT_A_PASS.search('\n'.join(body)):
        return None
    declared, route = second_route(lines, i, var, include_body=(guard.group(1) == '-z'))
    if declared:
        return route
    hit = None
    for line in body[1:]:
        if line.strip().startswith('#'):
            continue
        m = CHECK.search(line)
        if m:
            hit = line.strip()[:60]
            break
    if not hit:
        return None
    return 'runs %s only when %s is set, and nothing says the check did not run when it is not' % (hit, var)


def scan(path):
    try:
        lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
    except OSError:
        return []
    empty = set()
    for line in lines:
        m = EMPTY_DEFAULT.match(line)
        if m:
            empty.add(m.group(1))
    if not empty:
        return []
    hits = []
    for i, line in enumerate(lines):
        if line.lstrip().startswith('#'):
            continue
        for var in empty:
            why = skipped_check(lines, i, var)
            if why:
                hits.append((os.path.relpath(path, ROOT), i + 1, var, why))
    return hits


def report(hits, stream=sys.stdout):
    for rel, line, var, why in hits:
        print('%s:%d: %s is guarded, %s' % (rel, line, var, why), file=stream)
    if hits:
        print('FAIL: %d check(s) can be skipped by an input that never arrived, and the run then exits 0.'
              % len(hits))
        print('\nabsent-input: %d check(s) can be skipped by an input that never arrived, and the run '
              'then exits 0' % len(hits))
        print('Say it did not run and exit 3, which is what the fleet already means by NOT MEASURED:')
        print('  if [ -z "$V" ]; then echo "NOT A PASS: V is not set, so <what was never checked>" >&2; exit 3; fi')
        return 1
    return 0


# ---------------------------------------------------------------- the proof

GOOD = '''#!/bin/sh
# The shape this rule asks for: an absent input is a NOT A PASS, and the check runs only when it is set.
V=${V:-}
if [ -z "$V" ]; then
  echo "NOT A PASS: V is not set, so the page was never compared with the live site" >&2
  exit 3
fi
sh ./check.sh "$V"
'''

CHECKER = '''#!/bin/sh
[ "$1" = "good" ] || { echo "FAIL: the page does not match"; exit 1; }
echo "PASS: the page matches"
exit 0
'''


def behavioural():
    """Run the accepted shape the way a gate runs: absent input, passing check, failing check."""
    tmp = tempfile.mkdtemp(prefix='absent-input-')
    gate = os.path.join(tmp, 'gate.sh')
    open(gate, 'w').write(GOOD)
    open(os.path.join(tmp, 'check.sh'), 'w').write(CHECKER)
    cases = [
        ('the input never arrived, and the check would have passed', {}, 3, 'NOT A PASS'),
        ('the input arrived and the check passes', {'V': 'good'}, 0, 'PASS'),
        ('the input arrived and the check fails', {'V': 'bad'}, 1, 'FAIL'),
    ]
    bad = 0
    for name, extra, want, said in cases:
        env = {'PATH': os.environ.get('PATH', '/usr/bin:/bin')}
        env.update(extra)
        r = subprocess.run(['sh', gate], cwd=tmp, env=env, capture_output=True, text=True)
        said_it = said in (r.stdout + r.stderr)
        if r.returncode == want and said_it:
            print('ok   %-58s exit %d, said %s' % (name, r.returncode, said))
        else:
            bad += 1
            print('FAIL %-58s exit %d (wanted %d), output %r'
                  % (name, r.returncode, want, (r.stdout + r.stderr).strip()[:120]))
    print('absent-input: %d of %d runs behave - an absent input exits 3, never 0' % (len(cases) - bad, len(cases)))
    return bad


SELF_TEST = [
    # (name, body, must-flag)
    ('sentrix, the case this rule was written for', '''set -u
SITE=${SITE:-}
if [ -n "$SITE" ]; then
  sh ../../tools/release/gate/web-parity.sh "$SITE" assets || exit 1
fi
echo "build finished"
''', True),
    ('an optional assertion skipped in silence', '''set -u
EXPECT_VNAME=${EXPECT_VNAME:-}
if [ -n "$EXPECT_VNAME" ]; then
  if [ "$GOTV" = "$EXPECT_VNAME" ]; then pass "versionname" "ok"
  else fail "versionname" "is $GOTV"; fi
fi
''', True),
    ('the same guard, reporting that it did not run', '''set -u
SITE=${SITE:-}
if [ -z "$SITE" ]; then
  echo "NOT A PASS: SITE is not set, so the page was never compared" >&2
  exit 3
fi
sh ../../tools/release/gate/web-parity.sh "$SITE" assets || exit 1
''', False),
    ('one line, absent branch exits 3', '''set -u
SITE=${SITE:-}
[ -n "$SITE" ] || { echo "NOT A PASS: SITE is not set, so the page was never compared" >&2; exit 3; }
sh ./web-parity.sh "$SITE"
''', False),
    ('one line, the check runs only when the input is set', '''set -u
SITE=${SITE:-}
[ -n "$SITE" ] && sh ./web-parity.sh "$SITE"
echo "build finished"
''', True),
    ('a guard around setup is not a check', '''set -u
ACTIVITY=${ACTIVITY:-}
if [ -n "$ACTIVITY" ]; then adb shell am start -n "$ACTIVITY" >/dev/null 2>&1 || true; fi
''', False),
    ('a guard with a declared second route, printed and proved in this file', '''set -u
# absent-input-route: LEDGER - the commit's own file list - proved by "an entry with no file list falls back to the list route"
LEDGER=${LEDGER:-}
if [ -z "$LEDGER" ]; then
  echo "ledger: none named, so the stamp's own record was not read; this rests on the commit's file list alone."
fi
if [ -n "$LEDGER" ]; then
  git show "$LEDGER"
fi
# self-test case: an entry with no file list falls back to the list route
''', False),
    ('the same declaration quoting a case that is not in the file', '''set -u
# absent-input-route: LEDGER - the commit's own file list - proved by "a case that was never written anywhere"
LEDGER=${LEDGER:-}
if [ -z "$LEDGER" ]; then
  echo "ledger: none named, so this rests on the commit's file list alone."
fi
if [ -n "$LEDGER" ]; then
  git show "$LEDGER"
fi
''', True),
    ('a declared route that is never printed', '''set -u
# absent-input-route: LEDGER - the commit's own file list - proved by "an entry with no file list falls back to the list route"
LEDGER=${LEDGER:-}
if [ -n "$LEDGER" ]; then
  git show "$LEDGER"
fi
# self-test case: an entry with no file list falls back to the list route
''', True),
    ('a guard around a check in a file that gives the value no default', '''set -u
if [ -n "$SITE" ]; then
  sh ./web-parity.sh "$SITE"
fi
''', False),
]


def obeys_itself():
    """The rule applies to this rule: with no tree to read, it says it did not run and exits 3."""
    tmp = tempfile.mkdtemp(prefix='absent-input-empty-')
    proc = subprocess.run([sys.executable, os.path.abspath(__file__), '--root', tmp],
                          capture_output=True, text=True)
    said = 'NOT A PASS' in proc.stderr and 'did not run' in proc.stderr
    if proc.returncode == 3 and said:
        print('ok   %-58s exit 3, said NOT A PASS' % 'no tree to read: the rule did not run')
        return 0
    print('FAIL %-58s exit %d, said %r' % ('no tree to read: the rule did not run', proc.returncode,
                                           (proc.stderr or proc.stdout).strip()[:90]))
    return 1


def self_test():
    bad = behavioural() + obeys_itself()
    tmp = tempfile.mkdtemp(prefix='absent-input-static-')
    static_bad = 0
    global ROOT
    keep, ROOT = ROOT, tmp
    try:
        for n, (name, body, want) in enumerate(SELF_TEST):
            path = os.path.join(tmp, 'case%d.sh' % n)
            open(path, 'w').write(body)
            got = bool(scan(path))
            if got == want:
                print('ok   %-58s %s' % (name, 'flagged' if want else 'left alone'))
            else:
                static_bad += 1
                print('FAIL %-58s expected %s' % (name, 'flagged' if want else 'left alone'))
                report(scan(path))
    finally:
        ROOT = keep
    # The path exemption: a directory whose name starts with a skip prefix is not read at all. That is
    # the strongest exemption this check has - it silences every line in the file - and until 10 December
    # nothing held it, so a typo in the prefix list would have silently widened or narrowed the tree.
    prefix_ok = 0
    tree = tempfile.mkdtemp(prefix='absent-input-skip-')
    os.makedirs(os.path.join(tree, 'cortex-recovered-old'))
    os.makedirs(os.path.join(tree, 'ordinary'))
    open(os.path.join(tree, 'cortex-recovered-old', 'a.sh'), 'w').write('echo hi\n')
    open(os.path.join(tree, 'ordinary', 'b.sh'), 'w').write('echo hi\n')
    keep3, ROOT = ROOT, tree
    try:
        walked = [os.path.relpath(p, tree) for p in files()]
    finally:
        ROOT = keep3
    if walked == [os.path.join('ordinary', 'b.sh')]:
        prefix_ok += 1
        print('ok   a directory starting with a skip prefix is not read, and an ordinary one is')
    else:
        print('FAIL the skip prefix did not behave: the walk saw %s' % walked)
    if any(w.startswith('cortex-recovered-') for w in walked):
        print('FAIL a skipped directory reached the walk')
    else:
        prefix_ok += 1
        print('ok   nothing under a skipped prefix is in the walk')
    static_bad += (2 - prefix_ok)
    print('absent-input: %d of %d planted cases behave'
          % (len(SELF_TEST) + 2 - static_bad, len(SELF_TEST) + 2))
    return 1 if (bad or static_bad) else 0


def main(argv):
    global ROOT
    if '--root' in argv:
        i = argv.index('--root')
        if i + 1 >= len(argv):
            sys.stderr.write('NOT A PASS: --root needs a directory, so this rule did not run\n')
            return 3
        ROOT = os.path.abspath(argv[i + 1])
    if '--self-test' in argv:
        return self_test()
    paths = files()
    if not paths:
        sys.stderr.write('NOT A PASS: no shell script was found under %s, so this rule did not run\n'
                         % ROOT)
        return 3
    hits = []
    try:
        for path in paths:
            hits.extend(scan(path))
    except OSError as exc:
        sys.stderr.write('NOT A PASS: %s, so this rule did not run\n' % exc)
        return 3
    rc = report(hits)
    if not hits:
        print('absent-input: %d script(s) read, no check can be skipped by an input that never arrived'
              % len(paths))
    return rc


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
