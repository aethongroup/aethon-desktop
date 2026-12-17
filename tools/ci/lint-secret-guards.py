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
    """The secrets this file really needs read, not every name that looks like one.

    A file that writes `CLOUDFLARE_API_TOKEN: ${{ secrets.CF_API_TOKEN }}` mentions two names and needs one
    credential: the second is a variable the first was assigned to, and demanding a guard for it invents debt in the
    direction that hides the real lines. So a name that only ever appears as the left side of such an assignment,
    and never as secrets.NAME, is not a secret this file has to guard.
    """
    out = []
    for s in SECRETS:
        if not re.search(r'\b' + s + r'\b', text):
            continue
        derived = re.search(r'^\s*' + s + r':\s*\$\{\{\s*secrets\.(\w+)\s*\}\}', text, re.M)
        reads_itself = re.search(r'secrets\.' + s + r'\b', text)
        if derived and derived.group(1) in SECRETS and not reads_itself:
            continue
        out.append(s)
    return sorted(out)


def guarded_for(text, secret):
    """True when this file calls the guard for that secret AND asserts at the end that the guard ran.

    Both halves, because either alone is a lane that can report success without reading its credential: the guard
    without the assertion is a step a lane can skip, and the assertion without the guard is an assertion that always
    fails. A file that carries only its own emptiness test is not counted - its test proves the value was there at
    that line, and says nothing about whether the run's result was reported on a credential it never read.
    """
    calls = re.search(r'require-secret\.sh\s+' + secret + r'\b', text)
    asserts = re.search(r'--assert-guarded[^\n]*\b' + secret + r'\b', text)
    if calls and asserts:
        return True
    # A job with no checkout cannot run the shared script - the runner answers 127 because the file is not in the
    # workspace - so those jobs carry the same rule inline: refuse on an empty value and leave the same marker.
    # It is a second implementation, and it is counted as guarded only when BOTH halves are there, the same rule
    # as the script's.
    inline_guard = re.search(r'COULD-NOT-RUN: ' + secret + r' is empty', text)
    inline_marker = re.search(r'secret-guard/' + secret, text)
    inline_assert = re.search(r'this run never read ' + secret, text)
    return bool(inline_guard and inline_marker and inline_assert)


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
                'UNGUARDED: .github/workflows/%s reads %s and does not both call tools/ci/%s for it and assert at the '
                'end that the guard ran. A run of it cannot tell an empty credential from a working one, and nothing '
                'in it stops the run reporting success on a secret it never read.' % (name, ', '.join(found[name]['unguarded']), GUARD))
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
        open(os.path.join(d, 'guarded.yml'), 'w').write(
            '        run: |\n          bash tools/ci/require-secret.sh CF_API_TOKEN --why x\n'
            '      - run: bash tools/ci/require-secret.sh --assert-guarded CF_API_TOKEN\n')
        open(os.path.join(d, 'half.yml'), 'w').write('        run: |\n          bash tools/ci/require-secret.sh CF_API_TOKEN --why x\n')
        open(os.path.join(d, 'own-test.yml'), 'w').write('        run: |\n          test -n "$CF_API_TOKEN" || exit 3\n')
        open(os.path.join(d, 'colon.yml'), 'w').write('        run: echo "${RELEASE_TOKEN:?no token}"\n')
        open(os.path.join(d, 'derived.yml'), 'w').write(
            '        env:\n          CF: ${{ secrets.CF_API_TOKEN }}\n        run: |\n          test -n "$CF" || exit 3\n')
        open(os.path.join(d, 'clean.yml'), 'w').write('        run: echo hello\n')
        found = scan(d)
        case(sorted(found) == ['bare.yml', 'colon.yml', 'derived.yml', 'guarded.yml', 'half.yml', 'own-test.yml'], 'every workflow that reads a secret is seen', str(sorted(found)))
        case(found['half.yml']['unguarded'] == ['CF_API_TOKEN'],
             'the guard without the assertion is not guarded', str(found['half.yml']))
        case(found['derived.yml']['unguarded'] == ['CF_API_TOKEN'],
             'a test on the assigned variable is not the shared guard either', str(found['derived.yml']))
        case(found['bare.yml']['unguarded'] == ['CF_API_TOKEN'], 'a bare reference is unguarded', str(found['bare.yml']))
        case(found['guarded.yml']['unguarded'] == [], 'calling the shared guard counts as guarded', str(found['guarded.yml']))
        case(found['own-test.yml']['unguarded'] == ['CF_API_TOKEN'],
             'a file with only its own emptiness test is NOT guarded: the test is not the assertion', str(found['own-test.yml']))
        case(found['colon.yml']['unguarded'] == ['RELEASE_TOKEN'], '${VAR:?} alone is not guarded either', str(found['colon.yml']))
        g, u = summarise(found)
        case(sorted(u) == ['bare.yml', 'colon.yml', 'derived.yml', 'half.yml', 'own-test.yml'], 'the unguarded list is every file without both halves', str(u))
        # The record holds the UNGUARDED ones only; recording a guarded file is itself a stale claim.
        rec = {n: {} for n in u}
        case(compare(found, rec) == [], 'a record that names every unguarded file is not a problem', str(compare(found, rec)))
        case(any('STALE RECORD: guarded.yml' in x for x in compare(found, {'bare.yml': {}, 'guarded.yml': {}})),
             'recording a guarded file is a stale claim', str(compare(found, {'bare.yml': {}, 'guarded.yml': {}})))
        p = compare(found, {})
        case(len(p) == len(u) and all(x.startswith('UNGUARDED') for x in p), 'an unrecorded unguarded workflow fails', str(p))
        p = compare(found, dict(rec, **{'gone.yml': {}}))
        case(any(x.startswith('STALE RECORD: gone.yml') for x in p), 'a recorded workflow that no longer exists fails', str(p))
        p = compare(found, dict(rec, **{'guarded.yml': {}}))
        case(any('STALE RECORD: guarded.yml' in x for x in p), 'a workflow that started guarding fails the stale record', str(p))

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
