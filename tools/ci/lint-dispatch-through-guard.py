#!/usr/bin/env python3
"""A script in this tree that dispatches a workflow must go through tools/release/dispatch.sh.

WHY THIS EXISTS. On 2026-12-18 two dispatches of the same workflow were created nine seconds apart. The
concurrency group cancelled one silently, the survivor was a windowed run, and the caller waited on a run
that was never doing the work it asked for - while every run in sight was green. tools/ci/dispatch-guard.mjs
answers exactly that question and had been in the tree since 2026-12-15; the caller typed curl instead.

You cannot stop a person typing curl. You can make the right path shorter than the wrong one, and make the
wrong one visible - which is this file's job: every direct dispatch call site in tools/ is either routed
through tools/release/dispatch.sh or named in the baseline with a reason.

WHAT IS NOT A FINDING: tools/ci/lint-*.py, because those files carry the pattern as the rule they enforce,
and a check that reports itself is a check nobody reads. tools/release/dispatch.sh, because it IS the route.
A line carrying `# dispatch-through-guard-ok: <reason>` is not a finding, and the reason is the review.

Usage:
  lint-dispatch-through-guard.py [--self-test] [--baseline tools/ci/dispatch-baseline.json] [PATH ...]
Exit: 0 clean, 1 a direct call site that is neither routed nor named, 2 bad invocation, 3 could not read.
"""
import json
import os
import re
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Both shapes a dispatch takes in this tree: the REST call, and the gh wrapper.
PATTERN = re.compile(r"actions/workflows/[^ \"'`]*/dispatches|gh workflow run")
MARKER = re.compile(r"dispatch-through-guard-ok:")
ROUTE = re.compile(r"tools/release/dispatch\.sh|release/dispatch\.sh")
SKIP_DIRS = {'.git', 'node_modules', 'design-artifacts', 'ev', 'ev10', 'ev11'}
# The wrapper is the route, so its own call is the one direct call that is correct.
SKIP_FILES = {'lint-dispatch-through-guard.py', 'dispatch-guard.mjs', 'dispatch.sh'}
SKIP_PREFIXES = ('lint-',)
SCAN_EXT = ('.sh', '.mjs', '.py')


def script_files(paths):
    out = []
    for base in paths:
        if os.path.isfile(base):
            out.append(base)
            continue
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for name in filenames:
                if not name.endswith(SCAN_EXT):
                    continue
                if name in SKIP_FILES or name.startswith(SKIP_PREFIXES):
                    continue
                out.append(os.path.join(dirpath, name))
    return sorted(out)


# A LINE THAT ONLY PRINTS A COMMAND IS NOT A DISPATCH. Half the call sites in this tree are usage text and
# comments quoting the command a person would type, and a rule that counts those reports the documentation
# as the defect - which is how a check earns its way into a baseline and stops being read.
NOT_A_CALL = ('#', '//', 'echo ', 'printf ', 'print(', 'print ', '*', '>"', '-- ')


def findings(files, baseline, root=None):
    out = []
    for path in files:
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError as e:
            out.append((path, 0, 'COULD-NOT-READ: %s' % e, 'unreadable'))
            continue
        if ROUTE.search(text):
            # A file that dispatches through the wrapper is routed. It may still hold an old direct call
            # beside it, and that one is a finding: two paths in one script is how the wrong one survives.
            pass
        rel = os.path.relpath(path, root or ROOT)
        for lineno, line in enumerate(text.split('\n'), 1):
            if not PATTERN.search(line):
                continue
            if line.strip().startswith(NOT_A_CALL):
                continue
            if MARKER.search(line):
                continue
            if rel in baseline:
                continue
            out.append((rel, lineno, line.strip()[:160], 'direct'))
    return out


def main(argv):
    paths = []
    baseline_path = os.path.join(ROOT, 'tools', 'ci', 'dispatch-baseline.json')
    self_test = False
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == '--self-test':
            self_test = True
            i += 1
        elif a == '--baseline':
            baseline_path = argv[i + 1]
            i += 2
        elif a.startswith('-'):
            print('unknown argument %s' % a, file=sys.stderr)
            return 2
        else:
            paths.append(a)
            i += 1

    if self_test:
        return run_self_test()

    if not paths:
        paths = [os.path.join(ROOT, 'tools')]
    if not os.path.isdir(paths[0]) and not os.path.isfile(paths[0]):
        print('COULD-NOT-RUN: %s does not exist, so nothing was scanned' % paths[0])
        return 3

    baseline = {}
    if os.path.exists(baseline_path):
        try:
            doc = json.load(open(baseline_path, encoding='utf-8'))
            baseline = {k: v for k, v in (doc.get('named') or {}).items()}
        except (OSError, ValueError) as e:
            print('COULD-NOT-RUN: the baseline %s could not be read (%s), so every direct call site would read as new'
                  % (baseline_path, e))
            return 3

    files = script_files(paths)
    if not files:
        print('COULD-NOT-RUN: no script was found under %s, so nothing was scanned' % ', '.join(paths))
        return 3

    found = findings(files, baseline)
    # A named file that no longer dispatches is a stale entry, and a baseline nobody prunes becomes a place
    # to hide a new call site. So the list can only shrink: a named file that stopped dispatching is
    # reported, and removing its entry is the fix.
    seen = set()
    for path in files:
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        rel = os.path.relpath(path, ROOT)
        if any(PATTERN.search(line) and not line.strip().startswith(NOT_A_CALL) for line in text.split('\n')):
            seen.add(rel)
    stale = sorted(set(baseline) - seen)
    unreadable = [f for f in found if f[3] == 'unreadable']
    real = [f for f in found if f[3] != 'unreadable']
    for rel, lineno, text, kind in unreadable:
        print('COULD-NOT-RUN: %s' % text)
    for rel, lineno, text, _ in real:
        # PATH:LINE FIRST, THE OBJECTION ON THE SAME LINE, THE SOURCE UNDERNEATH. The finding began with "FAIL: ", and
        # gate-vs-base reads findings through tools/ci/findings.py, whose shape starts with the path - so a real call
        # site could never be attributed and the row could never be recorded as pre-existing.
        print('%s:%d  dispatches a workflow without tools/release/dispatch.sh, so nothing asked whether a run was '
              'already waiting:' % (rel, lineno))
        print('   %s' % text)
    for rel in stale:
        print('STALE: %s is named in the baseline and no longer dispatches anything, so its entry is out of date and can be removed' % rel)
    if real or stale:
        if real:
            print('FAIL: %d direct dispatch call site(s). Route them through tools/release/dispatch.sh, or name the file in %s with a reason.'
                  % (len(real), os.path.relpath(baseline_path, ROOT)))
        if stale:
            print('FAIL: %d stale baseline entr(y/ies); a baseline that is not pruned is where a new call site hides' % len(stale))
        return 1
    if unreadable:
        return 3
    print('PASS: %d script(s) scanned; every dispatch goes through tools/release/dispatch.sh or is named in the baseline with a reason'
          % len(files))
    return 0


def run_self_test():
    bad = 0
    with tempfile.TemporaryDirectory() as tmp:
        os.makedirs(os.path.join(tmp, 'tools', 'release'))
        os.makedirs(os.path.join(tmp, 'tools', 'ci'))

        def write(name, body):
            path = os.path.join(tmp, name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            open(path, 'w', encoding='utf-8').write(body)
            return path

        # 1. A direct curl is a finding.
        write('tools/release/plain.sh', '#!/bin/sh\ncurl -X POST https://api.github.com/repos/x/actions/workflows/y.yml/dispatches -d \'{}\'\n')
        f = findings(script_files([os.path.join(tmp, 'tools')]), {}, tmp)
        if len(f) == 1 and f[0][0].endswith('plain.sh'):
            print('PASS: a direct dispatch call is a finding, and the line is named')
        else:
            bad += 1
            print('FAIL: a direct dispatch call was not reported (%r)' % (f,))

        # 2. The same call with a reason on the line is not.
        write('tools/release/marked.sh', '#!/bin/sh\ncurl -X POST https://api.github.com/repos/x/actions/workflows/y.yml/dispatches  # dispatch-through-guard-ok: this is the guard\'s own probe\n')
        f = findings(script_files([os.path.join(tmp, 'tools')]), {}, tmp)
        if not [x for x in f if x[0].endswith('marked.sh')]:
            print('PASS: a line carrying dispatch-through-guard-ok is not a finding')
        else:
            bad += 1
            print('FAIL: the marker did not excuse the line')

        # 3. A named file is not a finding, and a file that only routes through the wrapper is not either.
        write('tools/release/routed.sh', '#!/bin/sh\ntools/release/dispatch.sh --workflow downloads-page.yml\n')
        f = findings(script_files([os.path.join(tmp, 'tools')]), {'tools/release/plain.sh': 'named'}, tmp)
        if not [x for x in f if x[0].endswith('routed.sh')] and not [x for x in f if x[0].endswith('plain.sh')]:
            print('PASS: a routed script and a baselined file are both clean')
        else:
            bad += 1
            print('FAIL: routing or the baseline did not clear the file')

        # 4. The guard's own rule files are not findings, or the check reports itself.
        write('tools/ci/lint-something.py', 'PATTERN = r"actions/workflows/[^ ]*/dispatches"\n')
        f = findings(script_files([os.path.join(tmp, 'tools')]), {}, tmp)
        if not [x for x in f if 'lint-something' in x[0]]:
            print('PASS: a lint file that carries the pattern as its rule is not a finding')
        else:
            bad += 1
            print('FAIL: the check reported a lint file')

    if bad:
        print('FAIL: %d self-test case(s)' % bad)
        return 1
    print('PASS: the dispatch guard rule behaves on all four planted shapes')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
