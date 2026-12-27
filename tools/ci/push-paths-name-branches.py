#!/usr/bin/env python3
"""A push trigger that names paths and not branches fires on every TAG whose commit touches one of those paths.

Measured 2026-12-27: the Pinned looks run at 10:43Z was event=push, head branch ci-build-99999999997, path
.github/workflows/look-pins.yml - a CI handoff tag running the look gate on a commit that had nothing to do with a
look. The same shape started eleven other workflows from that one tag, which is the burst we had been treating as
separate noise: a handoff tag carries whatever the run committed, and every path-filtered push trigger fires on it.

The rule: a push trigger that filters on paths also names the branches it watches. A workflow that means to run on
any branch says so with branches: ['**']; a workflow that means main says main. What it may not do is leave the
branch unnamed, because that is the same thing as "and every tag".

Usage:
  python3 tools/ci/push-paths-name-branches.py [--workflow-dir DIR] [--self-test]
"""
import os
import sys

try:
    import yaml
except ImportError:
    print('COULD-NOT-RUN: PyYAML is not installed, so no workflow could be read')
    sys.exit(3)

HERE = os.path.dirname(os.path.abspath(__file__))
TREE = os.path.dirname(os.path.dirname(HERE))


def triggers(doc):
    """The `on:` block, whichever way the parser read the key."""
    for key in ('on', True):
        if key in doc:
            return doc[key]
    return None


def offenders(workflow_dir):
    """Every workflow whose push trigger names paths and no branches, with the paths it watches."""
    out = []
    for name in sorted(os.listdir(workflow_dir)):
        if not name.endswith(('.yml', '.yaml')):
            continue
        path = os.path.join(workflow_dir, name)
        try:
            doc = yaml.safe_load(open(path, encoding='utf-8')) or {}
        except Exception as exc:
            out.append((name, None, 'the workflow could not be parsed (%s)' % exc))
            continue
        on = triggers(doc)
        if not isinstance(on, dict):
            continue
        push = on.get('push')
        if not isinstance(push, dict):
            continue
        if not (push.get('paths') or push.get('paths-ignore')):
            continue
        if push.get('branches') or push.get('branches-ignore'):
            continue
        paths = push.get('paths') or push.get('paths-ignore') or []
        out.append((name, paths, None))
    return out


def main(workflow_dir):
    found = offenders(workflow_dir)
    bad = [f for f in found if f[2]]
    named = [f for f in found if not f[2]]
    for name, _paths, why in bad:
        print('FAIL: %s: %s' % (name, why))
    for name, paths, _why in named:
        print('FAIL: %s: push names %d path(s) and no branches, so every tag whose commit touches them runs it - '
              'add branches: [main], or branches: ["**"] if every branch is meant. Paths: %s'
              % (name, len(paths), ', '.join(paths[:4]) + (' ...' if len(paths) > 4 else '')))
    if bad or named:
        print('FAIL: %d workflow(s) would run on a tag' % (len(bad) + len(named)))
        return 1
    print('push triggers: every path-filtered push names its branches')
    return 0


def self_test():
    import tempfile
    problems = []
    tmp = tempfile.mkdtemp(prefix='push-paths-')
    wf = os.path.join(tmp, '.github', 'workflows')
    os.makedirs(wf)

    def write(name, body):
        open(os.path.join(wf, name), 'w').write(body)

    write('paths-only.yml', 'name: x\non:\n  push:\n    paths:\n      - "tools/**"\njobs: {}\n')
    write('branches.yml', 'name: x\non:\n  push:\n    branches: [main]\n    paths:\n      - "tools/**"\njobs: {}\n')
    write('no-paths.yml', 'name: x\non:\n  push:\n    branches: [main]\njobs: {}\n')
    write('any-tag.yml', 'name: x\non:\n  push:\n    branches: ["**"]\n    paths-ignore:\n      - "docs/**"\njobs: {}\n')

    got = {n: why for n, _p, why in offenders(wf)}
    names = set(got)
    if 'paths-only.yml' not in names:
        problems.append('a push trigger with paths and no branches was not refused')
    for ok_name in ('branches.yml', 'no-paths.yml', 'any-tag.yml'):
        if ok_name in names:
            problems.append('%s was refused and it names its branches' % ok_name)

    if main(wf) == 0:
        problems.append('the check passed a directory that holds a paths-only trigger')

    if problems:
        print('SELF-TEST FAIL:')
        for p in problems:
            print('  %s' % p)
        return 1
    print('SELF-TEST PASS: a paths-only push trigger is refused, and a push that names its branches - main, or "**" - '
          'passes whether or not it also filters paths')
    return 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    wdir = os.path.join(TREE, '.github', 'workflows')
    if '--workflow-dir' in sys.argv:
        wdir = sys.argv[sys.argv.index('--workflow-dir') + 1]
    sys.exit(main(wdir))
