#!/usr/bin/env python3
"""Fail when a comparison's operand is a command substitution nobody proved non-empty.

The rule, in one line: assert the read is non-empty, then compare.

On 2026-12-09 the gates carried 158 comparisons of the shape
`[ "$(grep firstInstallTime before)" = "$(grep firstInstallTime after)" ]`. When the read failed -
package not installed, adb hiccup, empty file, missing manifest, unreadable jq output - both sides
came back empty, the test was true, and the step went green while proving nothing. The one-sided
version was just as bad in the other direction: `test "$(sha256sum work/main.js | cut -d' ' -f1)" =
"3f8d..."` told the reader "the payload is not the one the manifest names" when the truth was that
the file was never there.

What the fix looks like depends on the runner, and this check accepts both shapes:

  one shell per step (run: blocks) - read once into a variable, assert, compare:

    _got_main_js="$(sha256sum work/main.js | cut -d' ' -f1 || true)"
    [ -n "$_got_main_js" ] || { echo "FAIL: nothing was compared: work/main.js gave no hash"; exit 1; }
    test "$_got_main_js" = "3f8d..." || { echo "FAIL: payload main.js is not the verified one"; exit 1; }

  one process per line (an action's script: block, where a variable set on one line is gone on the
  next) - assert and compare, each line reading for itself:

    [ -n "$(cat ev/pkgcount.txt 2>/dev/null)" ] || { echo "FAIL: nothing was compared: ..."; exit 1; }
    [ "$(cat ev/pkgcount.txt 2>/dev/null)" = "1" ] || { echo "FAIL: ev/pkgcount.txt reads ..."; exit 1; }

So this check is narrow: a comparison - `[ ]`, `[[ ]]` or `test` - whose operand is a command
substitution is flagged unless the same block has already asserted that exact read non-empty with
`[ -n "$(...)" ]`. It does not flag assignments, `case`, arithmetic expressions, or comparisons of
variables that were captured and asserted earlier. Pipelines that end in a counter (`| wc -l`,
`| wc -w`, `| grep -c`) are not flagged either: those always print a number, so a failed read yields
0 and the comparison fails truthfully.

Usage:
  python3 tools/ci/lint-empty-verdict.py              # check the repo
  python3 tools/ci/lint-empty-verdict.py --self-test  # prove the check still catches a planted case
"""
import glob
import os
import re
import sys
import tempfile

OPS = ('==', '!=', '=', '-eq', '-ne', '-gt', '-ge', '-lt', '-le')
OPENER = re.compile(r'^[ \t]*(?:if |elif |while )?(test|\[\[|\[)[ \t]+')
ASSERT = re.compile(r'^[ \t]*(?:\[|test)[ \t]+-n[ \t]+"(?P<operand>\$\(.*?\))"')
BLOCK = re.compile(r'^(?P<ind>[ \t]*)(?:run|script):[ \t]*\|[-+]?[ \t]*$')

# A pipeline that ends in a counter always prints something: 0 when the read found nothing.
COUNTER = re.compile(r'\|\s*(?:wc\s+-[lw]|grep\s+-[a-zA-Z]*c\b)')
GREP_C = re.compile(r'^\s*"?\$\(\s*grep\s+-[a-zA-Z]*c\b')


def _split(line, start):
    """Index of the first top-level comparison operator at or after start, outside quotes."""
    i, n = start, len(line)
    in_s = in_d = False
    depth = 0
    while i < n:
        c = line[i]
        if in_s:
            in_s = c != "'"
            i += 1
            continue
        if in_d:
            if c == '\\':
                i += 2
                continue
            in_d = c != '"'
            i += 1
            continue
        if c == "'":
            in_s = True
            i += 1
            continue
        if c == '"':
            in_d = True
            i += 1
            continue
        if c == '$' and i + 1 < n and line[i + 1] == '(':
            depth += 1
            i += 2
            continue
        if c == ')' and depth:
            depth -= 1
            i += 1
            continue
        if depth == 0 and c in ' \t':
            for op in OPS:
                end = i + 1 + len(op)
                if line.startswith(op, i + 1) and end < n and line[end] in ' \t':
                    return i, op, end
        i += 1
    return None


def _close(line, start):
    """Index of the closing bracket at or after start, outside quotes; None for `test`."""
    i, n = start, len(line)
    in_s = in_d = False
    depth = 0
    while i < n:
        c = line[i]
        if in_s:
            in_s = c != "'"
            i += 1
            continue
        if in_d:
            if c == '\\':
                i += 2
                continue
            in_d = c != '"'
            i += 1
            continue
        if c == "'":
            in_s = True
            i += 1
            continue
        if c == '"':
            in_d = True
            i += 1
            continue
        if c == '$' and i + 1 < n and line[i + 1] == '(':
            depth += 1
            i += 2
            continue
        if c == ')' and depth:
            depth -= 1
            i += 1
            continue
        if depth == 0 and c == ']':
            return i
        i += 1
    return None


def operands(line):
    """The two operands of a comparison on this line, or None when the line is not one."""
    m = OPENER.match(line)
    if not m:
        return None
    start = m.end()
    split = _split(line, start)
    if not split:
        return None
    lhs_end, _op, op_end = split
    lhs = line[start:lhs_end].strip()
    if m.group(1) == 'test':
        rest = line[op_end:]
        cut = re.search(r'[ \t]*(\|\||&&|;|$)', rest)
        rhs = rest[:cut.start()] if cut else rest
    else:
        close = _close(line, op_end)
        rhs = line[op_end:close] if close is not None else line[op_end:]
    return lhs, rhs.strip()


def _norm(operand):
    return operand.strip().strip('"').strip()


def _is_bare_read(side):
    """True when this operand is a command substitution that can print nothing."""
    if '$(' not in side:
        return False
    if side.lstrip('"').startswith('$(( '):
        return False          # arithmetic expansion, not a read
    if COUNTER.search(side) or GREP_C.match(side):
        return False          # a counter always prints a number
    return True


def blocks(path):
    """Yield (start_line, [lines]) for every run:/script: block, and the rest of the file as one."""
    try:
        text = open(path, encoding='utf-8').read()
    except OSError:
        return
    lines = text.split('\n')
    out = []
    outside = []
    i = 0
    while i < len(lines):
        m = BLOCK.match(lines[i])
        if not m:
            outside.append((i + 1, lines[i]))
            i += 1
            continue
        ind = len(m.group('ind'))
        body = []
        j = i + 1
        while j < len(lines):
            line = lines[j]
            if line.strip() == '':
                body.append((j + 1, line))
                j += 1
                continue
            if len(line) - len(line.lstrip()) <= ind:
                break
            body.append((j + 1, line))
            j += 1
        out.append((i + 1, body))
        i = j
    if outside:
        out.append((0, outside))
    return out


def findings(paths):
    out = []
    for path in paths:
        for _start, body in blocks(path) or []:
            asserted = set()
            for n, line in body:
                m = ASSERT.match(line)
                if m:
                    asserted.add(_norm(m.group('operand')))
                    continue
                if '$(' not in line:
                    continue
                got = operands(line)
                if not got:
                    continue
                for side in got:
                    if _is_bare_read(side) and _norm(side) not in asserted:
                        out.append((path, n, side.strip(), line.strip()))
                        break
    return out


def targets():
    return sorted(
        glob.glob('.github/workflows/*.yml')
        + glob.glob('.github/actions/*/action.yml')
        + glob.glob('tools/release/**/*.sh', recursive=True)
    )


def self_test():
    """Plant the shape and prove it is caught, so this check cannot quietly stop working."""
    planted = (
        'jobs:\n  x:\n    steps:\n      - run: |\n'
        '          test "$(sha256sum work/main.js | cut -d\' \' -f1)" = "3f8d22ad" || exit 1\n'
        '          [ "$(grep firstInstallTime a.txt)" = "$(grep firstInstallTime b.txt)" ]\n'
        '          [ "$(ls out | wc -l)" = "3" ]\n'
        '          test "$_got_main_js" = "3f8d22ad" || exit 1\n'
        '          [ "$X" = "$(cat ev/pkgcount.txt)" ]\n'
        '          [[ "$(jq -r .version m.json)" == "1.0.0" ]]\n'
        '          [ -n "$(grep -c x f)" ]\n'
        '          [ $(( $(date +%s) - started )) -ge "$TIMEOUT" ]\n'
        '          test "$N" = "$(ls out | grep -vc \'^SHA256SUMS.txt$\')" || exit 1\n'
        '          [ -n "$(cat ev/asserted.txt 2>/dev/null)" ] || exit 1\n'
        '          [ "$(cat ev/asserted.txt 2>/dev/null)" = "1" ] || exit 1\n'
        '          [ -n "$(cat ev/other.txt 2>/dev/null)" ] || exit 1\n'
        '          [ "$(cat ev/not-asserted.txt 2>/dev/null)" = "1" ] || exit 1\n'
    )
    with tempfile.NamedTemporaryFile('w', suffix='.yml', delete=False) as fh:
        fh.write(planted)
        path = fh.name
    try:
        found = findings([path])
    finally:
        os.unlink(path)
    lines = {n for _, n, _, _ in found}
    problems = []
    # The planted block is four lines of header before the first comparison.
    if 5 not in lines:
        problems.append('a hash compared against a literal was not caught (line 5)')
    if 6 not in lines:
        problems.append('two reads compared against each other were not caught (line 6)')
    if 7 in lines:
        problems.append('a counter pipeline was flagged (line 7) - wc -l always prints a number')
    if 8 in lines:
        problems.append('the captured-value idiom was flagged (line 8) - that is one of the fixes')
    if 9 not in lines:
        problems.append('a read on the right-hand side was not caught (line 9)')
    if 10 not in lines:
        problems.append('a [[ ]] comparison was not caught (line 10)')
    if 11 in lines:
        problems.append('grep -c was flagged (line 11) - it always prints a count')
    if 12 in lines:
        problems.append('an arithmetic expansion was flagged (line 12)')
    if 13 in lines:
        problems.append('grep -vc was flagged (line 13) - it always prints a count')
    if 15 in lines:
        problems.append('an assert-then-compare pair was flagged (line 15) - that is the fix the '
                        'line-splitting runner needs')
    if 17 not in lines:
        problems.append('a comparison of a read that was never asserted was not caught (line 17)')
    if problems:
        print('FAIL: the empty-verdict check no longer works:')
        for p in problems:
            print('  ' + p)
        return 1
    print('PASS: the check still catches an unasserted read on either side and in both bracket '
          'forms, still ignores counters, arithmetic and the captured-value idiom, and still '
          'accepts the assert-then-compare pair')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    bad = findings(targets())
    if bad:
        print(f'FAIL: {len(bad)} comparison(s) can be decided by an empty read.')
        print('      Assert the read is non-empty in its own statement, with its own message, and')
        print('      only then compare. A comparison that two empty reads can make true proves')
        print('      nothing while the step goes green.')
        for path, n, side, line in bad:
            print(f'  {path}:{n}  {side}')
            print(f'      {line}')
        return 1
    print('PASS: every comparison with a command substitution for an operand is preceded by a '
          'non-empty assertion of that same read')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
