#!/usr/bin/env python3
"""Every workflow declares the token permissions it needs, and none of them is write-all.

The repository default was `write` on 2026-12-12, which means every workflow in the tree ran with a
token that could push, whether or not it needed to - including the ones a pull request or a
third-party action can trigger. A default-write token turns any compromised action, any mistyped
dependency and any malicious PR-triggered workflow into a push to main, and the token had already
surfaced in exposed text once that day.

With the default set to read, a workflow that needs more has to say so. This gate is what keeps that
true: a workflow with no top-level `permissions:` block fails, because it cannot be distinguished from
one that meant to write, and `write-all` fails wherever it appears, because a scope list that grants
everything is the default in disguise.

What it does NOT try to judge is whether a block's scopes match what the workflow does. That question
has real false positives - a push authenticated with a PAT does not need contents: write, `gh pr create`
appears in comments, and job-level blocks override the top-level one - and a gate that cries wolf is
switched off by the third person who waits for it. Those are read by a person and reported, not gated.

  python3 tools/ci/lint-workflow-permissions.py [--root DIR]
  python3 tools/ci/lint-workflow-permissions.py --self-test
exit: 0 every workflow declares its permissions and none is write-all; 1 a workflow does not
"""
import os
import re
import sys
import tempfile

TOP = re.compile(r'^permissions:', re.M)
WRITE_ALL = re.compile(r'^\s*(permissions:\s*write-all|write-all\s*)$', re.M)


def workflows(root):
    d = os.path.join(root, '.github', 'workflows')
    if not os.path.isdir(d):
        return []
    return [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith(('.yml', '.yaml'))]


SCOPES = re.compile(r'^  ([a-z-]+):', re.M)


def duplicate_scopes(text):
    """A scope named twice in one permissions block makes the workflow invalid, and GitHub rejects it at
    startup with no jobs and no log. That is how lucid-desktop died on 2026-12-12 for two minutes after
    a scope was added without reading the block it was added to."""
    m = re.search(r'^permissions:\n((?:[ \t].*\n|\s*\n)+)', text, re.M)
    if not m:
        return []
    seen = SCOPES.findall(m.group(1))
    return sorted({x for x in seen if seen.count(x) > 1})


def check(root):
    files = workflows(root)
    if not files:
        print(f'COULD-NOT-RUN: no .github/workflows under {root}, so nothing was measured')
        return 3
    bad = 0
    for path in files:
        text = open(path, encoding='utf-8', errors='replace').read()
        rel = os.path.relpath(path, root)
        if not TOP.search(text):
            print(f'FAIL: {rel} declares no permissions, so it runs with whatever the repository default '
                  f'grants. Say what it needs: `permissions: contents: read` for a workflow that only reads.')
            bad += 1
            continue
        dup = duplicate_scopes(text)
        if dup:
            print(f'FAIL: {rel} names {", ".join(dup)} twice in its permissions block, which makes the '
                  f'workflow invalid: GitHub rejects it at startup with no jobs and no log.')
            bad += 1
            continue
        m = WRITE_ALL.search(text)
        if m:
            print(f'FAIL: {rel} grants write-all, which is the default in disguise: name the scopes it needs.')
            bad += 1
    print(f'workflow permissions: {len(files)} workflow(s) read, {bad} without a usable declaration')
    return 1 if bad else 0


NO_BLOCK = """name: fixture
on:
  workflow_dispatch:
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
"""

NARROW = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
"""

ALL = """name: fixture
on:
  workflow_dispatch:
permissions: write-all
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
"""


DUP = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: write
  actions: write
  actions: write
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
"""


def self_test():
    import contextlib
    import io
    n = bad = 0

    def run_case(name, contents, want_rc, want_text):
        nonlocal n, bad
        n += 1
        with tempfile.TemporaryDirectory() as root:
            d = os.path.join(root, '.github', 'workflows')
            os.makedirs(d)
            open(os.path.join(d, 'fixture.yml'), 'w').write(contents)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = check(root)
            out = buf.getvalue()
        if rc != want_rc or (want_text and want_text not in out):
            bad += 1
            print(f'SELF-TEST FAIL {name}: exit {rc}, wanted {want_rc}; wanted text {want_text!r}')
            print('\n'.join('    ' + l for l in out.splitlines()))
        else:
            print(f'PASS self-test: {name} -> exit {rc}, and it said why')

    run_case('a workflow with no permissions block goes red', NO_BLOCK, 1,
             'FAIL: .github/workflows/fixture.yml declares no permissions')
    run_case('a workflow with a narrow block passes', NARROW, 0, '0 without a usable declaration')
    run_case('write-all goes red wherever it appears', ALL, 1, 'grants write-all')
    run_case('a scope named twice goes red', DUP, 1, 'names actions twice')
    if bad:
        print(f'SELF-TEST FAILED: {bad} of {n} cases did not behave')
        return 1
    print(f'SELF-TEST PASS: {n} cases - a workflow with no permissions block is red and says what to add, '
          f'a workflow with a narrow block passes, write-all is red wherever it appears, and a scope named '
          f'twice is red because GitHub rejects that file at startup')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    root = os.getcwd()
    if '--root' in argv:
        root = os.path.abspath(argv[argv.index('--root') + 1])
    return check(root)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
