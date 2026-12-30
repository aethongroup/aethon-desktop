#!/usr/bin/env python3
"""Find invocations that cannot see the exit code of the guard they run.

A guard that answers correctly and an invocation that discards the answer look the same in a green run. The
four shapes, all outside the guard's own file:
  PIPE        `<guard> ... | tee/head/tail` with no PIPESTATUS read on the following lines
  OR-TRUE     `<guard> ... || true`
  DROPPED     `X=$(<guard> ...)` with no `$?` / `${PIPESTATUS[0]}` read on the following lines
  BACKGROUND  `<guard> ... &`

usage: invocation-scan.py <file>...   -> "<file>:<line>\t<shape>\t<text>"
"""
import re
import sys

GUARDS = r'(guard-published|assert-live-version|deploy-readback|ask-router-deploy|emulator-provenance-gate|cleanup-created-release|deploy-version-has-release|gate-exit|provenance-step|publish-release-asset)'
# COMMAND POSITION, NOT ANYWHERE IN THE LINE. The first version matched the guard's name inside a gh api URL
# path, inside an echo sentence and inside a test fixture string - eight candidates, eight false positives when
# read. A guard is invoked when its path sits where a command starts: the start of the line, or after ; | && ||.
# AND IT HAS TO BE RUN, NOT MENTIONED: `wc -c < /tmp/guard/publish-release-asset.sh` names the file to measure
# it, it does not execute it. A call is a call only when an interpreter is named or the path opens the command.
COMMAND_POS = re.compile(rf'(^|;|\||&&|\|\||\$\(|\bthen\b|\bdo\b)\s*(bash|sh|node|python3)\s+[^\n]*?{GUARDS}[^\n]*\.sh|^\s*{GUARDS}[^\n]*\.sh\b')


def main():
    for path in sys.argv[1:]:
        try:
            lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
        except OSError as e:
            print(f"{path}\tUNREADABLE\t{e}")
            continue
        for i, line in enumerate(lines):
            # A NAME INSIDE QUOTES IS TEXT, NOT A CALL. grep -q 'gate-exit.sh' and echo "... gate-exit.sh ..." both
            # matched the command-position rule because the quote follows a |. Strip single-quoted spans first.
            stripped = re.sub(r"'[^']*'", "''", line)
            # A URL THAT NAMES A FILE IS NOT A CALL EITHER: gh api .../contents/tools/release/x.sh?ref=main reads
            # the file's size, and the path in it matched twice before this rule.
            if re.search(r'contents/|gh api', stripped):
                continue
            stripped = re.sub(r'"[^"]*"', '""', stripped)
            if re.search(r'\b(grep|echo|printf)\b[^;]*$', stripped.split('gate-exit')[0] if 'gate-exit' in stripped else stripped):
                continue
            if line.strip().startswith('#') or not COMMAND_POS.search(stripped):
                continue
            # THE WHOLE LINE, NOT THE START OF IT: `OUT=$(...)` with `RC=$?` at the end of the same line is
            # correct, and a rule that only looks at the assignment flags it.
            same = stripped
            nxt = '\n'.join(lines[i + 1:i + 5])
            reads_code = bool(re.search(r'\$\?|PIPESTATUS', same) or re.search(r'\$\?|PIPESTATUS', nxt))
            shape = None
            if re.search(r'\|\s*(tee|head|tail|grep)\b', line) and 'PIPESTATUS' not in same and 'PIPESTATUS' not in nxt:
                shape = 'PIPE'
            elif re.search(r'\|\|\s*true\b', line):
                shape = 'OR-TRUE'
            elif re.search(r'=\s*\$\(', line) and not reads_code:
                shape = 'DROPPED'
            elif re.search(r'&\s*$', line):
                shape = 'BACKGROUND'
            if shape:
                print(f"{path}:{i + 1}\t{shape}\t{line.strip()[:120]}")


if __name__ == '__main__':
    main()
