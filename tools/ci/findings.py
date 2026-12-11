#!/usr/bin/env python3
"""The one shape for a gate's finding, and the one reader of it.

A finding has two readers: a person scanning a job's log, and gate-vs-base deciding whether a defect is
this push's or the base's. On 2026-12-11 those two had drifted apart - nine of the twenty-two gates that
run through gate-vs-base printed a finding it could not parse, so a defect the base already had could
never be called pre-existing and those gates were red on every push until it was fixed. None of the nine
was hiding information; a word sat in front of the path, or the line number was missing or in prose at the
end. That was enough.

The shape, in one line:

    path/to/file.sh:123  objection

  * the path is relative to the repository root, so two runs on two trees compare;
  * the line is a real line wherever one exists. For a finding that is genuinely about a file as a whole
    the line is 0 and the objection says the position is unknown. Zero is the honest token: it parses as
    a number, nobody mistakes it for line one, and it cannot be quietly filled in with a guess later;
  * a gate that cannot name a position prints 0 and says so. Inventing a line to satisfy this parser is
    the one thing this module exists to prevent.

The rule travels with the format: the same shape is printed by the gates, read here by parse(), and read
by gate-vs-base, so a gate cannot invent a shape its attributor does not read. tools/ci/findings.mjs is
the same shape for the JavaScript gates, and tools/ci/lint-finding-shape.py runs every gate's planted
fault through parse() so the list of unreadable gates cannot grow again.

Usage, from a gate:

    import findings
    findings.emit('tools/ci/x.sh', 12, 'a fixed bound of forty is below the maximum the API allows')
    findings.emit('package.json', None, 'no longer carries the address', )   # prints package.json:0 ...
"""
import re
import sys

# The shape gate-vs-base reads. A gate's finding is a repository path with a known extension, a line
# number, then a separator and the objection. The line number is dropped from the identity a comparison
# uses, so a defect that only moved lines stays the same defect.
SHAPE = re.compile(r'^[ \t]*(?:\d+[ \t]+)?([A-Za-z0-9_.\-/]+\.(?:sh|bash|py|mjs|js|yml|yaml|json|md|txt))'
                   r':(\d+)(?::|[ \t]{1,4})(.+)$')

WHOLE_FILE_NOTE = '(no line: this finding is about the whole file)'


def line_of(text, index):
    """The 1-based line number of a character offset, for a gate that matched a pattern in text."""
    return text.count('\n', 0, max(0, index)) + 1


def format_finding(path, line, objection):
    """The finding as one line, in the shape parse() and gate-vs-base read."""
    where = 0 if line in (None, '', 0) else int(line)
    text = ' '.join(str(objection).split())
    if where == 0:
        text = '%s %s' % (text, WHOLE_FILE_NOTE)
    return '%s:%d  %s' % (path, where, text)


def emit(path, line, objection, stream=None):
    """Print one finding in the shape every reader of these gates expects."""
    print(format_finding(path, line, objection), file=stream or sys.stdout)


def parse(text):
    """Every finding in text, as (path, line, objection). The identity a comparison uses is path+objection."""
    out = []
    for raw in str(text).splitlines():
        m = SHAPE.match(raw)
        if m:
            out.append((m.group(1), int(m.group(2)), ' '.join(m.group(3).split())))
    return out


def identity(path, objection):
    """What makes two findings the same finding: the file and the objection, not the line."""
    return (path, ' '.join(str(objection).split()))


def self_test():
    """The shape in both directions, including the two ways a gate used to miss it."""
    bad = 0
    cases = [
        ('a plain finding parses', 'tools/ci/x.sh:12  a fixed bound of forty is below the maximum the API allows', True),
        ('a colon separator still parses', 'tools/ci/x.sh:12: a bound is fixed', True),
        ('a whole-file finding parses as line 0', 'package.json:0  the address is gone (no line)', True),
        ('a word in front of the path does not parse', '  NEW tools/ci/x.sh:12  a bound is fixed', False),
        ('a finding with no line does not parse', 'tools/ci/x.sh: a bound is fixed', False),
        ('a count where the line belongs does not parse', 'app/index.html: 3 references to a domain', False),
    ]
    for name, line, want in cases:
        got = bool(SHAPE.match(line))
        if got != want:
            print('SELF-TEST FAIL: %s - wanted %s' % (name, 'a finding' if want else 'no finding'))
            bad += 1
    emitted = format_finding('tools/ci/x.sh', 12, 'a fixed bound of forty  is below\nthe maximum the API allows')
    if parse(emitted) != [('tools/ci/x.sh', 12, 'a fixed bound of forty is below the maximum the API allows')]:
        print('SELF-TEST FAIL: emit and parse do not agree: %r' % emitted)
        bad += 1
    whole = format_finding('package.json', None, 'the address is gone')
    got = parse(whole)
    if not got or got[0][1] != 0 or WHOLE_FILE_NOTE not in got[0][2]:
        print('SELF-TEST FAIL: a whole-file finding must print line 0 and say the position is unknown: %r'
              % whole)
        bad += 1
    if bad:
        print('SELF-TEST FAIL: %d case(s) wrong' % bad)
        return 1
    print('SELF-TEST PASS: a plain finding and a colon separator parse, a whole-file finding prints line 0 '
          'and says the position is unknown, a word before the path is still refused, a missing line is '
          'refused, and emit and parse agree in both directions')
    return 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    print(__doc__)
    sys.exit(0)
