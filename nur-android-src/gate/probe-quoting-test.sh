#!/usr/bin/env bash
# The probes in verse-continuity.sh are JavaScript carried inside shell double-quoted strings. That is one
# quote away from the shell ending the string early and running the rest of the JavaScript as commands.
#
# It happened on 2026-12-15 (run 49512993711): a comment I added inside the gap-detail object carried the words
# "not ready", the shell closed the string there, and verse continuity died with
#
#   nur-android-src/gate/verse-continuity.sh: line 286: again: ... command not found
#
# for both surahs - exit 3, COULD-NOT-RUN, a whole build's worth of emulator time spent on a quoting mistake in
# the instrument. bash -n does not catch it: the file is still valid shell, it just does something else.
#
# So this checks the invariant that keeps the probes whole: inside a probe's double-quoted payload there is no
# double quote at all. And it proves the check bites by planting exactly the break that happened.
#
#   bash nur-android-src/gate/probe-quoting-test.sh        exit 0 all cases pass, 1 a case did not
set -uo pipefail
HERE=$(dirname "${BASH_SOURCE[0]}")
TARGET="$HERE/verse-continuity.sh"
FAILS=0; CASES=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }

# <file> -> prints one line per stray double quote found inside a probe payload; empty means clean.
check() {
  python3 - "$1" <<'PY'
import re, sys
path = sys.argv[1]
lines = open(path, encoding='utf-8').read().splitlines()
inside = False
bad = []
for n, line in enumerate(lines, 1):
    if not inside and re.search(r'probe\s+"', line):
        inside = True
        # the opening line may already be closed on the same line (a one-line probe)
        if line.count('"') % 2 == 0:
            inside = False
        continue
    if inside:
        # The payload's own closing quote is not a fault: `})()") || { ... }` ends the string and starts the
        # shell that reads the result. Everything before that quote is payload, and must carry none.
        end = line.find('})()"')
        head = line if end < 0 else line[:end]
        if '"' in head:
            bad.append('%s:%d: %s' % (path, n, line.strip()[:120]))
        if end >= 0:
            inside = False
print('\n'.join(bad))
PY
}

# 1. the file as it is
CASES=$((CASES+1))
OUT=$(check "$TARGET")
if [ -z "$OUT" ]; then ok "no probe payload in verse-continuity.sh carries a double quote"; else bad "a probe payload carries a double quote, so the shell ends the string there:
$OUT"; fi

# 2. the file still parses as shell
CASES=$((CASES+1))
if bash -n "$TARGET" 2>/dev/null; then ok "verse-continuity.sh parses as shell"; else bad "verse-continuity.sh does not parse as shell"; fi

# 3. planted: the exact break from run 49512993711, inside a probe payload
CASES=$((CASES+1))
T=$(mktemp); trap 'rm -f "$T"' EXIT
python3 - "$TARGET" "$T" <<'PY'
import sys
src, dst = sys.argv[1], sys.argv[2]
lines = open(src, encoding='utf-8').read().splitlines(True)
out = []
planted = False
for line in lines:
    out.append(line)
    if not planted and 'primed:' in line:
        out.append("              /* a comment that says \"not ready\" the way the 15 Dec one did */\n")
        planted = True
open(dst, 'w', encoding='utf-8').write(''.join(out))
print('planted' if planted else 'NOT PLANTED')
PY
if bash -n "$T" 2>/dev/null; then :; else bad "the planted file did not parse as shell, so the case is not testing what it says"; fi
OUT=$(check "$T")
if [ -n "$OUT" ]; then ok "a double quote inside a probe payload is caught (the 15 Dec break)"; else bad "a double quote inside a probe payload was NOT caught - this check cannot see the fault it exists for"; fi

echo
if [ "$FAILS" != 0 ]; then echo "FAIL: $FAILS of $CASES case(s) did not behave as they say they do"; exit 1; fi
echo "PASS: $CASES case(s)"
