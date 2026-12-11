#!/usr/bin/env bash
# The count helper, taken out of gate.sh rather than copied, so this tests the code that runs.
#
# The defect it exists for: `N=$(grep -c . "$f" 2>/dev/null || true)` collapses "the file has no matching
# line" and "the file could not be read" into the same 0, and a row comparing that 0 then asserts
# something about the app when it is asserting something about a missing file. grep -c exits 1 on no
# match and 2 on an unreadable file, so the exit code is the difference - and `|| true` threw it away.
set -uo pipefail
SRC="$(dirname "$0")/gate.sh"
[ -r "$SRC" ] || { echo "FAIL: cannot read $SRC"; exit 1; }
# The function body, from the file under test.
FN=$(sed -n '/^count_in()/,/^}/p' "$SRC")
[ -n "$FN" ] || { echo "FAIL: count_in is not in $SRC any more"; exit 1; }
eval "$FN"

T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
fails=0
check() { if [ "$2" = "$3" ]; then echo "PASS: $1"; else echo "FAIL: $1 -- wanted $3, got $2"; fails=$((fails + 1)); fi; }

# 1. a file that is not there: no count, and it says which file it could not read.
out=$(count_in "$T/missing.txt" '.' 'the lines' 2>&1); rc=$?
check "a missing file is refused, not counted as zero" "$rc" 3
case $out in NOT\ MEASURED:*missing.txt*) echo "PASS: and the refusal names the file";; *) echo "FAIL: the refusal did not name the file -- $out"; fails=$((fails + 1));; esac

# 2. a file that is there with no matching line: that is a real zero, and it is the answer.
: > "$T/empty.txt"
n=$(count_in "$T/empty.txt" '.' 'the lines'); rc=$?
check "an empty file counts as zero and does not refuse" "$rc:0" "0:0"

# 3. a file with matches: the count is the count.
printf 'one\ntwo\nthree\n' > "$T/three.txt"
check "three matching lines count as three" "$(count_in "$T/three.txt" '.' 'the lines')" 3
check "a pattern that matches nothing in a readable file is zero" "$(count_in "$T/three.txt" '^zzz$' 'the lines')" 0

# 4. a file that exists and cannot be read: refused by name, not zero.
if [ "$(id -u)" != 0 ]; then
  printf 'one\n' > "$T/secret.txt"; chmod 000 "$T/secret.txt"
  out=$(count_in "$T/secret.txt" '.' 'the lines' 2>&1); rc=$?
  check "an unreadable file is refused, not counted as zero" "$rc" 3
  chmod 644 "$T/secret.txt"
else
  echo "SKIP: running as root, so an unreadable file cannot be made unreadable"
fi

if [ "$fails" != 0 ]; then echo "FAIL: $fails case(s) wrong"; exit 1; fi
echo "PASS: a missing or unreadable file is refused by name, an empty or unmatched file counts as a real zero"
