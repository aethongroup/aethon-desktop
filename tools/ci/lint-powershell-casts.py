#!/usr/bin/env python3
"""Fail when a PowerShell command is handed the text of a cast instead of its value.

The shape, from run 48472791922's uia-press notice on 10 Dec:

    Set-Ev 'pressed' [string]$press.pressed

printed `pressed=[string]@{...}.pressed`. In PowerShell a cast written without its own parentheses is
not a cast in argument position: the command receives the word `[string]`, the object's own text and
the member name as separate literal arguments. The value was in there and the reader saw an expression
where a value belonged. The lane had already fixed this shape once, and the fix for it reintroduced it
at five call sites, which is why a scan is worth having beside the dynamic test.

The rule, narrow on purpose: a bareword command whose argument list carries `[Type]$something`
without that cast being parenthesised, on a line that is not a comment and not an assignment. That is
the shape that lies. `$x = [string]$y` is a real cast and is not a finding, and a comment that quotes
the bad shape (the guard in uia-press.ps1 does exactly that) is not a finding either.

Usage:
  python3 tools/ci/lint-powershell-casts.py              # report, exit 1 on findings
  python3 tools/ci/lint-powershell-casts.py --self-test  # prove it still catches a planted case
"""
import glob
import os
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

# A command word, then any quoted arguments, then an unparenthesised cast in argument position.
COMMAND = re.compile(r'(?<![\w.\-$])([A-Za-z][\w-]*(?:\.[A-Za-z][\w-]*)?)\s+(?:\'[^\']*\'\s+)?\[[A-Za-z][\w.\[\]]*\]\$')
ASSIGNMENT = re.compile(r'^\s*(?:\$[\w:]+\s*=|(?:local|script|global|private)\s+\$[\w:]+\s*=)')
SKIP_DIRS = {'.git', 'node_modules', 'bin', 'obj', 'artifacts', 'dist', 'build'}
# PowerShell keywords are not commands: `return [string]$v` is a statement whose argument is parsed as a
# cast, so it is correct code. Flagging it would make this lint a lint somebody switches off, and the
# first run over the Windows branch did exactly that - step-summary.ps1:50, which is right.
KEYWORDS = {
    'return', 'throw', 'exit', 'if', 'elseif', 'else', 'while', 'until', 'for', 'foreach', 'switch',
    'do', 'function', 'filter', 'param', 'try', 'catch', 'finally', 'trap', 'begin', 'process', 'end',
    'break', 'continue', 'class', 'enum', 'using', 'in',
}


def targets(root=ROOT):
    out = []
    for path in glob.glob(os.path.join(root, '**', '*.ps1'), recursive=True):
        parts = set(os.path.relpath(path, root).split(os.sep)[:-1])
        if parts & SKIP_DIRS:
            continue
        out.append(path)
    return sorted(out)


def findings(paths):
    bad = []
    for path in paths:
        try:
            with open(path, encoding='utf-8', errors='replace') as fh:
                lines = fh.read().splitlines()
        except OSError:
            continue
        for n, line in enumerate(lines, 1):
            stripped = line.strip()
            if not stripped or stripped.startswith('#'):
                continue
            # A comment after code is still code up to the '#'. Take the code half only.
            code = line.split('#', 1)[0]
            if ASSIGNMENT.match(code):
                continue
            m = COMMAND.search(code)
            if m and m.group(1).lower() not in KEYWORDS:
                bad.append((path, n, m.group(1), code.strip()))
    return bad


def _rel(p):
    try:
        return os.path.relpath(p, ROOT)
    except ValueError:
        return p


def self_test():
    """A planted fault, and the three lines that look like one and are not."""
    d = tempfile.mkdtemp()
    planted = {
        'bad-unparenthesised.ps1': "Set-Ev 'pressed' [string]$press.pressed\n",
        'bad-write-output.ps1': "Write-Output [string]$value\n",
        'ok-parenthesised.ps1': "Set-Ev 'pressed' ([string]$press.pressed)\n",
        'ok-assignment.ps1': "$s = [string]$value\nSet-Ev 'x' ($s)\n",
        'ok-comment.ps1': "# Set-Ev 'x' [string]$o.p is the shape this lint refuses\nSet-Ev 'x' 'a value'\n",
        'ok-keyword.ps1': 'return [string]$v\n',
    }
    for name, body in planted.items():
        with open(os.path.join(d, name), 'w', encoding='utf-8') as fh:
            fh.write(body)
    found = {os.path.basename(p) for p, _, _, _ in findings(sorted(glob.glob(os.path.join(d, '*.ps1'))))}
    want = {'bad-unparenthesised.ps1', 'bad-write-output.ps1'}
    missing = want - found
    extra = found - want
    if missing:
        print(f'self-test FAILED: the planted fault in {sorted(missing)} was not caught')
        return 1
    if extra:
        print(f'self-test FAILED: {sorted(extra)} flagged, and it is not the shape this rule refuses')
        return 1
    print('selftest passed: an unparenthesised cast in a command is caught, and a parenthesised one, an '
          'assignment and a comment quoting the bad shape are not')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    paths = targets()
    bad = findings(paths)
    print(f'powershell-casts: {len(paths)} script(s) read, {len(bad)} finding(s) in '
          f'{len({p for p, _, _, _ in bad})} file(s)')
    for path, n, cmd, line in bad:
        print(f'  {_rel(path)}:{n}  {cmd}  {line}')
    if bad:
        print('FAIL: a command is handed the text of a cast instead of its value.')
        print('      Parenthesise the cast: Set-Ev \'x\' ([string]$o.p), not Set-Ev \'x\' [string]$o.p.')
        return 1
    print('PASS: every cast in a command argument carries its own parentheses')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
