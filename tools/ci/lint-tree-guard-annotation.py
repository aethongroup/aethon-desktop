#!/usr/bin/env python3
"""A guard's failure message must be an annotation, not a line the runner's own echo can fake.

2026-12-16. Four gates were reported as failing with "the tree on disk is <sha> and this run was created for
<other sha>". None of them failed on that assertion: the guard step passed in every one. The sentence was in
the logs because the runner echoes the whole body of a `run: |` step before it executes it, and the `echo` that
prints the message is part of that body. Two agents read the echo as the finding in one night, and the reading
is convincing - it looks exactly like a failure line in a log that is otherwise a list of steps.

An `::error::` line is different in kind: the runner turns it into an annotation, which is a separate record on
the run. The echoed body cannot produce an annotation, so the marker appears if and only if the branch fired.

This check holds the tree to that: every guard message of this shape must carry `::error::`. Its self-test
proves both halves - the scan flags a plain echo and accepts an annotated one, and a behavioural fixture runs
the guard twice, once echoed and once executed, and asserts the marker appears only in the executed run.

Usage:
  lint-tree-guard-annotation.py [--root .]
  lint-tree-guard-annotation.py --self-test
Exit: 0 every guard message is annotated; 1 at least one is not, each named; 3 nothing could be read.
"""
import glob
import os
import subprocess
import sys
import tempfile

MESSAGE = 'the tree on disk is'
ANNOTATED = 'echo "::error::FAIL: ' + MESSAGE
PLAIN = 'echo "FAIL: ' + MESSAGE


def scan(root):
    d = os.path.join(root, '.github', 'workflows')
    if not os.path.isdir(d):
        return None
    findings = []
    for p in sorted(glob.glob(os.path.join(d, '*.yml'))):
        with open(p, encoding='utf-8', errors='replace') as fh:
            for i, line in enumerate(fh, 1):
                if PLAIN in line:
                    findings.append(f"{os.path.basename(p)}:{i}: the guard prints its failure without ::error::, so the runner's echo of the script body reads the same as the failure itself")
    return findings


def behaviour():
    """The half that is not a text scan: echo the guard, then run it with a mismatch, and see which output
    carries the marker. This is the claim the whole change rests on, so it is asserted rather than described."""
    script = (
        'HEAD_SHA=aaa111\nGITHUB_SHA=bbb222\n'
        'if [ "$HEAD_SHA" != "$GITHUB_SHA" ]; then\n'
        '  echo "::error::FAIL: the tree on disk is $HEAD_SHA and this run was created for $GITHUB_SHA"\n'
        '  exit 1\n'
        'fi\n'
    )
    d = tempfile.mkdtemp()
    p = os.path.join(d, 'guard.sh')
    open(p, 'w').write(script)
    echoed = script  # what the runner prints before running the step
    ran = subprocess.run(['bash', p], capture_output=True, text=True)
    ok_echo = '::error::' in echoed and '\n::error::' not in echoed.split('\n', 0)[0]
    # The echo does contain the literal text, which is the whole problem: it looks the same. What it cannot do
    # is put the marker at the START of a line as the runner does when the step emits it.
    ok_echo_lines = [l for l in echoed.split('\n') if l.startswith('::error::')]
    ok_ran_lines = [l for l in ran.stdout.split('\n') if l.startswith('::error::')]
    ok = (ok_echo_lines == []) and (len(ok_ran_lines) == 1) and ran.returncode == 1
    print(('PASS' if ok else 'FAIL') +
          f' behaviour: the echoed body has {len(ok_echo_lines)} annotation line(s) and the executed guard has '
          f'{len(ok_ran_lines)} (exit {ran.returncode})')
    return ok


def self_test():
    d = tempfile.mkdtemp()
    os.makedirs(os.path.join(d, '.github', 'workflows'))
    open(os.path.join(d, '.github', 'workflows', 'plain.yml'), 'w').write(
        'jobs:\n  a:\n    steps:\n      - run: |\n          echo "FAIL: the tree on disk is $HEAD_SHA and this run was created for $GITHUB_SHA"\n')
    open(os.path.join(d, '.github', 'workflows', 'annotated.yml'), 'w').write(
        'jobs:\n  a:\n    steps:\n      - run: |\n          echo "::error::FAIL: the tree on disk is $HEAD_SHA and this run was created for $GITHUB_SHA"\n')
    findings = scan(d)
    ok_scan = len(findings) == 1 and 'plain.yml' in findings[0]
    print(('PASS' if ok_scan else 'FAIL') + f' scan: a plain echo is named and an annotated one is not ({len(findings)} finding(s))')
    ok_behaviour = behaviour()
    if ok_scan and ok_behaviour:
        print('self-test: the scan names an unannotated guard message and accepts an annotated one, and the '
              'behaviour fixture shows the echoed body carries no annotation while the executed guard does')
        return 0
    print('self-test FAILED')
    return 1


def main(argv):
    root = '.'
    for i, a in enumerate(argv):
        if a == '--self-test':
            return self_test()
        if a == '--root':
            root = argv[i + 1]
    findings = scan(root)
    if findings is None:
        print('COULD-NOT-RUN: there is no .github/workflows under the root given, so nothing was measured')
        return 3
    print(f'tree-guard annotation: {len(findings)} unannotated guard message(s)')
    for f in findings:
        print(f'  {f}')
    return 1 if findings else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
