#!/usr/bin/env python3
"""A finding token in a log must not sit outside a marked source block.

    python3 tools/ci/lint-log-markers.py <log> [<log>...]
    python3 tools/ci/lint-log-markers.py --self-test

Measured 2026-12-21: a FORGE mac log carried its check's own source, unmarked, and the line
"FAIL: no i18n directory holding json packs anywhere in the built artifact" was read as a verdict by two
lanes. The check had passed - "PASS: 98 packs inside the artifact" was four lines below it.

The rule this enforces: a line carrying FAIL:, COULD-NOT-RUN:, PASS: or NOT MEASURED: is a result unless it
is inside a block between the banners print-source.sh writes, where every line is prefixed with "| ". The
prefix is what makes it unmistakable, so the block is recognised by its banner and by its lines.
"""
import sys

TOKENS = ('FAIL:', 'COULD-NOT-RUN:', 'PASS:', 'NOT MEASURED:')
BEGIN = '===== BEGIN PRINTED SOURCE'
END = '===== END PRINTED SOURCE'


def scan(lines):
    """(line number, line) for every finding token that sits outside a marked block."""
    out = []
    inside = False
    platform_group = False
    for i, raw in enumerate(lines, 1):
        line = raw.rstrip('\n')
        # GitHub echoes each step's own script inside a "##[group]Run ... ##[endgroup]" region. That echo is
        # the platform's, not the check's, and it is identifiable - so it is treated as marked. What this
        # checker is for is source a CHECK prints into its own output stream, which is what the FORGE log
        # did at 06:20:52 with nothing around it.
        if '##[group]Run' in line:
            platform_group = True
            continue
        if platform_group and '##[endgroup]' in line:
            platform_group = False
            continue
        if platform_group:
            continue
        # The banner only opens a block when it IS the banner. A planted line that merely contains the
        # banner's words is a finding like any other, so the test is the line's shape, not a substring.
        if line.startswith(BEGIN) and not any(t in line for t in TOKENS):
            inside = True
            continue
        if line.startswith(END):
            inside = False
            continue
        if inside:
            # Every line of a printed block carries the prefix, blank ones included. A line without it
            # ends the block: that is exactly the case where a reader loses track of where it stops.
            if line.startswith('|'):
                continue
            # A blank line carries no prefix, so it ends the block: print-source.sh prefixes blank lines
            # too, which is what makes an unprefixed blank a reliable signal that the block has stopped.
            inside = False
        for t in TOKENS:
            at = line.find(t)
            if at < 0:
                continue
            # A token inside a quote is code: print('FAIL: ...'), echo "PASS: ...". A token that stands on
            # its own is a result. That is the distinction the FORGE log needed - its source lines carried
            # the token in quotes, and its real results ("PASS: 98 packs inside the artifact") did not.
            if at > 0 and line[at - 1] in ('\'', '"'):
                out.append((i, line))
            break
    return out


def self_test():
    cases = [
        ('a bare result is not source', ['building', 'FAIL: the thing is wrong', 'done'], 0),
        ('a quoted token outside any block', ['  print(\'FAIL: no packs\')'], 1),
        ('a quoted token in a shell line', ['  echo "PASS: the pack set is complete"'], 1),
        ('a quoted token inside a marked block', [BEGIN + ': x', "| print('FAIL: this is source')", END + ': x'], 0),
        ('a finding on the banner line itself', [BEGIN + ': FAIL: banner', END + ': x'], 0),
        ('an unmarked blank-line gap', [BEGIN, '| a', '', "| print('FAIL: after a blank')", END], 1),
        ('a passing result', ['ok', 'PASS: fine'], 0),
    ]
    bad = 0
    for name, lines, want in cases:
        got = len(scan(lines))
        if got != want:
            print(f'FAIL: {name}: expected {want} finding(s), got {got}')
            bad += 1
        else:
            print(f'  ok  {name}: {got} finding(s)')
    print(f'self-test: {len(cases) - bad} of {len(cases)} cases behave')
    return 1 if bad else 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    logs = [a for a in argv[1:] if not a.startswith('-')]
    if not logs:
        print('usage: lint-log-markers.py <log> [...] | --self-test')
        return 2
    bad = 0
    for path in logs:
        try:
            with open(path, errors='replace') as fh:
                hits = scan(fh)
        except OSError as e:
            print(f'COULD-NOT-RUN: {path} could not be read ({e})')
            bad += 1
            continue
        for n, line in hits:
            print(f'{path}:{n}: a finding outside a marked block: {line[:120]}')
            bad += 1
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
