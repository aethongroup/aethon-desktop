#!/usr/bin/env python3
"""A workflow that builds a shippable artifact from whatever main happens to be.

On 2026-12-11 the LUCID lane found run 48672252433, dispatched on cd96c973, that could have shipped a
tree committed seconds later: its checkout took main at the moment the job started. It happened to build
the right tree. That is luck, not a property - and every report in this fleet that says "run N on commit
X" leans on the tree being X.

The rule: a workflow that builds or ships an artifact must not take a same-repo checkout without a ref.
`ref: ${{ github.sha }}` is the answer for a build, and for workflow_dispatch that is the dispatched
commit, which is exactly what we want. A workflow that deliberately builds main - a nightly, a drift
check - says so with a `# builds-main: <reason>` comment on the checkout, so the difference is visible
rather than accidental.

A checkout of ANOTHER repository is not this rule's business: its sha is not ours to pin.

Usage:
  python3 tools/ci/lint-build-checkout-pin.py              # report, exit 1 on findings
  python3 tools/ci/lint-build-checkout-pin.py --self-test  # prove the rule catches a planted case
Exit: 0 clean, 1 findings, 3 could not run.
"""
import glob
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

BUILD = re.compile(r'gradlew|npm (run )?build|electron-builder|makensis|msbuild|dotnet publish|vite build|'
                   r'next build|cargo build|go build|mvn |zipalign|apksigner|web-ext build', re.I)
SHIP = re.compile(r'publish-release-asset|gh release (upload|create|edit)|actions/deploy-pages|wrangler pages|'
                  r'appgallery|npm publish|msix|play store', re.I)
CHECKOUT = re.compile(r'^(?P<indent>\s*)-\s+uses:\s*actions/checkout@[^\n]*\n(?P<body>(?:(?P=indent)\s+[^\n]*\n)*)', re.M)


def blocks(text):
    """(line number, block body) for every checkout step."""
    out = []
    for m in CHECKOUT.finditer(text):
        out.append((text[:m.start()].count('\n') + 1, m.group('body')))
    return out


def verdict(text):
    """Findings for one workflow's text."""
    if not (BUILD.search(text) or SHIP.search(text)):
        return []
    found = []
    for line, body in blocks(text):
        if re.search(r'^\s+repository:', body, re.M):
            continue                      # another repository: its sha is not ours to pin
        if re.search(r'^\s+ref:', body, re.M):
            continue                      # pinned
        m = re.search(r'#\s*builds-main:\s*(\S.*)$', body, re.M)
        if m and m.group(1).strip():
            continue                      # deliberate, and it says why
        if re.search(r'#\s*builds-main', body):
            # A hatch with no reason is a shrug: it silences the check without saying what for.
            found.append(line)
            continue
        found.append(line)
    return found


def scan(root):
    out = []
    for path in sorted(glob.glob(os.path.join(root, '.github', 'workflows', '*.yml'))):
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        for line in verdict(text):
            out.append({'file': os.path.basename(path), 'line': line})
    return out


def self_test():
    root = tempfile.mkdtemp(prefix='pin-')
    try:
        os.makedirs(os.path.join(root, '.github', 'workflows'))
        cases = [
            ('unpinned build', 'name: x\njobs:\n  b:\n    steps:\n      - uses: actions/checkout@v4\n'
             '      - run: ./gradlew assembleRelease\n', 1),
            ('pinned build', 'name: x\njobs:\n  b:\n    steps:\n      - uses: actions/checkout@v4\n'
             '        with:\n          ref: ${{ github.sha }}\n      - run: ./gradlew assembleRelease\n', 0),
            ('unpinned, but ships nothing', 'name: x\njobs:\n  b:\n    steps:\n      - uses: actions/checkout@v4\n'
             '      - run: echo hello\n', 0),
            ('another repository', 'name: x\njobs:\n  b:\n    steps:\n      - uses: actions/checkout@v4\n'
             '        with:\n          repository: other/repo\n      - run: ./gradlew assembleRelease\n', 0),
            ('deliberate main', 'name: x\njobs:\n  b:\n    steps:\n      - uses: actions/checkout@v4\n'
             '        # builds-main: nightly drift check, the newest tree is the subject\n'
             '      - run: ./gradlew assembleRelease\n', 0),
            ('builds-main with no reason', 'name: x\njobs:\n  b:\n    steps:\n      - uses: actions/checkout@v4\n'
             '        # builds-main\n      - run: ./gradlew assembleRelease\n', 1),
            ('unpinned, ships only', 'name: x\njobs:\n  b:\n    steps:\n      - uses: actions/checkout@v4\n'
             '      - run: gh release upload v1 app.apk\n', 1),
        ]
        bad = 0
        for name, body, want in cases:
            path = os.path.join(root, '.github', 'workflows', 'w.yml')
            open(path, 'w').write(body)
            got = len(verdict(body))
            ok = got == want
            print('  %-26s %-3s %s' % (name, got, 'ok' if ok else 'FAILED (wanted %d)' % want))
            if not ok:
                bad += 1
        if bad:
            print('self-test: FAILED on %d case(s)' % bad)
            return 1
        print('self-test: all cases behaved - an unpinned build fails, a pinned one passes, a workflow that '
              'neither builds nor ships is not judged, another repository is not ours to pin, a builds-main '
              'with a reason passes and one without a reason fails, and an unpinned ship fails')
        return 0
    finally:
        import shutil
        shutil.rmtree(root, ignore_errors=True)


def main(argv):
    if '--self-test' in argv:
        return self_test()
    files = glob.glob(os.path.join(ROOT, '.github', 'workflows', '*.yml'))
    if not files:
        print('COULD-NOT-RUN: no workflow files were found, so nothing was judged')
        return 3
    found = scan(ROOT)
    judged = 0
    for path in files:
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        if BUILD.search(text) or SHIP.search(text):
            judged += 1
    # A workflow that ships by some command this rule does not know is not clean, it is unjudged. Printing
    # the split every run makes that visible instead of letting it read as a pass.
    print('build-checkout-pin: %d workflow file(s) read, %d judged as build-or-ship, %d skipped as neither, '
          '%d unpinned checkout(s) among the judged'
          % (len(files), judged, len(files) - judged, len(found)))
    for f in found:
        print('FAIL: %s:%d takes a same-repo checkout with no ref, in a workflow that builds or ships'
              % (f['file'], f['line']))
    if found:
        print('FAIL: pin it with ref: ${{ github.sha }}, or say `# builds-main: <reason>` on the checkout if '
              'building the newest tree is the point. A build that takes whatever main is cannot be evidence '
              'about the commit its run names.')
        return 1
    print('PASS: every workflow that builds or ships pins the tree it builds, or says why it does not')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
