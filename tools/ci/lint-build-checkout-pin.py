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
sys.path.insert(0, HERE)
from generator_output import GENERATORS, generator_output  # noqa: E402  the reader is shared with the release-guard lint
ROOT = os.path.dirname(os.path.dirname(HERE))

BUILD = re.compile(r'gradlew|npm (run )?build|electron-builder|makensis|msbuild|dotnet publish|vite build|'
                   r'next build|cargo build|go build|mvn |zipalign|apksigner|web-ext build', re.I)
SHIP = re.compile(r'publish-release-asset|gh release (upload|create|edit)|actions/deploy-pages|wrangler pages|'
                  r'appgallery|npm publish|msix|play store', re.I)
# A ref pins bytes only if it names them: the sha the run was created for, a tag, or a literal sha. A branch
# name - main, or a cut branch - is a place that moves, and this rule's whole subject is the difference
# between a tag naming its bytes and a tag naming a moment. Before 11 December it accepted any `ref:` at
# all, which is why tools/mkdesk.py emitted `ref: <branch>` for every LUCID desktop cut and this lint said
# nothing: the one hole it could not see was the shape it was built for.
PINNED = re.compile(r'sha|refs/tags/|inputs\.tag|\btag\b|^[0-9a-f]{40}$', re.I)
# [ \t], not \s: \s matches the newline too, so a checkout preceded by a blank line was captured with an
# empty body and reported as naming no ref - three real checkouts that do pin `ref: ${{ github.sha }}` were
# red on 2026-12-15 for exactly that. The instrument could not see its subject; the rule was never wrong.
CHECKOUT = re.compile(r'^(?P<indent>[ \t]*)-\s+uses:\s*actions/checkout@[^\n]*\n(?P<body>(?:(?P=indent)[ \t]+[^\n]*\n)*)', re.M)


def blocks(text):
    """(line number, block body) for every checkout step."""
    out = []
    for m in CHECKOUT.finditer(text):
        out.append((text[:m.start()].count('\n') + 1, m.group('body')))
    return out


def jobs(text):
    """[(name, first line number, job text)] - the job is the unit that builds, not the file.

    Judging a whole file over-reports: workflow-hygiene.yml holds forty check jobs and one that ships, so
    every checker in it was told to pin a checkout for a build it does not do. A red that is not about the
    tree teaches people to skim the red.
    """
    m = re.search(r'^jobs:\s*$', text, re.M)
    if not m:
        return [('(whole file)', 1, text)]
    body = text[m.end():]
    starts = [(mm.start(), mm.group(1)) for mm in re.finditer(r'^  ([A-Za-z0-9_-]+):\s*$', body, re.M)]
    out = []
    for i, (pos, name) in enumerate(starts):
        end = starts[i + 1][0] if i + 1 < len(starts) else len(body)
        first_line = text[:m.end() + pos].count('\n') + 1
        out.append((name, first_line, body[pos:end]))
    return out or [('(whole file)', 1, text)]


def verdict(text):
    """[(line, ref)] for checkouts that do not pin bytes, judged job by job. Line numbers are file lines."""
    found = []
    for _name, first_line, jobtext in jobs(text):
        if not (BUILD.search(jobtext) or SHIP.search(jobtext)):
            continue
        for line, ref in verdict_in(jobtext):
            found.append((first_line + line - 1, ref))
    return sorted(set(found))


def verdict_in(text):
    """[(line, ref)] for checkouts in a block that builds or ships and does not pin bytes.

    ref is '' when the checkout names no ref at all, and the branch name when it names one that moves.
    """
    found = []
    for line, body in blocks(text):
        if re.search(r'^\s+repository:', body, re.M):
            continue                      # another repository: its sha is not ours to pin
        m = re.search(r'#\s*builds-main:\s*(\S.*)$', body, re.M)
        if m and m.group(1).strip():
            continue                      # deliberate, and it says why
        if re.search(r'#\s*builds-main', body):
            # A hatch with no reason is a shrug: it silences the check without saying what for.
            found.append((line, ''))
            continue
        ref = re.search(r'^\s+ref:\s*(.+)$', body, re.M)
        if not ref:
            found.append((line, ''))
            continue
        value = ref.group(1).strip()
        if not PINNED.search(value):
            found.append((line, value))
    return found


def scan(root):
    out = []
    for path in sorted(glob.glob(os.path.join(root, '.github', 'workflows', '*.yml'))):
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        for line, ref in verdict(text):
            # THE REPOSITORY PATH, NOT THE BASENAME: gate-vs-base compares findings by path relative to the root, and a
            # bare filename is not an identity - two trees can carry the same name, and the parser reads a path.
            out.append({'file': os.path.relpath(path, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))),
                        'line': line, 'ref': ref})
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
            ('checker beside a shipper', 'name: x\njobs:\n  check:\n    steps:\n      - uses: actions/checkout@v4\n'
             '      - run: node tools/ci/lint-thing.mjs\n  ship:\n    steps:\n      - uses: actions/checkout@v4\n'
             '        with:\n          ref: ${{ github.sha }}\n      - run: gh release upload v1 app.apk\n', 0),
            ('branch ref in a build', 'name: x\njobs:\n  b:\n    steps:\n      - uses: actions/checkout@v4\n'
             '        with:\n          ref: main\n      - run: ./gradlew assembleRelease\n', 1),
            ('tag ref in a build', 'name: x\njobs:\n  b:\n    steps:\n      - uses: actions/checkout@v4\n'
             '        with:\n          ref: refs/tags/v1.2.3\n      - run: ./gradlew assembleRelease\n', 0),
            ('unpinned, ships only', 'name: x\njobs:\n  b:\n    steps:\n      - uses: actions/checkout@v4\n'
             '      - run: gh release upload v1 app.apk\n', 1),
            ('pinned after a blank line', 'name: x\njobs:\n  b:\n    steps:\n      - name: harness\n'
             '        uses: actions/checkout@v4\n\n      - uses: actions/checkout@v4\n        with:\n'
             '          ref: ${{ github.sha }}\n          path: harness\n      - run: ./gradlew assembleRelease\n', 0),
            ('unpinned after a blank line', 'name: x\njobs:\n  b:\n    steps:\n      - run: echo one\n\n'
             '      - uses: actions/checkout@v4\n      - run: ./gradlew assembleRelease\n', 1),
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
              'with a reason passes and one without a reason fails, an unpinned ship fails, a branch ref in a build '
              'fails while a tag ref passes, and a checker beside a shipper in one file is judged on its own '
              'job')
        return 0
    finally:
        import shutil
        shutil.rmtree(root, ignore_errors=True)


def _rel(path):
    """The repository path gate-vs-base compares on: the findings used to carry a bare filename, which two trees and two
    workflows can share, and the parser reads a path relative to the root."""
    try:
        return os.path.relpath(os.path.abspath(path), ROOT)
    except Exception:
        return path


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
    no_ref = [f for f in found if not f['ref']]
    moving = [f for f in found if f['ref']]
    print('build-checkout-pin: %d workflow file(s) read, %d judged as build-or-ship, %d skipped as neither, '
          '%d checkout(s) with no ref, %d with a ref that moves'
          % (len(files), judged, len(files) - judged, len(no_ref), len(moving)))
    for f in no_ref:
        # PATH:LINE FIRST, NO "FAIL: " IN FRONT. gate-vs-base reads findings through tools/ci/findings.py, whose shape
        # starts with the path; a finding that began with "FAIL: " could not be attributed, so none of these rows could
        # ever be recorded as pre-existing.
        print('%s:%d  takes a same-repo checkout with no ref, in a workflow that builds or ships'
              % (_rel(f['file']), f['line']))
    if no_ref:
        print('FAIL: pin it with ref: ${{ github.sha }}, or say `# builds-main: <reason>` on the checkout if '
              'building the newest tree is the point. A build that takes whatever main is cannot be evidence '
              'about the commit its run names.')
        return 1
    # A ref that moves is not a pin: `ref: main` and `ref: <cut branch>` name a place, and the build takes
    # whatever is there when the job starts. 145 build checkouts in this tree do that, all of them older than
    # the rule, so the count is recorded and may only shrink - a new one fails the build the day it is
    # written. Recording them is not the same as excusing them: the number is printed on every run.
    import json as _json
    base_path = os.path.join(HERE, 'build-checkout-refs-baseline.json')
    try:
        baseline = _json.load(open(base_path, encoding='utf-8'))['moving_ref_build_checkouts']
    except (OSError, ValueError, KeyError):
        print('COULD-NOT-RUN: tools/ci/build-checkout-refs-baseline.json could not be read, so the count of '
              'checkouts that take a moving ref has nothing to compare against')
        return 3
    if len(moving) > baseline:
        for f in moving[:20]:
            print('%s:%d  pins ref %s, which moves - the build takes whatever is there when the job '
                  'starts' % (_rel(f['file']), f['line'], f['ref']))
        print('FAIL: %d build checkout(s) take a moving ref, %d more than the %d recorded. Pin the run\'s sha, '
              'or record why in the commit that adds it.' % (len(moving), len(moving) - baseline, baseline))
        return 1
    if len(moving) < baseline:
        print('note: %d checkout(s) now take a moving ref, %d fewer than the %d recorded - lower the baseline in '
              'the same commit' % (len(moving), baseline - len(moving), baseline))
    else:
        print('note: %d build checkout(s) still take a moving ref (recorded, may only shrink)' % len(moving))
    # Read the generators' output too. A generator writes files that are not in the tree until someone runs
    # it, so reading only committed workflows would credit a pin the next product out of that generator does
    # not have - which is exactly what happened: tools/mkdesk.py emitted `ref: <branch>`, and every LUCID
    # desktop cut built whatever that branch was when the job started.
    gen_files, gen_error = generator_output(ROOT)
    if gen_error:
        print('COULD-NOT-RUN: %s. A generator whose output cannot be read may emit an unpinned build, and '
              'this run would not have seen it.' % gen_error)
        return 3
    gen_found = []
    for name, text in gen_files:
        for line, ref in verdict(text):
            gen_found.append((name, line, ref))
    if not GENERATORS:
        # A rule with nothing to judge must not look green: say so where the count would be.
        print('generators: none listed, so the generator rule has nothing to judge in this tree - it is '
              'neither passing nor failing')
    else:
        print('generators: %d workflow(s) read back from %d generator(s), %d checkout(s) that do not pin '
              'bytes among them' % (len(gen_files), len(GENERATORS), len(gen_found)))
    for name, line, ref in gen_found:
        if ref:
            print('FAIL: generator output %s:%d pins ref %s, which moves - every workflow this generator emits '
                  'would build whatever that branch is when the job starts' % (name, line, ref))
        else:
            print('FAIL: generator output %s:%d takes a same-repo checkout with no ref, in a workflow that '
                  'builds or ships' % (name, line))
    if gen_found:
        print('FAIL: fix the generator, not the files it wrote - ref: ${{ github.sha }} in the template pins '
              'every workflow it will ever emit.')
        return 1
    print('PASS: every workflow that builds or ships pins the tree it builds, or says why it does not'
          + (', and so does every workflow the generators emit' if GENERATORS else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
