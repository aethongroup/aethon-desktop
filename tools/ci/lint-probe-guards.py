#!/usr/bin/env python3
"""Fail when a probe assigned to a variable can kill the step it is reporting on.

The rule, in one line: a probe reports, it does not judge.

On 2026-12-08 the CORTEX gate lost a run to `have=$(emulator -version | sed | head)` inside a step
that ran with `set -e` and `pipefail`. The emulator had installed fine; the probe could not run, the
pipeline returned non-zero, and the step died at the assignment with exit 127 - before the line that
was going to print what it found. The same shape turned up fifteen more times in the eon, prism and
sentrix device gates: `V=$(adb shell dumpsys package ... | grep -m1 -o 'versionName=...' ...)` where
a missing version line made grep exit 1, so the check that exists to say "installed X, expected Y"
said nothing at all.

This check is deliberately narrow. It only looks at assignments whose pipeline calls something that
legitimately returns non-zero when it finds nothing - dumpsys, getprop, a tool's own -version, git
describe, an aapt dump - and that are not guarded with `|| true`. A lookup like
`APK=$(ls app/build/outputs/apk/release/*.apk | head -1)` is NOT flagged: if there is no APK the step
should fail, and guarding it would let a build pass with nothing to publish. A lint that flags every
pipeline gets switched off within a week, so it flags one shape only.

Usage:
  python3 tools/ci/lint-probe-guards.py            # check the repo
  python3 tools/ci/lint-probe-guards.py --self-test  # prove the check still catches a planted case
"""
import glob
import os
import re
import sys
import tempfile

# Only tools whose non-zero exit means "I found nothing", never "the step failed".
PROBE_TOKENS = (
    'dumpsys',
    'getprop',
    ' -version',
    ' --version',
    'git describe',
    'aapt dump',
    'aapt2 dump',
    '--short',
)

ASSIGN = re.compile(r'^\s*[A-Za-z_][A-Za-z0-9_]*=\$\(')
GUARDED = re.compile(r'\|\|\s*(true|echo|:|exit 0)')


def step_aborts_on_failure(text):
    """A step only dies at a failed pipeline if the shell runs with -e or pipefail."""
    return bool(re.search(r'set -e|errexit|-euo pipefail|-eo pipefail', text))


def findings(paths):
    out = []
    for path in paths:
        try:
            with open(path, encoding='utf-8') as fh:
                text = fh.read()
        except OSError:
            continue
        if not step_aborts_on_failure(text):
            continue
        for n, line in enumerate(text.splitlines(), 1):
            if not ASSIGN.match(line):
                continue
            if GUARDED.search(line):
                continue
            if not any(tok in line for tok in PROBE_TOKENS):
                continue
            out.append((path, n, line.strip()))
    return out


def targets():
    return sorted(glob.glob('.github/workflows/*.yml') + glob.glob('.github/actions/*/action.yml'))


def self_test():
    """Plant the shape and prove it is caught, so this check cannot quietly stop working."""
    planted = (
        'jobs:\n  x:\n    steps:\n      - run: |\n'
        '          set -euo pipefail\n'
        "          have=$(emulator -version | head -1)\n"
        "          V=$(adb shell dumpsys package app.x | grep -m1 versionName | cut -d= -f2)\n"
        "          OK=$(emulator -version | head -1 || true)\n"
        "          APK=$(ls out/*.apk | head -1)\n"
    )
    with tempfile.NamedTemporaryFile('w', suffix='.yml', delete=False) as fh:
        fh.write(planted)
        path = fh.name
    try:
        found = findings([path])
    finally:
        os.unlink(path)
    lines = {n for _, n, _ in found}
    problems = []
    # The planted block is six lines before the first probe, so the probes are on 6, 7, 8 and 9.
    if 6 not in lines:
        problems.append('the version probe on line 6 was not caught')
    if 7 not in lines:
        problems.append('the dumpsys probe on line 7 was not caught')
    if 8 in lines:
        problems.append('a probe already guarded with || true was flagged (line 8)')
    if 9 in lines:
        problems.append('an APK lookup was flagged (line 9) - that one should fail the step')
    if problems:
        print('FAIL: the probe-guard check no longer works:')
        for p in problems:
            print('  ' + p)
        return 1
    print('PASS: the check still catches an unguarded probe and still ignores a guarded one and an APK lookup')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    bad = findings(targets())
    if bad:
        print(f'FAIL: {len(bad)} probe(s) assigned in a way that can kill the step they report on.')
        print('      A probe reports; it does not judge. Capture with || true, print what was found')
        print('      beside what was expected, then let a test decide the step.')
        for path, n, line in bad:
            print(f'  {path}:{n}  {line}')
        return 1
    print('PASS: no probe in a workflow or action can kill the step it reports on')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
