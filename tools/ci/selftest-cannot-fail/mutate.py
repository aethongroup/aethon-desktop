#!/usr/bin/env python3
"""Plant one mutation in a shell script's SUBJECT, never in its self-test.

The self-test function body is excluded: mutating a stub inside the test proves nothing about the code the
test judges. (The first `return 0` in feed-dirty.sh is in the self-test's own gh stub.)

usage: mutate.py <file> <pattern> <replacement> <out>
exit 0 = a mutation was written, 1 = the pattern did not occur outside the self-test, 2 = bad arguments
"""
import re
import sys


def excluded(lines):
    ex = set()
    for i, line in enumerate(lines):
        if re.match(r'^self_?test\s*\(\)', line):
            depth = 0
            started = False
            for j in range(i, len(lines)):
                depth += lines[j].count('{') - lines[j].count('}')
                if '{' in lines[j]:
                    started = True
                ex.add(j)
                if started and depth <= 0:
                    break
            break
    return ex


def main():
    if len(sys.argv) != 5:
        print(__doc__, file=sys.stderr)
        return 2
    path, pattern, repl, out = sys.argv[1:5]
    lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
    ex = excluded(lines)
    rx = re.compile(pattern)
    for i, line in enumerate(lines):
        if i in ex:
            continue
        if rx.search(line):
            lines[i] = rx.sub(repl, line, count=1)
            open(out, 'w', encoding='utf-8').write('\n'.join(lines))
            return 0
    return 1


if __name__ == '__main__':
    sys.exit(main())
