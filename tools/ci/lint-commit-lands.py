#!/usr/bin/env python3
"""Fail when a step that commits can go green having committed nothing.

12 December: a lane reported "both fixtures are in" from a step where a newline stood in for `&&`. The
first command landed, the second aborted on an anchor, the script carried on to the commit, and the run
went green. The same shape sits in every evidence step in this tree: `git add ev` on a directory that was
never written exits non-zero, `git commit` then exits 1 with "nothing to commit", and `git push` exits 0
having pushed nothing - three commands, one red exit swallowed, and a step named "Save evidence" that
saved none. A green that means nobody ran is the fault this family of checks exists for, one level down.

Measured before the fix: 110 steps commit; every one that pushes to main already ran under `set -e`, so
the lanes that had a failure bite them were covered. 53 evidence steps were not, and all 53 were fixed in
the same pass that added this check.

The rule, two ways to satisfy it:
  - the block runs under `set -e`, so a failed `git add` or `git commit` stops it; or
  - the block asserts its evidence exists before staging it, and both the commit and the push fail loudly
    when they do not land.

Usage:
  python3 tools/ci/lint-commit-lands.py             # check every workflow in the tree
  python3 tools/ci/lint-commit-lands.py --self-test # prove it catches a planted case and leaves a good one
"""
import glob
import os
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WORKFLOWS = os.path.join(ROOT, '.github', 'workflows')


def _blocks(lines):
    """(start, end) line indexes of each `run: |` body in a workflow file."""
    i = 0
    while i < len(lines):
        m = re.match(r'^(\s*)run:\s*\|\s*$', lines[i])
        if not m:
            i += 1
            continue
        key_indent = len(m.group(1))
        j = i + 1
        while j < len(lines):
            l = lines[j]
            if not l.strip():
                j += 1
                continue
            if len(l) - len(l.lstrip()) <= key_indent:
                break
            j += 1
        end = j
        while end > i + 1 and not lines[end - 1].strip():
            end -= 1
        yield i + 1, end
        i = j


def _guarded(lines, idx, end):
    """A commit or push line that fails loudly: `|| ... exit 1`, or a PowerShell $LASTEXITCODE test."""
    line = lines[idx]
    if '$LASTEXITCODE' in line:
        return True
    if '||' in line and 'exit 1' in line:
        return True
    return idx + 1 < end and '$LASTEXITCODE' in lines[idx + 1]


def findings(path, rel=None):
    rel = rel or path
    try:
        lines = open(path, encoding='utf-8').read().splitlines(True)
    except OSError:
        return []
    out = []
    for start, end in _blocks(lines):
        body = ''.join(lines[start:end])
        if 'git commit' not in body:
            continue
        if re.search(r'^\s*set -e', body, re.M):
            continue  # a failed add or commit stops the block
        missing = []
        if not re.search(r'ls -A|Test-Path', body):
            missing.append('it never asserts the evidence it stages exists')
        for i in range(start, end):
            if re.match(r'\s*git commit\b', lines[i]) and not _guarded(lines, i, end):
                missing.append('a failed git commit does not stop the step (line %d)' % (i + 1))
                break
        for i in range(start, end):
            if re.match(r'\s*git push\b', lines[i]) and not _guarded(lines, i, end):
                missing.append('a failed git push does not stop the step, so the commit stays on the '
                               'runner (line %d)' % (i + 1))
                break
        if missing:
            out.append((rel, start + 1, '; '.join(missing)))
    return out


def scan():
    files = sorted(glob.glob(os.path.join(WORKFLOWS, '*.yml')))
    out = []
    for p in files:
        out.extend(findings(p, os.path.relpath(p, ROOT)))
    return out, len(files)


def self_test():
    cases = {
        # name: (body, should_be_flagged)
        'silent.yml': ('      - name: Save evidence\n        run: |\n'
                       '          git add ev\n'
                       '          git commit -m x\n'
                       '          git push -f origin b\n', True),
        'set_e.yml': ('      - name: Save evidence\n        run: |\n'
                      '          set -euo pipefail\n'
                      '          git add ev\n'
                      '          git commit -m x\n'
                      '          git push -f origin b\n', False),
        'guarded.yml': ('      - name: Save evidence\n        run: |\n'
                        '          if [ -z "$(ls -A ev)" ]; then echo "FAIL: no evidence"; exit 1; fi\n'
                        '          git add ev\n'
                        '          git commit -m x || { echo "FAIL: nothing committed"; exit 1; }\n'
                        '          git push -f origin b || { echo "FAIL: never pushed"; exit 1; }\n', False),
        'assert_only.yml': ('      - name: Save evidence\n        run: |\n'
                            '          if [ -z "$(ls -A ev)" ]; then echo "FAIL: no evidence"; exit 1; fi\n'
                            '          git add ev\n'
                            '          git commit -m x\n'
                            '          git push -f origin b || { echo "FAIL: never pushed"; exit 1; }\n', True),
        'no_commit.yml': ('      - name: Build\n        run: |\n'
                          '          npm run build\n', False),
    }
    tmp = tempfile.mkdtemp()
    ok = True
    for name, (body, want) in cases.items():
        p = os.path.join(tmp, name)
        open(p, 'w').write('name: t\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n' + body)
        got = bool(findings(p, name))
        if got != want:
            print('SELF-TEST FAIL: %s was %s and should have been %s'
                  % (name, 'flagged' if got else 'left alone', 'flagged' if want else 'left alone'))
            ok = False
    if ok:
        print('SELF-TEST PASS: a commit with no guard is flagged, `set -e` is accepted, an assert plus a '
              'guarded commit and push is accepted, an assert alone is still flagged because the commit '
              'itself can fail, and a step that does not commit is not looked at')
    return 0 if ok else 1


def main(argv):
    if '--self-test' in argv:
        return self_test()
    bad, n = scan()
    if not n:
        print('REFUSED: no workflow could be read, so this check would report on nothing')
        return 3
    if bad:
        for rel, line, why in bad:
            print('  %s:%d  %s' % (rel, line, why))
        print('\nFAIL: %d step(s) that commit can go green without the commit landing, in %d workflow(s) '
              'read.' % (len(bad), n))
        print('      Run the block under `set -e`, or assert the evidence exists and fail when the commit '
              'or the push does not land.')
        return 1
    print('commit-lands: %d workflow(s) read, every step that commits either stops on a failed commit or '
          'proves its evidence is there' % n)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
