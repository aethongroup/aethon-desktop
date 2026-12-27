#!/usr/bin/env python3
"""A caller that flattens a could-not-measure into a failure.

The fleet's three endings are green, red, and exit 3 for "nothing was measured". A caller that writes
`... || exit 1` throws the third away one line after the script went to the trouble of distinguishing it, so a
red stops meaning anything: the reader cannot tell a broken leg from a slow one, and the next person learns
that red is noise.

Found by the LUCID lane on 2026-12-12: three build legs invoked tools/release/publish-wait.sh as `|| exit 1`,
which collapsed its 3 into 1. Those three are fixed (they read `|| rc=$?` and carry the code through). This is
the rule that keeps the shape from coming back, swept over every workflow rather than one lane's three.

What counts:
  - a workflow line that invokes a script under tools/ (directly, or through bash/sh/python3/node), followed
    by `|| exit N`, `|| true`, `|| :` or `|| echo ...` - anything that discards the child's code;
  - and only when that script can actually exit 3. A script with no could-not-measure branch cannot have its
    3 flattened, so flagging it would be noise dressed as a rule.

A line that continues across `\\` is joined first: the three LUCID sites put the `||` on the second line, and a
per-line sweep found 29 candidates where a continuation-aware one found 9.

An exception has to be written down with a reason in tools/ci/flattened-exit-exceptions.json, and the reason is
printed on every run: an `|| true` whose verdict is read from a file instead is a decision, not an accident.

Usage:
  python3 tools/ci/lint-flattened-exit.py
  python3 tools/ci/lint-flattened-exit.py --self-test
Exit: 0 clean, 1 findings, 3 could not run.
"""
import argparse
import glob
import json
import os
import re
import sys

from annotate import error as annotate_error

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
EXCEPTIONS = os.path.join(HERE, 'flattened-exit-exceptions.json')

SCRIPT = re.compile(r'(?:^|[;&|(]\s*|(?:bash|sh|python3|node)\s+)(tools/[A-Za-z0-9_./-]+\.(?:sh|py|mjs))\b')
FLAT = re.compile(r'^\s*\|\|\s*(exit\s+\d+|true\b|:\s|echo\b)')
EXIT3 = re.compile(r'exit\s+3\b|exit\(3\)|COULD-NOT-RUN')


def logical_lines(text):
    """[(first line number, joined text)] with shell continuations joined."""
    out, buf, start = [], '', None
    for n, line in enumerate(text.split('\n'), 1):
        if start is None:
            start = n
        if line.rstrip().endswith('\\'):
            buf += line.rstrip()[:-1] + ' '
            continue
        out.append((start, buf + line))
        buf, start = '', None
    if buf:
        out.append((start, buf))
    return out


def can_exit3(script, root=ROOT):
    """True when the script has a could-not-measure branch, so its 3 can be flattened."""
    path = os.path.join(root, script)
    try:
        with open(path, encoding='utf8', errors='replace') as fh:
            return bool(EXIT3.search(fh.read()))
    except OSError:
        return None


def scan(workflow_path, text, exceptions, root=ROOT):
    findings = []
    for n, line in logical_lines(text):
        if line.lstrip().startswith('#'):
            continue
        for m in SCRIPT.finditer(line):
            script = m.group(1)
            tail = line[m.end():]
            # the child's own segment, up to the first separator that is not part of its own ||
            seg = re.split(r'(?<!\|)\|\|(?!\|)|&&|;', tail, maxsplit=1)[0]
            rest = tail[len(seg):]
            fm = FLAT.match(rest)
            if not fm:
                continue
            if exceptions.get('%s\t%s' % (os.path.basename(workflow_path), script)):
                continue
            three = can_exit3(script, root)
            if three is None:
                findings.append((n, script, fm.group(1),
                                 f'{script} could not be read, so whether its exit 3 is flattened here is unknown'))
                continue
            if not three:
                continue      # nothing to flatten: this script has no could-not-measure branch
            findings.append((n, script, fm.group(1),
                             f'{script} can exit 3 (could-not-measure) and `|| {fm.group(1)}` throws that away, '
                             f'so a run that measured nothing reads as a failure - carry the code through '
                             f'(`|| rc=$?`) and branch on it'))
    return findings


def load_exceptions():
    try:
        with open(EXCEPTIONS, encoding='utf8') as fh:
            return {k: v for k, v in json.load(fh).get('exceptions', {}).items()}
    except OSError:
        return {}
    except ValueError:
        return {}


def self_test():
    import tempfile
    root = tempfile.mkdtemp(prefix='flatten-')
    try:
        os.makedirs(os.path.join(root, 'tools', 'release'))
        with open(os.path.join(root, 'tools', 'release', 'wait.sh'), 'w') as fh:
            fh.write('#!/bin/sh\necho "COULD-NOT-RUN: nothing was there"; exit 3\n')
        with open(os.path.join(root, 'tools', 'release', 'plain.sh'), 'w') as fh:
            fh.write('#!/bin/sh\nexit 1\n')
        cases = [
            # (label, workflow text, want findings)
            ('a stub that exits 3 behind || exit 1', 'run: |\n  bash tools/release/wait.sh --x || exit 1\n', 1),
            ('the same call carrying the code through', 'run: |\n  bash tools/release/wait.sh --x || rc=$?\n', 0),
            ('a continuation line holds the ||, as LUCID\'s three did',
             'run: |\n  bash tools/release/wait.sh --tag "$T" \\\n    --need .deb || exit 1\n', 1),
            ('a stub with no could-not-measure branch is not this rule',
             'run: |\n  bash tools/release/plain.sh || exit 1\n', 0),
            ('|| true over a script that can exit 3', 'run: |\n  node tools/release/wait.sh || true\n', 1),
            ('a comment that names the shape is not a call', 'run: |\n  # never do: wait.sh || exit 1\n', 0),
        ]
        bad = 0
        for label, text, want in cases:
            got = scan(os.path.join(root, 'x.yml'), text, {}, root)
            ok = len(got) == want
            print('  %-56s %-3s %s' % (label, len(got), 'ok' if ok else 'FAILED (wanted %d)' % want))
            if not ok:
                bad += 1
        if bad:
            print('self-test: FAILED on %d case(s)' % bad)
            return 1
        print('self-test: all cases behaved - a script that can exit 3 behind `|| exit 1` is a finding, the '
              'same call carrying the code is not, a continuation line counts, and a script with no '
              'could-not-measure branch is not this rule')
        return 0
    finally:
        import shutil
        shutil.rmtree(root, ignore_errors=True)


def main(argv):
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    wfs = sorted(glob.glob(os.path.join(ROOT, '.github', 'workflows', '*.yml')))
    if not wfs:
        print('COULD-NOT-RUN: no workflow files were found, so nothing was swept')
        return 3
    exceptions = load_exceptions()
    bad = 0
    for wf in wfs:
        with open(wf, encoding='utf8', errors='replace') as fh:
            text = fh.read()
        for n, script, how, why in scan(wf, text, exceptions):
            # PATH:LINE FIRST, NO "FAIL: " IN FRONT. gate-vs-base reads findings through tools/ci/findings.py, whose
            # shape is "path:line  objection"; a finding that begins with "FAIL: " cannot be attributed, so a real
            # defect could never be called pre-existing and the row could never be recorded.
            print('%s:%d  flattened-exit  %s' % (wf, n, why))
            bad += 1
    for key, why in sorted(exceptions.items()):
        print('  recorded exception: %s - %s' % (key.replace('\t', ' -> '), why))
    print('flattened-exit: %d workflow(s) swept, %d finding(s), %d recorded exception(s)'
          % (len(wfs), bad, len(exceptions)))
    if bad:
        annotate_error('flattened-exit', '%d workflow step(s) flatten a verdict into one status, so the '
                                        'reader cannot tell which command decided' % bad)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
