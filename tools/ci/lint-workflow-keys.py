#!/usr/bin/env python3
"""Fail when a workflow file carries a duplicate key, which GitHub refuses outright.

11 December: a blanket edit added `fetch-depth: 2` to every checkout in workflow-hygiene.yml, and two
jobs already carried `fetch-depth: 0` for their own reasons. YAML takes the last one and says nothing,
so every local check passed; GitHub rejected the whole file, and what appeared was a run named after the
file's path with no jobs, no step and no log - a red that cannot say why, which is the defect this
workflow exists to catch, one level up.

The rule: no mapping key may appear twice in a workflow file or a composite action. Only that - this is
not a YAML style check.

Blind spots, written down: it reads the parsed document, so a duplicate inside a block scalar (a script
body, a shell heredoc) is text, not a key, and is not its business. It does not validate GitHub's schema;
an unknown key is somebody else's rule.

Usage:
  python3 tools/ci/lint-workflow-keys.py             # check every workflow and composite action
  python3 tools/ci/lint-workflow-keys.py --self-test # prove the check still catches a planted case
"""
import glob
import os
import sys
import tempfile

try:
    import yaml
except ImportError:  # pragma: no cover - the runner has pyyaml; say so if it does not
    print("COULD-NOT-RUN: PyYAML is not installed, so no workflow file was read")
    sys.exit(3)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))


class Strict(yaml.SafeLoader):
    """A loader that refuses a repeated key, the way GitHub's own parser does."""


def _no_duplicates(loader, node, deep=False):
    seen = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)
        if key in seen:
            raise yaml.constructor.ConstructorError(
                None, None, 'duplicate key %r' % (key,), key_node.start_mark)
        seen[key] = loader.construct_object(value_node, deep=deep)
    return seen


Strict.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _no_duplicates)


def findings(path):
    try:
        Strict(open(path, encoding='utf-8').read()).get_single_data()
    except yaml.constructor.ConstructorError as e:
        line = (e.problem_mark.line + 1) if e.problem_mark else 0
        return [(path, line, e.problem or 'a duplicate key')]
    except yaml.YAMLError as e:
        line = (getattr(e, 'problem_mark', None).line + 1) if getattr(e, 'problem_mark', None) else 0
        return [(path, line, 'does not parse: %s' % (getattr(e, 'problem', None) or e))]
    return []


def targets(root=ROOT):
    out = sorted(glob.glob(os.path.join(root, '.github/workflows/*.yml')))
    out += sorted(glob.glob(os.path.join(root, '.github/actions/**/*.yml'), recursive=True))
    return [p for p in out if os.path.isfile(p)]


def self_test():
    tmp = tempfile.mkdtemp()
    dup = os.path.join(tmp, 'dup.yml')
    clean = os.path.join(tmp, 'clean.yml')
    open(dup, 'w').write('name: x\non: push\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n'
                         '        with:\n          fetch-depth: 2\n          fetch-depth: 0\n')
    open(clean, 'w').write('name: x\non: push\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n'
                           '        with:\n          fetch-depth: 0\n')
    ok = True
    hit = findings(dup)
    if not hit:
        print('SELF-TEST FAIL: a workflow with two fetch-depth keys was accepted')
        ok = False
    if findings(clean):
        print('SELF-TEST FAIL: a workflow with one fetch-depth key was flagged')
        ok = False
    if ok:
        print('SELF-TEST PASS: a repeated key is caught, the same file with one key is left alone')
    ok = st_case_no_yaml() and ok
    return 0 if ok else 1


def st_case_no_yaml():
    """The guard at the top of this file, run rather than read: with a yaml module that raises on import,
    this check must stop as could-not-run and exit 3. Until 2026-12-14 nothing proved it fired, and a guard
    that prints its line and falls through would report a tree with no workflow files as clean."""
    import subprocess, sys
    stub = tempfile.mkdtemp()
    with open(os.path.join(stub, 'yaml.py'), 'w') as fh:
        fh.write('raise ImportError("yaml is not installed")\n')
    env = dict(os.environ, PYTHONPATH=stub)
    got = subprocess.run([sys.executable, os.path.abspath(__file__)], capture_output=True, text=True, env=env)
    ok = got.returncode == 3 and 'COULD-NOT-RUN: PyYAML is not installed' in (got.stdout + got.stderr)
    print(('ok   ' if ok else 'FAIL ') + 'with no importable yaml this check stops as could-not-run (exit %d)' % got.returncode)
    return ok


def main(argv):
    if '--self-test' in argv:
        return self_test()
    files = targets()
    if not files:
        print('REFUSED: no workflow files were found under %s, so this is not the repository tree'
              % os.path.relpath(ROOT))
        return 3
    bad = []
    for path in files:
        bad.extend(findings(path))
    if bad:
        for path, line, why in bad:
            print('  %s:%d  %s' % (os.path.relpath(path, ROOT), line, why))
        print('\nFAIL: %d workflow file(s) would be rejected by GitHub as written, which shows up as a '
              'run named after the path with no jobs and no log.' % len({b[0] for b in bad}))
        print('      Delete the repeated key, or the last one silently wins locally and nothing does on '
              'GitHub.')
        return 1
    print('workflow-keys: %d file(s) read, no repeated key' % len(files))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
