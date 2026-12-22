#!/usr/bin/env python3
"""A failure a phone can read.

A gate that exits non-zero and prints its reason into the log has told the log. The annotation is the only
part of a run that reaches a phone: on 2026-12-22, thirteen jobs of the hygiene sweep failed and every one of
their annotations said "Process completed with exit code 1". The sentences were all there in the logs -
"found 1 finding(s) this push introduced", "the pin is 4 commit(s) behind", "the site serves a different build
from the one this run deployed" - and none of them travelled.

So a gate calls this on its failure path and the sentence becomes the annotation:

    ::error title=lost-reason::97 file(s) gained a command whose failure is reported without its reason.

Two rules, both enforced here rather than remembered at each call site:

  * The message is REQUIRED. An annotation with no message is the defect this file exists to remove, so an
    empty one is refused with a non-zero exit and nothing emitted. A caller that has nothing to say cannot
    make a run look annotated.
  * The message is escaped the way the runner reads it: % -> %25 first, then \\r -> %0D and \\n -> %0A, in that
    order, or a message carrying a %0A of its own would be read as a line break.

From Python:

    from annotate import error
    error('lost-reason', 'the sentence the log already prints')

From shell, where the gate is not Python:

    python3 tools/ci/annotate.py lost-reason "the sentence the log already prints"

`--self-test` proves the refusal, the escaping and the exact line, and it asserts its own case count so that
deleting a case is a failure rather than a quieter green.
"""
import os
import sys

CASES = 0


def escape(message):
    """The runner's own escaping order: % first, then the line breaks it introduces."""
    return message.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')


def error(rule, message):
    """Emit one annotation carrying the reason. Refuses an empty message."""
    if not rule or not str(rule).strip():
        raise SystemExit('annotate: refusing to emit an annotation with no rule name - the title is what '
                         'tells a reader which gate spoke')
    if message is None or not str(message).strip():
        raise SystemExit('annotate: refusing to emit an annotation with no message - "Process completed with '
                         'exit code 1" is the defect this exists to remove, and an empty annotation is the '
                         'same sentence with a title on it')
    line = '::error title=%s::%s' % (str(rule).strip(), escape(str(message).strip()))
    print(line)
    return line


def self_test():
    global CASES
    bad = 0

    def case(name, ok, detail=''):
        global CASES
        CASES += 1
        print('  %-58s %s' % (name, 'ok' if ok else 'FAILED ' + detail))
        return 0 if ok else 1

    # 1. an ordinary message arrives verbatim, with the title naming the rule
    got = error('lost-reason', '97 file(s) gained one')
    bad += case('a message becomes an annotation with its rule in the title',
                got == '::error title=lost-reason::97 file(s) gained one', repr(got))

    # 2. a message with % and a newline is escaped, not split into two lines
    got = error('r', 'a 50% cut\nsecond line')
    bad += case('percent and newline are escaped, so one message stays one annotation',
                got == '::error title=r::a 50%25 cut%0Asecond line', repr(got))

    # 3. an empty message is refused, and nothing is emitted for it
    import io
    import contextlib
    buf = io.StringIO()
    refused = False
    with contextlib.redirect_stdout(buf):
        try:
            error('r', '   ')
        except SystemExit as e:
            refused = 'refusing to emit an annotation with no message' in str(e)
    bad += case('an empty message is refused and nothing is printed',
                refused and buf.getvalue() == '', 'refused=%r printed=%r' % (refused, buf.getvalue()))

    # 4. an empty rule name is refused too: an annotation with no title cannot say which gate spoke
    with contextlib.redirect_stdout(io.StringIO()):
        try:
            error('', 'x')
            refused = False
        except SystemExit as e:
            refused = 'no rule name' in str(e)
    bad += case('an empty rule name is refused', refused, repr(refused))

    # 5. the suite asserts its own size, so deleting a case is a failure and not a quieter green
    bad += case('the self-test asserts its own case count', CASES == 4, 'CASES=%d' % CASES)

    if bad:
        print('FAIL: %d of %d self-test cases did not behave' % (bad, CASES))
        return 1
    print('PASS: %d self-test cases - a message arrives, an empty one is refused, and the suite knows its size'
          % CASES)
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    args = [a for a in argv if a != '--']
    if len(args) < 2:
        print('usage: annotate.py <rule> <message>   |   annotate.py --self-test', file=sys.stderr)
        return 2
    error(args[0], ' '.join(args[1:]))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
