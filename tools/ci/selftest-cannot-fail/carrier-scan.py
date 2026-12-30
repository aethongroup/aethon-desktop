#!/usr/bin/env python3
"""Find self-tests that never run the script, only its functions.

THE SHAPE. A self-test whose cases call an internal function and check its return code proves the function
refuses. It does not prove the script exits non-zero when it refuses: the function that carries the verdict out
(`fail() { echo "FAIL: $*"; exit 1; }`) can be broken and every case still passes. Measured 2026-12-30 on
tools/release/emulator-provenance-gate.sh: the self-test calls judge_log directly, and changing fail()'s
`exit 1` to `exit 0` left it green - the script would print FAIL and exit 0.

THE TEST. Does the self-test block ever execute the script itself - `"$0"`, `bash "$0"`, `"$SCRIPT"`? If not,
the carrier is untested and the file is a candidate, not a finding: it still has to be proved by planting.

usage: carrier-scan.py <file>...   -> "<file>\tCARRIER-UNTESTED|RUNS-SCRIPT\t<evidence>"
"""
import re
import sys

RUNS = re.compile(r'(bash|sh|exec)\s+"?\$0"?|"\$0"\s+--|\$0\s+"?\$')
OPENERS = [re.compile(r'^if\s+.*--self-test'), re.compile(r'^if\s+\[.*SELF'),
           re.compile(r'^self_?test\s*\(\)'), re.compile(r'^if\s*\[\s*"\$\{SELF')]


def span(lines):
    for i, line in enumerate(lines):
        if any(o.match(line) for o in OPENERS):
            depth = 0
            for j in range(i, len(lines)):
                if re.match(r'^\s*(if|case)\b', lines[j]) or lines[j].rstrip().endswith('{'):
                    depth += 1
                if re.match(r'^\s*(fi|esac)\b', lines[j]) or re.match(r'^\}', lines[j]):
                    depth -= 1
                    if depth <= 0:
                        return (i, j)
            return (i, len(lines) - 1)
    return None


def main():
    for path in sys.argv[1:]:
        try:
            lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
        except OSError as e:
            print(f"{path}\tUNREADABLE\t{e}")
            continue
        s = span(lines)
        if not s:
            print(f"{path}\tNO-SELF-TEST\tno self-test block found")
            continue
        body = lines[s[0]:s[1] + 1]
        hits = [f"{s[0] + n + 1}: {l.strip()[:80]}" for n, l in enumerate(body) if RUNS.search(l)]
        if hits:
            print(f"{path}\tRUNS-SCRIPT\t{hits[0]}")
        else:
            print(f"{path}\tCARRIER-UNTESTED\tthe self-test at lines {s[0] + 1}-{s[1] + 1} never executes the script")


if __name__ == '__main__':
    main()
