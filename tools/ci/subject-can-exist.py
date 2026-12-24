#!/usr/bin/env python3
"""A rule's subject must be able to exist in a plain checkout.

Four locks tonight had one shape: a rule that cannot run in a checkout, and a gate that refuses a rule it could
not run, so the rule refuses every push whose base moves inside it. They were a subject in a tree that is
generated at build time (eon-android-src/www), a subject under .gitignore (ident-console/dist/worker.mjs), a rule
pointed at a product that does not publish the document it reads, and a base-caused failure attributed to whoever
pushed. The first two are the same question asked of a path, and this asks it: is the path a rule reads one that
can be in the repository at all?

  generated:  a sibling GENERATED-*.md says the tree is built, not committed
  ignored:    .gitignore excludes the path, so its contents are a property of the machine
  absent:     the path is not tracked, so a fresh clone does not have it

A rule may name such a path deliberately - it then must be declared below with its reason, and the declaration is
what makes it a decision rather than an accident. Anything else is refused by name.

Usage: python3 tools/ci/subject-can-exist.py [--root .] [--selftest]
"""
import os, re, subprocess, sys, tempfile, shutil

TABLE = 'tools/ci/pre-push-consistency.sh'
PATH_ARG = re.compile(r'(?:--dir|--file|--tree|--src|--apk|--out)[= ]+([^\s|]+)')
DECLARED = {
    # path: reason it may be absent, ignored or generated
}


def rules(root):
    out = []
    p = os.path.join(root, TABLE)
    for line in open(p, encoding='utf-8'):
        if line.startswith('#') or '|' not in line:
            continue
        parts = line.rstrip('\n').split('|')
        if len(parts) < 2 or not re.match(r'^[a-z0-9-]+: ', parts[0]):
            continue
        out.append((parts[0].split(':')[0], parts[1]))
    return out


def generated_marker(root, path):
    """A GENERATED-<name>.md in a directory marks that directory as built, so walk the path's ancestors.

    The marker names the thing it describes, which is how eon-android-src/GENERATED-www.md says the www tree is
    built rather than committed. Looking at a path's siblings instead would call every tracked tree generated,
    which the self-test catches: web/GENERATED-www.md sits beside web/i18n and says nothing about it."""
    parts = path.strip('/').split('/')
    for i in range(1, len(parts) + 1):
        anc = os.path.join(root, *parts[:i])
        parent = os.path.dirname(anc) or root
        name = os.path.basename(anc)
        if os.path.exists(os.path.join(parent, 'GENERATED-%s.md' % name)):
            return True
    return False


def kind(root, path):
    if generated_marker(root, path):
        return 'generated'
    r = subprocess.run(['git', '-C', root, 'check-ignore', '-q', path], capture_output=True)
    if r.returncode == 0:
        return 'ignored'
    r = subprocess.run(['git', '-C', root, 'ls-files', '--error-unmatch', path], capture_output=True)
    if r.returncode != 0:
        return 'absent'
    return None


def check(root):
    bad = []
    for name, command in rules(root):
        for path in PATH_ARG.findall(command):
            if path.startswith('$') or path.startswith('/'):
                continue
            k = kind(root, path)
            if k and path not in DECLARED:
                bad.append((name, path, k))
    return bad


def selftest():
    tmp = tempfile.mkdtemp()
    try:
        subprocess.run(['git', 'init', '-q', tmp], check=True)
        os.makedirs(os.path.join(tmp, 'tools', 'ci'))
        os.makedirs(os.path.join(tmp, 'web', 'i18n'))
        open(os.path.join(tmp, 'web', 'i18n', 'af.js'), 'w').write('{}\n')
        open(os.path.join(tmp, 'web', 'GENERATED-www.md'), 'w').write('generated\n')
        os.makedirs(os.path.join(tmp, 'web', 'www', 'i18n'))
        open(os.path.join(tmp, 'web', 'www', 'i18n', 'af.js'), 'w').write('{}\n')
        open(os.path.join(tmp, '.gitignore'), 'w').write('dist/\n')
        os.makedirs(os.path.join(tmp, 'console', 'dist'))
        open(os.path.join(tmp, 'console', 'dist', 'worker.mjs'), 'w').write('\n')
        subprocess.run(['git', '-C', tmp, 'add', '-f', 'web', '.gitignore'], check=True)
        cases = [
            ('a tracked source tree passes', 'web/i18n', None),
            ('a generated tree is refused', 'web/www/i18n', 'generated'),
            ('a path under .gitignore is refused', 'console/dist/worker.mjs', 'ignored'),
            ('a path no clone would have is refused', 'nowhere/i18n', 'absent'),
        ]
        fails = 0
        for label, path, want in cases:
            got = kind(tmp, path)
            if got != want:
                print('FAIL %s: wanted %r, got %r' % (label, want, got)); fails += 1
            else:
                print('ok   %s [%s]' % (label, got or 'tracked'))
        print('PASS subject-can-exist: %d case(s)' % len(cases) if not fails else 'FAILED: %d case(s)' % fails)
        return 1 if fails else 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    root = '.'
    if '--root' in sys.argv:
        root = sys.argv[sys.argv.index('--root') + 1]
    if '--selftest' in sys.argv:
        sys.exit(selftest())
    bad = check(root)
    for name, path, k in bad:
        print('FAIL: rule %s reads %s, which is %s' % (name, path, k))
    print('%d rule(s) checked, %d subject(s) that cannot exist in a checkout' % (len(rules(root)), len(bad)))
    sys.exit(1 if bad else 0)
