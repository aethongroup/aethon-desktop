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
SHAPE = re.compile(r'^[ \t]*(?:\d+[ \t]+)?([A-Za-z0-9_.\-/]+\.(?:sh|bash|py|mjs|js|yml|yaml|json|md|txt|html|css|svg|xml|toml))'
                   r':(\d+)(?::|[ \t]{1,4})(.+)$')

WHOLE_FILE_NOTE = '(no line: this finding is about the whole file)'


def line_of(text, index):
    """The 1-based line number of a character offset, for a gate that matched a pattern in text."""
    return text.count('\n', 0, max(0, index)) + 1


def format_finding(path, line, objection):
    """The finding as one line, in the shape parse() and gate-vs-base read."""
    where = 0 if line in (None, '', 0) else int(line)
    text = ' '.join(str(objection).split())
    # The note goes first, not last: a reader scanning for path:line met the zero before they met the
    # sentence that explains it, and a zero at the end of a line reads as a line number somebody got
    # wrong. The machine token is unchanged - still path:0, still parsed as line 0 - so a grep for
    # path:line still finds the finding, and the first words now say why the number is zero.
    if where == 0:
        text = '%s %s' % (WHOLE_FILE_NOTE, text)
    return '%s:%d  %s' % (path, where, text)


def emit(path, line, objection, stream=None):
    """Print one finding in the shape every reader of these gates expects."""
    print(format_finding(path, line, objection), file=stream or sys.stdout)


def strip_whole_file_note(objection):
    """The objection with the whole-file note removed from either end.

    The note is the format's, not the finding's. It moved from the end of the line to the front on
    2026-12-16, and gate-vs-base compares a base tree's log against this tree's: if the note counted as
    part of the objection, every whole-file finding would read as new on the one push that moved it, and
    a defect the base already had would be called this push's. Stripping it on both sides keeps the
    identity the same finding on either side of that change.
    """
    text = ' '.join(str(objection).split())
    while text.startswith(WHOLE_FILE_NOTE):
        text = text[len(WHOLE_FILE_NOTE):].strip()
    while text.endswith(WHOLE_FILE_NOTE):
        text = text[:-len(WHOLE_FILE_NOTE)].strip()
    return text


def parse(text):
    """Every finding in text, as (path, line, objection). The identity a comparison uses is path+objection."""
    out = []
    for raw in str(text).splitlines():
        m = SHAPE.match(raw)
        if m:
            out.append((m.group(1), int(m.group(2)), strip_whole_file_note(m.group(3))))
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
    if not whole.startswith('package.json:0  ' + WHOLE_FILE_NOTE):
        print('SELF-TEST FAIL: a whole-file finding must print line 0 and say the position is unknown '
              'before the objection, so the reader meets the reason before the zero: %r' % whole)
        bad += 1
    got = parse(whole)
    if not got or got[0][1] != 0 or got[0][2] != 'the address is gone':
        print('SELF-TEST FAIL: a whole-file finding must parse as line 0 with the note stripped from '
              'the objection: %r' % (got,))
        bad += 1
    # The planted case for the day the note moved. gate-vs-base compares a base tree's log, written by
    # the old format, against this tree's, and a finding is identified by its file and objection: if the
    # note counted as part of the objection, every whole-file finding would read as new on this push and
    # a defect the base already had would be called this push's. Both spellings must be one identity.
    old_format = 'package.json:0  the address is gone %s' % WHOLE_FILE_NOTE
    old_got, new_got = parse(old_format), parse(whole)
    if not old_got or not new_got or identity(old_got[0][0], old_got[0][2]) != identity(new_got[0][0], new_got[0][2]):
        print('SELF-TEST FAIL: the note moved to the front of the line and the same finding now reads as '
              'two: old %r vs new %r' % (old_got, new_got))
        bad += 1
    if bad:
        print('SELF-TEST FAIL: %d case(s) wrong' % bad)
        return 1
    print('SELF-TEST PASS: a plain finding and a colon separator parse, a whole-file finding prints line 0 '
          'with the note in front of the objection, the note is stripped so the old and new spellings are '
          'one identity, a word before the path is still refused, a missing line is refused, and emit and '
          'parse agree in both directions')
    return 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    print(__doc__)
    sys.exit(0)
