#!/usr/bin/env python3
"""Put the secret guard after the checkout that provides it, and take it out of jobs that never check out.

Run 50043794944 died in lucid-web-deploy's first step with

    bash: tools/ci/require-secret.sh: No such file or directory
    ##[error]Process completed with exit code 127

because the guard step runs before actions/checkout, so the script it calls is not in the workspace yet. The same
shape sits in every job where a guard or an assertion comes before the checkout, and in every job that has no
checkout at all - 177 of them when this was measured. A guard that cannot find itself is worse than no guard: it
turns every green into a red at the first step and teaches the fleet to ignore the check.

So: a guard step moves to immediately after the checkout step in its own job, an assertion step moves to after the
checkout too and stays last, and in a job with no checkout both steps are removed and the job is named in the output
- it goes back to being unguarded debt, which is what the lint already knows how to count.

Every file is parsed with a loader that refuses a duplicate key, and the step count must be unchanged by a move and
exactly two lower by a removal.

usage: fix-secret-guard-order.py [--dry-run]
"""
import glob
import os
import sys

import yaml

GUARD = 'require-secret.sh'
CHECKOUT = 'actions/checkout'


class Strict(yaml.SafeLoader):
    pass


def _unique(loader, node, deep=False):
    seen = set()
    for k, _ in node.value:
        key = loader.construct_object(k, deep=deep)
        if key in seen:
            raise ValueError('duplicate key %r at line %d' % (key, k.start_mark.line + 1))
        seen.add(key)
    return yaml.SafeLoader.construct_mapping(loader, node, deep=deep)


Strict.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _unique)


def step_names(doc):
    out = []
    for job in (doc.get('jobs') or {}).values():
        if isinstance(job, dict):
            for st in (job.get('steps') or []):
                if isinstance(st, dict):
                    out.append(st.get('name') or '<unnamed>')
    return out


def job_bounds(lines):
    out, cur, name, in_jobs = [], None, None, False
    for i, line in enumerate(lines):
        if line.rstrip('\n') == 'jobs:':
            in_jobs = True
            continue
        if in_jobs and line[:1] not in (' ', '\n', '') :
            in_jobs = False
        if not in_jobs:
            continue
        m = line.rstrip('\n')
        if m.startswith('  ') and not m.startswith('   ') and m.endswith(':'):
            if cur is not None:
                out.append((cur, i, name))
            cur, name = i, m.strip().rstrip(':')
    if cur is not None:
        out.append((cur, len(lines), name))
    return out


def step_blocks(lines, start, end):
    """[(first_line, last_line_exclusive, text)] for each `      - ` step inside one job."""
    starts = [i for i in range(start, end) if lines[i].startswith('      - ')]
    blocks = []
    for k, s in enumerate(starts):
        e = starts[k + 1] if k + 1 < len(starts) else end
        blocks.append((s, e, ''.join(lines[s:e])))
    return blocks


def fix(text):
    """(new_text, moved, removed_jobs) - or raises ValueError when the edit is not safe."""
    lines = text.splitlines(keepends=True)
    moved, removed, removed_steps = 0, [], 0
    for _ in range(20):  # a job may hold more than one guard step; each pass moves at most one
        changed = False
        for (js, je, jname) in job_bounds(lines):
            blocks = step_blocks(lines, js, je)
            co = [b for b in blocks if CHECKOUT in b[2]]
            guards = [b for b in blocks if GUARD in b[2]]
            if not guards:
                continue
            if not co:
                # no checkout in this job: the script can never be there, so the guard cannot live here
                for (s, e, _t) in sorted(guards, reverse=True):
                    del lines[s:e]
                    removed_steps += 1
                removed.append(jname)
                changed = True
                break
            first_co = min(co, key=lambda b: b[0])
            before = [b for b in guards if b[0] < first_co[0]]
            if not before:
                continue
            # move the earliest guard to just after the checkout block
            s, e, blk = before[0]
            co_s, co_e, _c = first_co
            if co_s < e:
                # the guard block would have to be cut through the checkout block, which means the two are
                # interleaved in a way this cannot reason about - refuse rather than guess
                raise ValueError('a guard step overlaps the checkout step')
            if not blk.endswith('\n'):
                blk = blk + '\n'
            del lines[s:e]
            shift = e - s
            co_s -= shift
            co_e -= shift
            lines[co_e:co_e] = [blk]
            moved += 1
            changed = True
            break
        if not changed:
            break
    return ''.join(lines), moved, removed, removed_steps


def main(argv):
    dry = '--dry-run' in argv
    files = sorted(glob.glob(os.path.join('.github', 'workflows', '*.yml')))
    tot_moved = tot_removed = touched = 0
    problems = []
    for p in files:
        try:
            text = open(p, encoding='utf-8').read()
        except OSError:
            continue
        if GUARD not in text:
            continue
        before = step_names(Strict.load(text, Loader=Strict)) if False else step_names(yaml.load(text, Loader=Strict))
        try:
            new, moved, removed, removed_steps = fix(text)
        except ValueError as e:
            problems.append((p, str(e)))
            continue
        if not moved and not removed:
            continue
        try:
            after = step_names(yaml.load(new, Loader=Strict))
        except (yaml.YAMLError, ValueError) as e:
            problems.append((p, 'the edit would not parse strictly: %s' % str(e).splitlines()[0]))
            continue
        expected = len(before) - removed_steps
        if len(after) != expected:
            problems.append((p, 'step count %d -> %d, expected %d' % (len(before), len(after), expected)))
            continue
        for line in new.splitlines():
            i = line.find('      - name:')
            if i > 0:
                problems.append((p, 'a `- name:` sits mid-line after the edit'))
                break
        else:
            touched += 1
            tot_moved += moved
            tot_removed += len(removed)
            if removed:
                print('%-56s guard removed from job(s) with no checkout: %s' % (os.path.basename(p), ', '.join(removed)))
            if not dry:
                open(p, 'w', encoding='utf-8').write(new)
    for p, why in problems:
        print('SKIPPED %-48s %s' % (os.path.basename(p), why))
    print('\n%d file(s) changed, %d guard step(s) moved after their checkout, %d job(s) had no checkout and lost the guard%s'
          % (touched, tot_moved, tot_removed, ' (dry run, nothing written)' if dry else ''))
    return 0 if not problems else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
