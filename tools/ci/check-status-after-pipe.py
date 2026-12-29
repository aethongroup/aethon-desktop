#!/usr/bin/env python3
"""A status read that comes from a pipeline is reading the LAST command's status, not the pipeline's.

WHY THIS EXISTS. On 2026-12-28 a sweep reported "28 release scripts read $? after a pipe, and the reading is tail status". Read by hand on
2026-12-29, all 34 files the loose rule matched read `$?` after a command with NO PIPE AT IT - the pipe was elsewhere in the file, which is
what the pattern had matched. The defect set was EMPTY. The lesson is not about shell: a measurement is only as good as its population, and
a count of the wrong population carries the authority of a number. So the population this file measures is exactly the defect - a status
read whose command is a pipeline - and it exists so nobody has to trust a reading of a diff again.

THE TWO SPELLINGS, both of which are the same defect:
  1. on one line:  cmd | grep x; rc=$?          the $? is grep's
  2. across lines:  cmd | grep x
                    rc=$?                        the $? is grep's
A pipeline inside a command substitution is NOT this defect when the substitution is an argument: in
`bash gate.sh --product "$(jq ... )"; rc=$?` the status read is gate.sh's, and the jq pipeline never reaches it. Only a TOP-LEVEL pipe
counts, which is why the substitution spans are stripped before the test.

WHAT IT DELIBERATELY DOES NOT FLAG, and why: a file that sets pipefail already gets the pipeline's own status, which is what its author
asked for. And a script that wants `grep -c`'s status on purpose (build-lucid-desktop-linux.sh, whose comment explains that grep -c exits 1
on no match and 2 on unreadable input, so pipefail would collapse two answers into one) reads a pipeline at top level - it is listed by
this tool and it is not a defect. Those two are told apart by the FILE saying which it means: a `no-status-after-pipe: deliberate` marker
on the line or the line above.

Usage: check-status-after-pipe.py [file ...]      (default: every .sh in the tree)
Exit:  0 nothing found; 1 findings (named with file and line); 3 a file could not be read, named.
"""
import os
import re
import sys

MARKER = 'no-status-after-pipe: deliberate'


def strip_substitutions(line):
    """Remove $( ... ) spans so only a TOP-LEVEL pipe remains visible."""
    out = []
    depth = 0
    i = 0
    while i < len(line):
        two = line[i:i + 2]
        if two == '$(':
            depth += 1
            i += 2
            continue
        if depth and line[i] == '(':
            depth += 1
        elif depth and line[i] == ')':
            depth -= 1
            i += 1
            continue
        if not depth:
            out.append(line[i])
        i += 1
    return ''.join(out)


def has_top_level_pipe(line):
    bare = strip_substitutions(line)
    # a single | that is not || and not inside a case pattern like a|b (those carry no spaces and no command)
    return re.search(r'(?<!\|)\|(?!\|)', bare) is not None


def findings(path, text):
    lines = text.split('\n')
    found = []
    for i, line in enumerate(lines):
        if MARKER in line:
            continue
        if i and MARKER in lines[i - 1]:
            continue
        stripped = line.strip()
        if stripped.startswith('#') or '$?' not in line:
            continue
        # spelling 1: a top-level pipe to the left of the $? on the same line
        left = line.split('$?', 1)[0]
        if has_top_level_pipe(left):
            found.append((i + 1, line.strip(), 'the pipeline is on this line, so this reads the last command in it'))
            continue
        # spelling 2: the previous command line is a pipeline and this line only reads its status
        if re.fullmatch(r'\s*(local\s+)?[A-Za-z_][A-Za-z0-9_]*=\$\?\s*;?\s*', line):
            j = i - 1
            while j >= 0 and (not lines[j].strip() or lines[j].strip().startswith('#')):
                j -= 1
            marked = j >= 0 and (MARKER in lines[j] or (j and MARKER in lines[j - 1]))
            if j >= 0 and has_top_level_pipe(lines[j]) and not lines[j].strip().startswith('#') and not marked:
                found.append((i + 1, line.strip(), 'the command above it is a pipeline (%s)' % lines[j].strip()[:70]))
    return found


def main(argv):
    if argv:
        files = argv
    else:
        files = []
        for root, _dirs, names in os.walk('.'):
            if '/.git' in root:
                continue
            for n in names:
                if n.endswith('.sh'):
                    files.append(os.path.join(root, n))
        files.sort()
    total = 0
    unreadable = 0
    for path in files:
        try:
            text = open(path, encoding='utf8', errors='strict').read()
        except Exception as e:  # noqa: BLE001 - any failure to read is the finding
            print('COULD-NOT-RUN: %s could not be read (%s), so whether it reads a pipeline\'s status was not measured' % (path, e))
            unreadable += 1
            continue
        if re.search(r'^\s*set\s+-[a-z]*o\s+pipefail|^\s*set\s+-o\s+pipefail|set\s+-euo\s+pipefail', text, re.M):
            continue  # pipefail is set: the pipeline's own status is what is read, which is the intent
        for line_no, line, why in findings(path, text):
            print('%s:%d: %s  -- %s' % (path, line_no, line, why))
            total += 1
    if unreadable:
        print('\n%d file(s) could not be read, so this run measured the rest and not them' % unreadable)
        return 3
    if total:
        print('\n%d status read(s) take a pipeline\'s last-command status' % total)
        return 1
    print('no status read in %d shell file(s) comes from a pipeline' % len(files))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
