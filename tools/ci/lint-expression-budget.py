#!/usr/bin/env python3
"""lint-expression-budget.py - a run block that carries an expression has a size limit, and going over it
stops the whole workflow from loading.

Why. On 15 December 2026 lucid-build-mac.yml stopped loading. Every push created a run with zero jobs and
no duration, and the only place the reason appeared was the run's own annotations:

    Invalid workflow file: .github/workflows/lucid-build-mac.yml#L1
    (Line: 130, Col: 14): Exceeded max expression length 21000

Line 130 was `run: |`. GitHub templates a run block that contains `${{ ... }}` before it runs it, and the
template has a hard limit of 21000 characters. The script had grown to 23,187 characters across 242 lines,
so the leg had not been building anything - and nothing said so: a zero-job failure reads like a queue
problem, and YAML parsers accept the file, so `actionlint`, PyYAML and a reader all passed it.

The fix in the workflow is to pass inputs in through `env:` and reference them as shell variables, so the
block carries no expression and its length stops mattering. This lint is the part that keeps it fixed: a
block that grows past the limit again is refused here, in a run that takes a second, instead of in a
zero-job red that nobody can read.

The rule: a `run:`/`script:` block scalar whose content contains `${{` must stay under 21000 characters.
Above 18000 it is reported as a note, because a block that is close will cross on the next edit.

usage: python3 tools/ci/lint-expression-budget.py [--self-test]
exit: 0 clean, 1 findings, 3 could not run.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WF = os.path.join(ROOT, '.github', 'workflows')

LIMIT = 21000
NOTE_AT = 18000
# A step may write `run: |` on its own line or `- run: |` on the step's line, and both are common in
# this repo; a pattern that knew only the first found one offender in a fleet where the second spelling
# is everywhere. The self-test caught that, which is why it exists.
BLOCK = re.compile(r'^(\s*)(?:-\s+)?(run|script):\s*[|>][+-]?\s*$')


def blocks(text):
    """[(line number, character count, carries an expression)] for every block scalar in a workflow."""
    lines = text.split('\n')
    out = []
    i = 0
    while i < len(lines):
        m = BLOCK.match(lines[i])
        if not m:
            i += 1
            continue
        # The body is indented past the KEY, not past the dash, so the indent comes from where `run:` sits.
        indent = lines[i].index(m.group(2) + ':')
        body = []
        j = i + 1
        while j < len(lines) and (lines[j].strip() == '' or len(lines[j]) - len(lines[j].lstrip()) > indent):
            body.append(lines[j])
            j += 1
        joined = '\n'.join(body)
        out.append((i + 1, len(joined) + 1, '${{' in joined))
        i = j
    return out


def findings(text):
    """[(line, chars)] for blocks that will stop the workflow loading."""
    return [(ln, n) for ln, n, expr in blocks(text) if expr and n > LIMIT]


def notes(text):
    """[(line, chars)] for templated blocks that are close to the limit."""
    return [(ln, n) for ln, n, expr in blocks(text) if expr and NOTE_AT < n <= LIMIT]


def scan(wf_dir):
    found, near = [], []
    for f in sorted(os.listdir(wf_dir)):
        if not f.endswith(('.yml', '.yaml')):
            continue
        try:
            text = open(os.path.join(wf_dir, f), errors='replace').read()
        except OSError:
            continue
        for ln, n in findings(text):
            found.append((f, ln, n))
        for ln, n in notes(text):
            near.append((f, ln, n))
    return found, near


def self_test():
    ok = True

    def case(name, text, want_find, want_note):
        nonlocal ok
        got_find = findings(text)
        got_note = notes(text)
        good = (bool(got_find) == want_find) and (bool(got_note) == want_note)
        print(('PASS' if good else 'FAIL') + ': ' + name +
              ('' if good else ' (findings=%r notes=%r)' % (got_find, got_note)))
        ok = ok and good

    head = 'name: x\non: {workflow_dispatch: {}}\njobs:\n  a:\n    steps:\n      - run: |\n'

    def block(chars, expr):
        """A workflow whose one run block is `chars` characters long, exactly."""
        line = '          echo ' + ('x' * 60) + '\n'
        tail = '          echo "${{ inputs.tag }}"\n' if expr else '          echo plain\n'
        n = max(0, chars - len(tail))
        filler = line * (n // len(line)) + '          #' + 'y' * (n % len(line) - 1) + '\n'
        return head + filler + tail

    case('a templated block over the limit is refused', block(22000, True), True, False)
    case('a templated block at the limit is not refused', block(20000, True), False, True)
    case('a long block with no expression is fine', block(26000, False), False, False)
    case('a small templated block is quiet', block(2000, True), False, False)

    # The real offender, as it was on 15 December: 23187 characters, 7 expressions, 242 lines.
    case('the block that broke lucid-build-mac', block(23187, True), True, False)
    print('RESULT: %s' % ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


def main():
    # AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
    # --self-test quietly ran its live check for --selftest, the spelling used elsewhere in the tree: a
    # misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and
    # any other argument that starts with -- stops the script by name. A positional argument is left alone.
    _unknown = [a for a in sys.argv[1:] if a.startswith('--') and a not in ('--self-test', '--selftest')]
    if _unknown:
        print(f'REFUSED: this script does not take {_unknown[0]!r}. It accepts --self-test (or --selftest), and nothing else.')
        sys.exit(2)
    if '--self-test' in sys.argv or '--selftest' in sys.argv:
        return self_test()
    if not os.path.isdir(WF):
        print('COULD-NOT-RUN: %s is not there, so no workflow was read' % WF)
        return 3
    found, near = scan(WF)
    for f, ln, n in near:
        print('note: %s:%d carries an expression and is %d characters, and the limit is %d - the next edit '
              'may cross it. Move the inputs into env: and reference them as shell variables.' % (f, ln, n, LIMIT))
    if found:
        print('FAIL: %d run block(s) carry an expression and are over %d characters, so GitHub will refuse to '
              'load the workflow and every push will show a run with zero jobs:' % (len(found), LIMIT))
        for f, ln, n in found:
            print('  %s:%d is %d characters' % (f, ln, n))
        print('  Pass the values in through env: and use "$VAR" in the script. The limit is on the templated '
              'block, so a block with no expression has no limit.')
        return 1
    files = [f for f in sorted(os.listdir(WF)) if f.endswith(('.yml', '.yaml'))]
    templated = sum(1 for f in files
                    for _, _, expr in blocks(open(os.path.join(WF, f), errors='replace').read()) if expr)
    print('scanned %d workflow file(s); %d run block(s) carry an expression' % (len(files), templated))
    print('PASS: every run block that carries an expression is under %d characters' % LIMIT)
    return 0


if __name__ == '__main__':
    sys.exit(main())
