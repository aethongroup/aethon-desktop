#!/usr/bin/env python3
"""Put the secret guard, and the assertion that it ran, into a workflow that reads a secret.

Two layers, and the second is the one that matters: the guard refuses an empty value, and the assertion at the end
of the run refuses to let a run that never called the guard report success. A lane that forgets the assertion is a
lane that reports success without a guard, which is the failure this whole exercise exists to stop - so the lint
counts a workflow as guarded only when both are present.

Edits are textual and every file is re-parsed before it is written. A file this cannot place safely is skipped and
named rather than half-edited: a broken workflow is a worse outcome than an unguarded one, because it takes the
whole run down instead of one check.

usage:
  apply-secret-guard.py <workflow> --secret RELEASE_TOKEN --why "the release it publishes" [--dry-run]
  apply-secret-guard.py --all --dry-run
"""
import os
import re
import sys

import yaml

GUARD = 'require-secret.sh'


def job_bounds(lines):
    """[(start, end, name)] for each job block, in file order.

    Only keys under the top-level `jobs:` are jobs. The first version of this matched every two-space key and took
    `workflow_dispatch:` under `on:` for a job called workflow_dispatch - which is why it found no steps in 129 files
    and would have edited nothing while reporting a clean run.
    """
    out, cur, name = [], None, None
    in_jobs = False
    for i, line in enumerate(lines):
        if re.match(r'^jobs:\s*$', line):
            in_jobs = True
            continue
        if in_jobs and re.match(r'^[A-Za-z]', line) and not line.startswith(' '):
            in_jobs = False
        if not in_jobs:
            continue
        m = re.match(r'^  ([A-Za-z0-9_-]+):\s*$', line)
        if m:
            if cur is not None:
                out.append((cur, i, name))
            cur, name = i, m.group(1)
    if cur is not None:
        out.append((cur, len(lines), name))
    return out


def insert(text, secret, why):
    """(new_text, note) - the guard at the top of the first job's steps, the assertion at the end of the last one."""
    lines = text.splitlines(keepends=True)
    jobs = job_bounds(lines)
    if not jobs:
        return None, 'no job block found'
    # The first `    steps:` inside the first job
    first_start, first_end, first_name = jobs[0]
    steps_at = None
    for i in range(first_start, first_end):
        if lines[i].rstrip('\n') == '    steps:':
            steps_at = i
            break
    if steps_at is None:
        return None, 'the first job (%s) has no steps block' % first_name
    guard = ('      - name: The token this job needs, read before it is used\n'
             '        # A lane that cannot read its token must refuse, not report clean. tools/ci/require-secret.sh\n'
             '        # exits 3 naming the secret and this reason when the value is empty or its probe fails, and\n'
             '        # leaves a marker the last step of this run asserts.\n'
             '        env:\n'
             '          %s: ${{ secrets.%s }}\n'
             '        run: bash tools/ci/%s %s --why "%s"\n' % (secret, secret, GUARD, secret, why))
    lines.insert(steps_at + 1, guard)
    # Recompute: the assertion goes at the end of the LAST job's steps
    jobs = job_bounds(lines)
    last_start, last_end, last_name = jobs[-1]
    insert_at = None
    for i in range(last_end - 1, last_start, -1):
        if lines[i].strip() and not lines[i].startswith('      '):
            # the last content line inside the job that is not a step body: stop before it
            continue
        if lines[i].startswith('      - name:') or lines[i].startswith('        ') or lines[i].startswith('          '):
            insert_at = i + 1
            break
    if insert_at is None:
        return None, 'the last job (%s) has no step to put the assertion after' % last_name
    assertion = ('      - name: Every secret this run needed was read through the guard\n'
                 '        if: always()\n'
                 '        # The half that survives the next workflow: a run that never called the guard cannot report\n'
                 '        # success, because this step asks for the marker the guard leaves and exits 3 without it.\n'
                 '        run: bash tools/ci/%s --assert-guarded %s\n' % (GUARD, secret))
    lines.insert(insert_at, assertion)
    return ''.join(lines), 'guard in %s, assertion in %s' % (first_name, last_name)


def main(argv):
    if '--all' in argv:
        root = os.path.join('.github', 'workflows')
        names = sorted(n for n in os.listdir(root) if n.endswith('.yml'))
        todo = []
        for n in names:
            t = open(os.path.join(root, n), encoding='utf-8').read()
            if GUARD in t or 'RELEASE_TOKEN' not in t:
                continue
            todo.append(os.path.join(root, n))
        paths = todo
    else:
        paths = [a for a in argv if not a.startswith('--')]
    secret = 'RELEASE_TOKEN'
    for i, a in enumerate(argv):
        if a == '--secret' and i + 1 < len(argv):
            secret = argv[i + 1]
    why = 'the release this job publishes'
    for i, a in enumerate(argv):
        if a == '--why' and i + 1 < len(argv):
            why = argv[i + 1]
    dry = '--dry-run' in argv
    done, skipped = [], []
    for p in paths:
        try:
            text = open(p, encoding='utf-8').read()
        except OSError as e:
            skipped.append((p, str(e)))
            continue
        new, note = insert(text, secret, why)
        if new is None:
            skipped.append((p, note))
            continue
        try:
            yaml.safe_load(new)
        except yaml.YAMLError as e:
            skipped.append((p, 'the edit would not parse: %s' % str(e).splitlines()[0]))
            continue
        if not dry:
            open(p, 'w', encoding='utf-8').write(new)
        done.append((p, note))
    for p, note in done:
        print('%-58s %s' % (os.path.basename(p), note))
    for p, note in skipped:
        print('SKIPPED %-50s %s' % (os.path.basename(p), note))
    print('\n%d guarded%s, %d skipped' % (len(done), ' (dry run, nothing written)' if dry else '', len(skipped)))
    return 0 if not skipped else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
