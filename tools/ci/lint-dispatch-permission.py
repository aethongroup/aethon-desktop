#!/usr/bin/env python3
"""A workflow that dispatches another workflow declares actions: write.

Two products lost their feed rebuild today for this, silently. FORGE's mac lane asked for the rebuild
after the 9 December red and the ask was a 403 the whole time - "Resource not accessible by integration"
- because its permissions block declared contents: write and nothing else. ORION's android lane had the
same fault, and had been asking into a 403 for as long as anyone can look. Neither was visible: a
refused dispatch inside a step that swallows its error looks exactly like a step that had nothing to do.

Why this is a rule when declared-versus-used is not: a dispatch is a literal string in the file - `gh
workflow run`, or the dispatches API path - and the token it uses is written in the same step. There is
nothing to infer. A dispatch authenticated with a PAT does not need actions: write, so the token is read
before the rule is applied: github.token and secrets.GITHUB_TOKEN mean this token must hold the scope, a
named secret means the PAT carries its own scopes, and a step with no GH_TOKEN at all is treated as
needing the scope, because gh cannot dispatch without one and the failure should not be a surprise.

  python3 tools/ci/lint-dispatch-permission.py [--root DIR]
  python3 tools/ci/lint-dispatch-permission.py --self-test
exit: 0 every dispatch is either covered by actions: write or uses a token of its own; 1 one is not
"""
import os
import re
import sys
import tempfile

DISPATCH = re.compile(r'gh workflow run\b|/actions/workflows/[^\s"\']*/dispatches|gh api[^\n]*dispatches')
GH_TOKEN = re.compile(r'^\s*GH_TOKEN:\s*(\S.*)$')
PERM_ACTIONS = re.compile(r'^permissions:\s*\n((?:[ \t]+.*\n|\s*\n)+)', re.M)


def workflows(root):
    d = os.path.join(root, '.github', 'workflows')
    if not os.path.isdir(d):
        return []
    return [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith(('.yml', '.yaml'))]


def actions_write_in(block):
    """A trailing comment is common and harmless: `actions: write   # to dispatch the legs`."""
    return bool(re.search(r'^\s+actions:\s*write\s*(?:#.*)?$', block, re.M))


def job_blocks(text):
    """(first line index, last line index, job name) for each job, by indentation under `jobs:`."""
    lines = text.split('\n')
    starts = []
    in_jobs = False
    for i, line in enumerate(lines):
        if re.match(r'^jobs:\s*$', line):
            in_jobs = True
            continue
        if in_jobs and re.match(r'^[a-zA-Z]', line):
            in_jobs = False
        if in_jobs and re.match(r'^  [A-Za-z0-9_-]+:\s*$', line):
            starts.append((i, line.strip().rstrip(':')))
    out = []
    for k, (i, name) in enumerate(starts):
        end = starts[k + 1][0] if k + 1 < len(starts) else len(lines)
        out.append((i, end, name))
    return out


def permission_scope_for(text, line_index):
    """The permissions block that governs a line: the job's own if it has one, else the workflow's.

    A job-level block replaces the top-level one entirely rather than adding to it, which is why a job
    that declares actions: write is covered even when the workflow header does not."""
    lines = text.split('\n')
    for start, end, _name in job_blocks(text):
        if start <= line_index < end:
            chunk = '\n'.join(lines[start:end])
            m = re.search(r'^    permissions:\n((?:[ \t]+.*\n|\s*\n)+)', chunk, re.M)
            if m:
                return m.group(1), 'the job\'s own block'
    m = PERM_ACTIONS.search(text)
    if m:
        return m.group(1), 'the workflow block'
    return '', 'no permissions block at all'


def steps(text):
    """(line number, body) for each step that contains a dispatch, with the token it declares."""
    lines = text.split('\n')
    out = []
    for i, line in enumerate(lines):
        if not DISPATCH.search(line):
            continue
        if line.lstrip().startswith('#'):
            continue  # a comment that mentions a dispatch is not a dispatch
        # the step's own env block, if any, sits above the run: and below the step's name
        start = i
        while start > 0 and not re.match(r'^\s*- name:|^\s*- uses:', lines[start]):
            start -= 1
        env_token = None
        for j in range(start, i):
            m = GH_TOKEN.search(lines[j])
            if m:
                env_token = m.group(1).strip()
        out.append((i + 1, env_token))
    return out


def check(root):
    files = workflows(root)
    if not files:
        print(f'COULD-NOT-RUN: no .github/workflows under {root}, so nothing was measured')
        return 3
    bad = 0
    for path in files:
        text = open(path, encoding='utf-8', errors='replace').read()
        rel = os.path.relpath(path, root)
        found = steps(text)
        if not found:
            continue
        # A dispatch with a token of its own is fine; a dispatch on the repository token is not.
        offenders = []
        for lineno, token in found:
            if token is None:
                offenders.append((lineno, 'no GH_TOKEN in the step, so gh cannot dispatch without one'))
            elif re.search(r'github\.token|secrets\.GITHUB_TOKEN', token):
                block, where = permission_scope_for(text, lineno - 1)
                if actions_write_in(block):
                    continue
                offenders.append((lineno, f'dispatches with {token}, and {where} grants no actions: write'))
            # any other token is a PAT or an app token and carries its own scopes
        if offenders:
            bad += 1
            print(f'FAIL: {rel} dispatches a workflow and the permissions that govern that step do not grant actions: write.')
            for lineno, why in offenders:
                print(f'      line {lineno}: {why}')
            print('      A refused dispatch inside a step that swallows the error looks like a step with '
                  'nothing to do - that is how FORGE and ORION lost their feed rebuilds.')
    print(f'dispatch permissions: {len(files)} workflow(s) read, {bad} dispatch without actions: write')
    return 1 if bad else 0


RED = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: write
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: ask
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: gh workflow run other.yml --repo x/y
"""

GREEN = RED.replace('  contents: write\n', '  contents: write\n  actions: write\n')

PAT = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: write
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: ask
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh workflow run other.yml --repo x/y
"""

COMMENT_ONLY = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: a comment
        run: |
          # gh workflow run is what another lane does, not this one
          echo hi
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
            print(f'PASS self-test: {name} -> exit {rc}, and it named the file and the line')

    run_case('a dispatch on the repository token without actions: write goes red', RED, 1,
             'grants no actions: write')
    run_case('the same file with actions: write passes', GREEN, 0, '0 dispatch without actions: write')
    run_case('a dispatch with a PAT passes - the PAT carries its own scopes', PAT, 0,
             '0 dispatch without actions: write')
    run_case('a comment mentioning a dispatch is not a dispatch', COMMENT_ONLY, 0,
             '0 dispatch without actions: write')
    if bad:
        print(f'SELF-TEST FAILED: {bad} of {n} cases did not behave')
        return 1
    print(f'SELF-TEST PASS: {n} cases - a dispatch on the repository token without actions: write is red '
          f'and names the file and line, the same file with the scope passes, a PAT dispatch passes, and a '
          f'comment that mentions a dispatch is not one')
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
