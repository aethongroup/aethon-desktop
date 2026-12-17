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


class Strict(yaml.SafeLoader):
    """A loader that refuses a duplicate key instead of keeping the last one.

    A tolerant parse said the nur-android edit was valid while the file had two `run:` keys in one step, because
    the inserted step's first line had been joined to the line above and never started a list item. YAML keeps the
    last of two identical keys and says nothing; GitHub refuses the whole file and the run is a zero-job run named
    by its path. So every edit here is checked with a parser that refuses what GitHub refuses.
    """


def _unique(loader, node, deep=False):
    seen = set()
    for k, _ in node.value:
        key = loader.construct_object(k, deep=deep)
        if key in seen:
            raise ValueError('duplicate key %r at line %d' % (key, k.start_mark.line + 1))
        seen.add(key)
    return yaml.SafeLoader.construct_mapping(loader, node, deep=deep)


Strict.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _unique)


def strict_load(text):
    return yaml.load(text, Loader=Strict)


def step_names(doc):
    """Every step name in the document, in job order."""
    out = []
    for job in (doc.get('jobs') or {}).values():
        if not isinstance(job, dict):
            continue
        for st in (job.get('steps') or []):
            if isinstance(st, dict):
                out.append(st.get('name') or '<unnamed>')
    return out


def joined_step(text):
    """True when a `- name:` appears mid-line, which is how the nur-android edit swallowed a step."""
    for line in text.splitlines():
        i = line.find('      - name:')
        if i > 0:
            return True
    return False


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
    if not lines[steps_at].endswith('\n'):
        lines[steps_at] = lines[steps_at] + '\n'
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
    if insert_at > 0 and not lines[insert_at - 1].endswith('\n'):
        lines[insert_at - 1] = lines[insert_at - 1] + '\n'
    lines.insert(insert_at, assertion)
    return ''.join(lines), 'guard in %s, assertion in %s' % (first_name, last_name)


def verify(paths, rev):
    import subprocess
    bad = 0
    for p in paths:
        try:
            old = subprocess.run(['git', 'show', '%s:%s' % (rev, p)], capture_output=True, text=True, check=True).stdout
        except subprocess.CalledProcessError:
            old = None
        try:
            new = open(p, encoding='utf-8').read()
            after = step_names(strict_load(new))
        except (OSError, yaml.YAMLError, ValueError) as e:
            print('BROKEN %-56s %s' % (os.path.basename(p), str(e).splitlines()[0]))
            bad += 1
            continue
        if joined_step(new):
            print('BROKEN %-56s a `- name:` sits mid-line' % os.path.basename(p))
            bad += 1
            continue
        if old is not None:
            try:
                before = step_names(strict_load(old))
            except (yaml.YAMLError, ValueError):
                before = None
            if before is not None and len(after) != len(before) + 2:
                # A lane guarded across two commits gains one step in this range and has both halves already;
                # the names are what decide, and the count is only a second opinion.
                has_both = (any(n.startswith(('The token this job needs', 'The token this job deploys with')) for n in after)
                            and any(n.startswith('Every secret this run needed') for n in after))
                if not has_both:
                    print('BROKEN %-56s steps %d -> %d, expected +2' % (os.path.basename(p), len(before), len(after)))
                    bad += 1
    print('%d file(s) checked, %d broken' % (len(paths), bad))
    return 0 if bad == 0 else 1


def main(argv):
    if '--verify' in argv:
        import subprocess
        rev = 'HEAD~1'
        for i, a in enumerate(argv):
            if a == '--rev' and i + 1 < len(argv):
                rev = argv[i + 1]
        out = subprocess.run(['git', 'diff', '--name-only', rev, '--', '.github/workflows'],
                             capture_output=True, text=True).stdout.split()
        return verify(out, rev)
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
            before = step_names(strict_load(text))
            after = step_names(strict_load(new))
        except (yaml.YAMLError, ValueError) as e:
            skipped.append((p, 'the edit would not parse under a parser that refuses duplicate keys: %s'
                            % str(e).splitlines()[0]))
            continue
        if joined_step(new):
            skipped.append((p, 'the edit left a `- name:` mid-line, which swallows the step above it'))
            continue
        if len(after) != len(before) + 2:
            skipped.append((p, 'the edit changed the step count by %d, and it adds exactly two'
                            % (len(after) - len(before))))
            continue
        if not any(n.startswith(('The token this job needs', 'The token this job deploys with')) for n in after) or \
           not any(n.startswith('Every secret this run needed') for n in after):
            skipped.append((p, 'one of the two steps the edit adds is not in the parsed result'))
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
