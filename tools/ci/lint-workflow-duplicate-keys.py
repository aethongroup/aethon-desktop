#!/usr/bin/env python3
"""A workflow file GitHub refuses to load, and every tool we run says is fine.

WHY. On 2026-12-25 orion-os's build-iso.yml carried `timeout-minutes` twice on the same step. PyYAML keeps
the last one and says nothing; GitHub refuses the whole file. A push to a workflow it cannot load produces a
run named after the FILE PATH rather than the workflow's name, with zero jobs and no log - which reads like a
capacity problem or a broken trigger, and cost this fleet two red runs and an hour of looking before anyone
found the duplicate.

Same shape as the other two that day: a file that parses is not a file that runs. The only reader that
matters here is GitHub's, and it rejects exactly one thing a tolerant parser accepts - a key that appears
twice in the same mapping. This refuses it first, by file and line.

  tools/ci/lint-workflow-duplicate-keys.py                 every .github/workflows/*.yml under the repo
  tools/ci/lint-workflow-duplicate-keys.py --self-test      its own cases, including one that must fail
  tools/ci/lint-workflow-duplicate-keys.py path/to/dir ...  specific directories

Exit codes: 0 every workflow has unique keys, 1 at least one duplicate (naming file and line),
3 a file could not be read or parsed at all - a could-not-measure, never a pass.
"""
import glob
import os
import sys
import tempfile

try:
    import yaml
except ImportError:  # pragma: no cover - the runner has pyyaml; say so if it does not
    print('COULD-NOT-RUN: pyyaml is not installed here, so no workflow was parsed')
    sys.exit(3)


class Strict(yaml.SafeLoader):
    """SafeLoader that refuses a duplicate key instead of keeping the last one."""


def _no_duplicates(loader, node, deep=False):
    mapping = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)
        if key in mapping:
            raise yaml.constructor.ConstructorError(
                None, None,
                'duplicate key %r, first seen at line %d' % (key, mapping[key][1]),
                key_node.start_mark)
        mapping[key] = (loader.construct_object(value_node, deep=deep), key_node.start_mark.line + 1)
    return {k: v[0] for k, v in mapping.items()}


Strict.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _no_duplicates)


def check(path):
    """Returns (verdict, message): verdict is 'ok', 'duplicate' or 'unreadable'."""
    try:
        raw = open(path, 'r', encoding='utf-8', errors='replace').read()
    except OSError as e:
        return 'unreadable', '%s could not be read (%s)' % (path, e.strerror or e)
    try:
        yaml.load(raw, Loader=Strict)
        return 'ok', ''
    except yaml.constructor.ConstructorError as e:
        mark = e.problem_mark
        where = (' line %d' % (mark.line + 1)) if mark else ''
        return 'duplicate', '%s%s: %s' % (path, where, e.problem or 'a key appears twice in one mapping')
    except yaml.YAMLError as e:
        mark = getattr(e, 'problem_mark', None)
        where = (' line %d' % (mark.line + 1)) if mark else ''
        return 'unreadable', '%s%s: %s' % (path, where, getattr(e, 'problem', None) or str(e).split('\n')[0])


def self_test():
    fails = 0

    def ok(cond, what):
        nonlocal fails
        if cond:
            print('PASS: ' + what)
        else:
            fails += 1
            print('FAIL: ' + what)

    d = tempfile.mkdtemp(prefix='dupkey-')
    clean = os.path.join(d, 'clean.yml')
    dup = os.path.join(d, 'dup.yml')
    broken = os.path.join(d, 'broken.yml')
    open(clean, 'w').write('name: x\non:\n  workflow_dispatch:\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - name: one\n        run: echo hi\n')
    open(dup, 'w').write('name: x\non:\n  workflow_dispatch:\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - name: one\n        timeout-minutes: 15\n        timeout-minutes: 75\n        run: echo hi\n')
    open(broken, 'w').write('name: x\njobs:\n  a:\n   - this: [is not\n')

    v, m = check(clean)
    ok(v == 'ok', 'a workflow with unique keys passes')
    v, m = check(dup)
    ok(v == 'duplicate', 'a step that carries the same key twice is refused')
    ok('dup.yml' in m, 'the refusal names the file')
    ok('line ' in m, 'the refusal names the line')
    ok('timeout-minutes' in m, 'the refusal names the key')
    v, m = check(broken)
    ok(v == 'unreadable', 'a file that does not parse at all is a could-not-measure, not a duplicate')
    v, m = check(os.path.join(d, 'absent.yml'))
    ok(v == 'unreadable', 'an absent file is a could-not-measure')

    # The loader must not reject a legitimate repeated VALUE, only a repeated KEY in one mapping.
    repeats = os.path.join(d, 'repeats.yml')
    open(repeats, 'w').write('name: x\non:\n  workflow_dispatch:\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - name: one\n        run: echo a\n      - name: two\n        run: echo a\n')
    v, m = check(repeats)
    ok(v == 'ok', 'the same value in two different places is not a duplicate key')

    for p in (clean, dup, broken, repeats):
        try:
            os.unlink(p)
        except OSError:
            pass
    os.rmdir(d)

    if fails:
        print('lint-workflow-duplicate-keys: FAILED - %d case(s) did not hold' % fails)
        return 1
    print('lint-workflow-duplicate-keys: ok (a duplicate is refused by file and line, and nothing else is)')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    roots = [a for a in argv if not a.startswith('-')] or ['.']
    files = []
    for root in roots:
        if os.path.isdir(root):
            wf = os.path.join(root, '.github', 'workflows')
            files += sorted(glob.glob(os.path.join(wf, '*.yml')) + glob.glob(os.path.join(wf, '*.yaml')))
        else:
            files.append(root)
    files = sorted(set(files))
    if not files:
        print('COULD-NOT-RUN: no workflow files were found under %s, so nothing was parsed' % ', '.join(roots))
        return 3

    dupes, unreadable, clean = [], [], 0
    for f in files:
        verdict, msg = check(f)
        if verdict == 'ok':
            clean += 1
        elif verdict == 'duplicate':
            dupes.append(msg)
        else:
            unreadable.append(msg)

    for m in dupes:
        print('DUPLICATE: ' + m)
    for m in unreadable:
        print('COULD-NOT-RUN: ' + m)
    print('workflows: %d parsed, %d duplicate, %d could not be read' % (clean + len(dupes), len(dupes), len(unreadable)))
    if dupes:
        print('FAIL: a workflow file that carries a key twice is one GitHub will not load - it makes a run per '
              'push with no jobs, named after the path, and nothing inside it says why')
        return 1
    if unreadable:
        return 3
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
