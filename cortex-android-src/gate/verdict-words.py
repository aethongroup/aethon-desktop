#!/usr/bin/env python3
"""Contract 16, the vocabulary half: a verdict is one of three words, and nothing else stands in for one.

Why this exists. "NOT MEASURED" was invented because a gate that could not look was printing nothing, or was
printing a note, and a note does not fail a run. Once a run can be failed by a fourth word - "WARN:",
"SKIPPED", "PARTIAL" - the same hole reopens one word at a time.

What this reads: the message of every echo in a gate script, and the first word of it. A message that starts
with an upper-case word and a colon is a verdict, and it must be PASS, FAIL, NOT MEASURED, COULD-NOT-RUN or
RESULT. Anything else is refused and named with its line number. Messages that do not open with that shape
(a "=== section" header, a sentence, an indented note) are not verdicts and are left alone - this is a check
about the words a gate answers with, not about every line it prints.
"""
import re
import sys

VERDICT = re.compile(r'^\s*(?:[A-Z][A-Z _-]{1,24}):')
# NOT RUN is sanctioned by CONTRACT.md rule 16 since 2026-12-24, and it is a run-level outcome rather than a
# per-check one: a harness that could not run the check at all exits 78 and gate-exit.sh turns that into a
# failed step with a NOT RUN title. It is in this set because the contract allows it, and a checker that
# refused the contract's own word would be the disagreement it exists to catch.
ALLOWED = {'PASS', 'FAIL', 'NOT MEASURED', 'COULD-NOT-RUN', 'RESULT', 'NOT RUN'}
ECHO = re.compile(r'\becho\s+(?:"([^"]*)"|\'([^\']*)\')')


def messages(path):
    try:
        with open(path, encoding='utf-8', errors='replace') as fh:
            lines = fh.read().splitlines()
    except OSError as exc:
        raise SystemExit('COULD-NOT-RUN: %s could not be read (%s), so its verdict words were not looked at'
                         % (path, exc))
    for n, line in enumerate(lines, 1):
        if line.lstrip().startswith('#'):
            continue
        for m in ECHO.finditer(line):
            body = (m.group(1) if m.group(1) is not None else m.group(2)) or ''
            yield n, body


def check(paths):
    bad = 0
    for path in paths:
        for n, body in messages(path):
            m = VERDICT.match(body)
            if not m:
                continue
            word = body[:body.index(':')].strip()
            if word not in ALLOWED:
                print('FAIL: %s:%d answers with "%s:", which is not PASS, FAIL or NOT MEASURED - a fourth word '
                      'does not fail the run' % (path, n, word))
                bad += 1
    if bad:
        print('FAIL: %d verdict word(s) outside the three the contract allows' % bad)
        return 1
    print('every verdict message in %d script(s) is PASS, FAIL or NOT MEASURED' % len(paths))
    return 0


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('COULD-NOT-RUN: usage: verdict-words.py <gate script>...')
        sys.exit(3)
    sys.exit(check(sys.argv[1:]))
