#!/usr/bin/env bash
# The back row's counter, proved both ways.
#
# On 2026-12-16 the gate took the "lines before the press" count from a log file it had not written yet.
# grep -c on a missing file prints nothing and exits 2; on a file it has read it prints 0 and exits 1. The
# guard below the count treats an empty answer as "the count itself unreadable", so on every run the guard
# tripped, the back row reported COULD-NOT-MEASURE, and no press could ever have changed it - the number
# was never a number. Run 49777355776 measured 38 rows and this was the one it could not resolve.
#
# This test holds the two shapes apart without an emulator:
#   1. a missing file is not a count of zero, and the guard must still say so;
#   2. a file that has been read and holds no back= line is a count of zero, and the guard must not trip;
#   3. a file that has been read and holds two is two.
# It then reads run.sh itself and asserts the log is written before it is counted, so the defect cannot
# come back as an ordering mistake nobody notices.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
SRC=almahdy-android-src/gate/run.sh
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
fails=0

# The two lines under test, exactly as run.sh has them, against a path this test owns.
count() {  # count <file> -> prints the count and sets ok
  local f=$1 ok=1 n
  n=$(grep -cE " I ALMAHDY : back=" "$f" 2>/dev/null || true)
  case "$n" in ''|*[!0-9]*) ok=0; n="" ;; esac
  printf '%s %s\n' "$ok" "${n:-}"
}

read -r ok n < <(count "$T/missing.txt")
if [ "$ok" = "0" ] && [ -z "$n" ]; then
  echo "PASS: a log that does not exist is not a count of zero, and the guard says so"
else
  echo "FAIL: a missing log was read as a count of $n (ok=$ok)"; fails=$((fails+1))
fi

: > "$T/empty.txt"
read -r ok n < <(count "$T/empty.txt")
if [ "$ok" = "1" ] && [ "$n" = "0" ]; then
  echo "PASS: a log that was read and holds no back= line is a count of zero, and the guard does not trip"
else
  echo "FAIL: an empty-but-read log came back as ok=$ok count=$n"; fails=$((fails+1))
fi

printf '%s\n' "01-01 00:00:00.000  1234  1234 I ALMAHDY : back=walking history" \
              "01-01 00:00:01.000  1234  1234 I ALMAHDY : back=no history" > "$T/two.txt"
read -r ok n < <(count "$T/two.txt")
if [ "$ok" = "1" ] && [ "$n" = "2" ]; then
  echo "PASS: a log with two back= lines counts two"
else
  echo "FAIL: two lines came back as ok=$ok count=$n"; fails=$((fails+1))
fi

# The order in the file itself: the logcat write must come before the count that reads the same path.
write_line=$(grep -n 'adb logcat -d -s ALMAHDY:I > /tmp/almahdy-back-log2.txt' "$SRC" | head -1 | cut -d: -f1)
count_line=$(grep -n 'BACK_LINES_BEFORE=$(grep -cE' "$SRC" | head -1 | cut -d: -f1)
if [ -n "$write_line" ] && [ -n "$count_line" ] && [ "$write_line" -lt "$count_line" ]; then
  echo "PASS: the back log is written before it is counted (write at line $write_line, count at $count_line)"
else
  echo "FAIL: the back log is counted at line ${count_line:-?} before it is written at line ${write_line:-?} - the count would be taken from a file that does not exist yet"
  fails=$((fails+1))
fi

[ "$fails" = "0" ] && echo "PASS: the back row's count is a number when the log was read, a refusal when it was not, and the log is written before it is counted"
exit "$([ "$fails" = 0 ] && echo 0 || echo 1)"
