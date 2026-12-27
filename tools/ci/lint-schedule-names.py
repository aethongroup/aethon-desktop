#!/usr/bin/env python3
"""A comparison against github.event.schedule must name a cron the same file declares.

Measured 2026-12-27: downloads-page.yml asked for its full release-list read with
`github.event.schedule == '37 3 * * *'`. The daily clock had moved to `37 10 * * *` on 2026-12-23, and
four comparisons in that file still named the old time while a fifth, further down, already named the new
one. Every scheduled run since generated windowed and carried duplicate-names.json forward with its old
stamp: 27.6 hours against a 26-hour limit before the step that reads it went red, and its red named three
causes, none of them the one that happened. The page kept its daily whole-tree read because that one line
had been moved; the read behind it had not.

The rule is one sentence: if a workflow compares the schedule event against a string, that string must be a
cron declared in the same file's `on.schedule`. A condition that names a cron nobody scheduled is not a
check that passes - it is a check that never runs, and it fails in the direction of "nothing to do", which
is the direction nobody notices.

Exit 0 clean, 1 a comparison naming an undeclared cron, 3 could-not-run (no files read).
"""
import glob
import os
import re
import sys
import tempfile

CRON_DECL = re.compile(r"^\s*-\s*cron:\s*['\"]?([^'\"\n]+?)['\"]?\s*$", re.M)
SCHEDULE_REF = re.compile(r"github\.event\.schedule")
# A quoted literal near the reference, either an expression comparison (== 'x') or a shell test
# ("${{ github.event.schedule }}" = 'x'). Only literals that look like a cron are judged: a comparison
# against an empty string, a variable or an input is not naming a clock.
# The comparison itself, in the three shapes this repository writes it. Extracting the operand beats
# scanning for any quoted string nearby: a window scan reads the closing quote of one literal as the
# opening quote of the next and misses the very case it was written for (measured on the first draft of
# this file, which passed the 2026-12-27 drift in its shell form).
PATTERNS = (
    # ${{ github.event.schedule == '37 10 * * *' }}
    re.compile(r"github\.event\.schedule\s*(?:==|!=)\s*['\"]([^'\"\n]+)['\"]"),
    # if [ "${{ github.event.schedule }}" = "37 10 * * *" ]
    re.compile(r"['\"]\$?\{\{\s*github\.event\.schedule\s*\}\}['\"]\s*(?:==|=|!=)\s*['\"]([^'\"\n]+)['\"]"),
    # if [ "37 10 * * *" = "${{ github.event.schedule }}" ]
    re.compile(r"['\"]([^'\"\n]+)['\"]\s*(?:==|=)\s*['\"]\$?\{\{\s*github\.event\.schedule"),
)
CRON_SHAPE = re.compile(r"^\s*[\d*/,\-A-Za-z]+\s+[\d*/,\-A-Za-z]+\s+[\d*/,\-A-Za-z]+\s+[\d*/,\-A-Za-z]+\s+[\d*/,\-A-Za-z]+(\s+[\d*/,\-A-Za-z]+)?\s*$")


def declared(text):
    return {m.group(1).strip() for m in CRON_DECL.finditer(text)}


def findings(path, text):
    crons = declared(text)
    out = []
    for pattern in PATTERNS:
        for m in pattern.finditer(text):
            value = m.group(1).strip()
            if not CRON_SHAPE.match(value):
                continue
            line_no = text.count('\n', 0, m.start()) + 1
            line = text.split('\n')[line_no - 1]
            if line.lstrip().startswith('#'):
                continue  # a comment is not a condition, and the honest comment records the old cron
            if value not in crons:
                out.append((path, line_no, value, sorted(crons)))
    out.sort(key=lambda x: x[1])
    return out


def self_test():
    problems = []
    def run(name, body, expect):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'w.yml')
            open(p, 'w').write(body)
            got = findings(p, open(p).read())
            if (len(got) > 0) != expect:
                problems.append('%s: expected %s, got %r' % (name, 'a finding' if expect else 'clean', got))
    run('matching cron passes', """on:
  schedule:
    - cron: '37 10 * * *'
env:
  FULL: ${{ (github.event.schedule == '37 10 * * *') && '1' || '' }}
""", False)
    run('the 2026-12-27 drift is caught', """on:
  schedule:
    - cron: '37 10 * * *'
env:
  FULL: ${{ (github.event.schedule == '37 3 * * *') && '1' || '' }}
""", True)
    run('a shell comparison is caught too', """on:
  schedule:
    - cron: '37 10 * * *'
jobs:
  a:
    steps:
      - run: |
          if [ "${{ github.event.schedule }}" = "37 3 * * *" ]; then run=true; fi
""", True)
    run('a trimmed cron leaves the comparison dangling', """on:
  schedule:
    - cron: '37 */4 * * *'
jobs:
  a:
    steps:
      - if: github.event.schedule == '*/30 * * * *'
        run: echo hi
""", True)
    run('a comparison against an input is not a cron', """on:
  schedule:
    - cron: '37 10 * * *'
jobs:
  a:
    steps:
      - if: github.event.schedule != ''
        run: echo hi
""", False)
    if problems:
        for p in problems:
            print('SELFTEST FAIL: ' + p)
        return 1
    print('selftest: 5 of 5 - a matching cron passes, the 23 December drift and a shell comparison and a '
          'trimmed cron are each caught, and a comparison against an input is left alone')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    root = next((a for a in argv[1:] if not a.startswith('-')), '.')
    files = sorted(glob.glob(os.path.join(root, '.github', 'workflows', '*.yml')) +
                   glob.glob(os.path.join(root, '.github', 'workflows', '*.yaml')))
    if not files:
        print('COULD-NOT-RUN: no workflow files under %s, so nothing here is a green' % root)
        return 3
    all_findings = []
    for f in files:
        try:
            text = open(f, encoding='utf-8', errors='replace').read()
        except OSError as e:
            print('COULD-NOT-RUN: %s could not be read (%s), so nothing here is a green' % (f, e))
            return 3
        all_findings.extend(findings(f, text))
    if all_findings:
        for path, line, value, crons in all_findings:
            print('SCHEDULE NAME: %s:%d compares github.event.schedule against %r, which this file does not '
                  'declare. Declared here: %s' % (os.path.basename(path), line, value,
                                                  ', '.join(repr(c) for c in crons) or 'none'))
        print('FAIL: %d comparison(s) name a cron the same file does not schedule. A condition on a cron '
              'nobody declared never fires, and it fails silently in the direction of "nothing to do".'
              % len(all_findings))
        return 1
    print('OK: every comparison against github.event.schedule names a cron declared in the same file '
          '(%d workflow files read)' % len(files))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
