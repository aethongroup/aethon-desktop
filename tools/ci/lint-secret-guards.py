#!/usr/bin/env python3
"""Which workflows read a secret without the shared guard, counted from the tree, and a record that may only shrink.

A lane that cannot read its token must refuse or classify, never report clean. On 2026-12-16 and 17 that rule was
broken five times, and every one was caught by a person noticing rather than by the pipeline: an empty
CF_API_TOKEN for one scheduled run while the same secret worked minutes either side, a mount that vanished after a
sandbox restart, a weaker token that replaced a verified one and was read as success, a tag written before the
measurement, and a tag pushed on an unmeasured ship.

The guard is tools/ci/require-secret.sh - one script, called from the step that needs the value, which exits 3
naming the secret and the reason when it is empty or when its probe fails. This check is the other half: it reads
the tree and says how many workflows read one of these secrets and how many go through the guard, and it fails when
a workflow that reads a secret appears without one. That is the half that survives the 157th workflow, because it
does not depend on the new file's cooperation.

usage:
  lint-secret-guards.py              report and compare with the record
  lint-secret-guards.py --write      record today's list (debt, and it may only shrink)
  lint-secret-guards.py --self-test  prove each ending on files it writes itself
exit: 0 nothing new is unguarded, 1 a workflow reads a secret with no guard and the record does not know it, 3 nothing read
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORKFLOWS = os.path.join(ROOT, '.github', 'workflows')
RECORD = os.path.join(ROOT, 'tools', 'ci', 'secret-guard-debt.json')

SECRETS = ('CF_API_TOKEN', 'CLOUDFLARE_API_TOKEN', 'RELEASE_TOKEN')
GUARD = 'require-secret.sh'


def secrets_in(text):
    return sorted(s for s in SECRETS if re.search(r'\b' + s + r'\b', text))


def guarded_for(text, secret):
    """True when this file either calls the shared guard or carries its own emptiness test for that secret.

    The test is often on a variable the secret was assigned to, not on the secret's own name: lucid-web-deploy
    writes `CLOUDFLARE_API_TOKEN: ${{ secrets.CF_API_TOKEN }}` and then tests $CLOUDFLARE_API_TOKEN. A check that
    only looked for the secret's name counted that lane as unguarded, which is the direction that invents debt -
    the wrong direction, because it makes a paid debt look outstanding and nobody can tell which lines are real.
    """
    if GUARD in text:
        return True
    if re.search(r'\$\{' + secret + r':\?', text):
        return True
    names = {secret}
    for m in re.finditer(r'^\s*([A-Z_][A-Z0-9_]*):\s*\$\{\{\s*secrets\.' + secret + r'\s*\}\}', text, re.M):
        names.add(m.group(1))
    for n in sorted(names):
        if re.search(r'test\s+-[nz]\s+"?\$(?:\{)?' + n, text):
            return True
    return False


def scan(directory):
    """{workflow: {'secrets': [...], 'unguarded': [...]}} for every workflow that reads one of them."""
    out = {}
    if not os.path.isdir(directory):
        return None
    for name in sorted(os.listdir(directory)):
        if not (name.endswith('.yml') or name.endswith('.yaml')):
            continue
        try:
            text = open(os.path.join(directory, name), encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        hit = secrets_in(text)
        if not hit:
            continue
        unguarded = [s for s in hit if not guarded_for(text, s)]
        out[name] = {'secrets': hit, 'unguarded': unguarded}
    return out


def summarise(found):
    guarded = [n for n, v in found.items() if not v['unguarded']]
    unguarded = [n for n, v in found.items() if v['unguarded']]
    return guarded, unguarded


def compare(found, recorded):
    problems = []
    for name in sorted(found):
        if found[name]['unguarded'] and name not in recorded:
            problems.append(
                'UNGUARDED: .github/workflows/%s reads %s and neither calls tools/ci/%s nor tests it for emptiness. '
                'A run of it cannot tell an empty credential from a working one, so it can report clean on a secret it '
                'never read.' % (name, ', '.join(found[name]['unguarded']), GUARD))
        if not found[name]['unguarded'] and name in recorded:
            problems.append(
                'STALE RECORD: %s is recorded as unguarded and now guards %s - delete its entry rather than leaving the '
                'record claiming debt that is paid.' % (name, ', '.join(found[name]['secrets'])))
    for name in sorted(set(recorded) - set(found)):
        problems.append('STALE RECORD: %s is recorded as reading a secret and no longer does - delete its entry.' % name)
    return problems


def self_test():
    import tempfile
    ok = bad = 0

    def case(cond, name, detail=''):
        nonlocal ok, bad
        if cond:
            ok += 1
            print('ok   ' + name)
        else:
            bad += 1
            print('FAIL ' + name + (' :: ' + detail if detail else ''))

    with tempfile.TemporaryDirectory() as d:
        open(os.path.join(d, 'bare.yml'), 'w').write('        env:\n          T: ${{ secrets.CF_API_TOKEN }}\n        run: deploy\n')
        open(os.path.join(d, 'guarded.yml'), 'w').write('        run: |\n          bash tools/ci/require-secret.sh CF_API_TOKEN --why x\n')
        open(os.path.join(d, 'own-test.yml'), 'w').write('        run: |\n          test -n "$CF_API_TOKEN" || exit 3\n')
        open(os.path.join(d, 'colon.yml'), 'w').write('        run: echo "${RELEASE_TOKEN:?no token}"\n')
        open(os.path.join(d, 'derived.yml'), 'w').write(
            '        env:\n          CF: ${{ secrets.CF_API_TOKEN }}\n        run: |\n          test -n "$CF" || exit 3\n')
        open(os.path.join(d, 'clean.yml'), 'w').write('        run: echo hello\n')
        found = scan(d)
        case(sorted(found) == ['bare.yml', 'colon.yml', 'derived.yml', 'guarded.yml', 'own-test.yml'], 'every workflow that reads a secret is seen', str(sorted(found)))
        case(found['derived.yml']['unguarded'] == [],
             'a test on the variable the secret was assigned to counts as guarded', str(found['derived.yml']))
        case(found['bare.yml']['unguarded'] == ['CF_API_TOKEN'], 'a bare reference is unguarded', str(found['bare.yml']))
        case(found['guarded.yml']['unguarded'] == [], 'calling the shared guard counts as guarded', str(found['guarded.yml']))
        case(found['own-test.yml']['unguarded'] == [], 'a file with its own emptiness test counts as guarded', str(found['own-test.yml']))
        case(found['colon.yml']['unguarded'] == [], '${VAR:?} counts as guarded', str(found['colon.yml']))
        g, u = summarise(found)
        case(u == ['bare.yml'], 'the unguarded list is the bare one and nothing else', str(u))
        # The record holds the UNGUARDED ones only; recording a guarded file is itself a stale claim.
        case(compare(found, {'bare.yml': {}}) == [], 'a record that names only the unguarded file is not a problem',
             str(compare(found, {'bare.yml': {}})))
        case(any('STALE RECORD: guarded.yml' in x for x in compare(found, {'bare.yml': {}, 'guarded.yml': {}})),
             'recording a guarded file is a stale claim', str(compare(found, {'bare.yml': {}, 'guarded.yml': {}})))
        p = compare(found, {})
        case(len(p) == 1 and p[0].startswith('UNGUARDED'), 'an unrecorded unguarded workflow fails', str(p))
        p = compare(found, {'bare.yml': {}, 'gone.yml': {}})
        case(any(x.startswith('STALE RECORD: gone.yml') for x in p), 'a recorded workflow that no longer exists fails', str(p))
        p = compare(found, {'bare.yml': {}, 'own-test.yml': {}})
        case(any('STALE RECORD: own-test.yml' in x for x in p), 'a workflow that started guarding fails the stale record', str(p))

    case(scan(os.path.join(ROOT, 'does-not-exist')) is None, 'an unreadable directory is not a pass', 'returned something')
    print('\nself-test: %d checks passed' % ok if not bad else '\nself-test: %d of %d failed' % (bad, ok + bad))
    return 0 if not bad else 1


def main():
    if '--self-test' in sys.argv:
        return self_test()
    found = scan(WORKFLOWS)
    if found is None:
        print('COULD-NOT-RUN: %s is not a directory, so no workflow was read' % WORKFLOWS)
        return 3
    guarded, unguarded = summarise(found)
    if '--write' in sys.argv:
        doc = {
            'note': 'Workflows that read one of %s without tools/ci/require-secret.sh and without their own emptiness '
                    'test. Debt, and it may only shrink: the check fails when a workflow that reads a secret appears '
                    'here and the record does not name it, and it fails the other way when a recorded workflow starts '
                    'guarding, so the list cannot rot into a claim.' % ', '.join(SECRETS),
            'recorded_at': __import__('datetime').date.today().isoformat(),
            'secrets': list(SECRETS),
            'unguarded': {n: found[n]['unguarded'] for n in unguarded},
        }
        json.dump(doc, open(RECORD, 'w', encoding='utf-8'), indent=1, sort_keys=True)
        open(RECORD, 'a').write('\n')
        print('recorded %d unguarded workflow(s) in %s' % (len(unguarded), RECORD))
        return 0
    recorded = None
    try:
        recorded = (json.load(open(RECORD, encoding='utf-8')) or {}).get('unguarded')
    except (OSError, ValueError):
        recorded = None
    if recorded is None:
        print('COULD-NOT-RUN: %s is missing or unreadable, so what the tree is allowed to be unguarded is unknown'
              % RECORD)
        return 3
    problems = compare(found, recorded)
    for line in problems:
        print(line)
    print('secret guards: %d workflow(s) read one of these secrets, %d go through the guard, %d do not, %d recorded as debt'
          % (len(found), len(guarded), len(unguarded), len(recorded)))
    if problems:
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
