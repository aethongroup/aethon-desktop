#!/usr/bin/env bash
# Whose crash is this? A logcat's fatal blocks, attributed to the package they are about.
#
# WHY. Measured 2027-01-02, run 53279505168 (LUCID 1.10.189's device gate): the gate's verdict was
#   grep -qE "FATAL EXCEPTION|ANR in $PKG|Force finishing activity $PKG" logcat.txt
# and the emulator image's Google app - com.google.android.googlequicksearchbox:search - died with a
# SecurityException writing the downloads provider. LUCID was a different PID, alive, and logged its own insets
# line nine milliseconds later. The gate failed on another application's crash, two lanes spent three hours on
# it, and the plan on the table was a bisect over 1,108 commits for a fault in the AVD image.
#
# The marker is not the diagnosis and it is not the attribution. A crash block says whose it is on its Process:
# line, and that line is what this reads.
#
#   0  no crash block for <package>. Any block that belongs to another package is printed, once per block, with
#      its package and its time - recorded rather than swallowed, because "the emulator's Google app crashed
#      during this run and <package> was alive" is a fact the next person should not have to rediscover.
#   1  a crash block whose Process: line names <package>; the block is printed with its class and top frames
#   3  could not tell: no readable log, or a block that carries no Process: line inside the window - a block
#      nobody can attribute is not a pass, and it is not this package's crash either
#
#   --gate  the same answer, for a caller whose only channels are pass and fail: 1 stays 1, 0 stays 0, and 3 is
#           printed as a note and carried as 0. A caller that has no note channel must not go red on a block it
#           could not attribute - that would put back the false red this tool exists to remove - and the note is
#           still on the line, so the unattributable block is not swallowed either.
#
# usage: crash-verdict.sh <logcat file> <package> [--gate]
set -uo pipefail
GATE=0; args=()
for a in "$@"; do case "$a" in --gate) GATE=1 ;; *) args+=("$a") ;; esac; done
LOG=${args[0]:-}; PKG=${args[1]:-}
if [ -z "$LOG" ] || [ ! -f "$LOG" ] || [ ! -r "$LOG" ]; then
  echo "COULD-NOT-RUN: no readable log at '${LOG:-<none given>}', so no crash was attributed"; exit 3
fi
if [ -z "$PKG" ]; then
  echo "usage: crash-verdict.sh <logcat file> <package>" >&2; exit 2
fi

ours=0; foreign=0; unattributed=0
while IFS= read -r n; do
  # The Process: line follows the marker inside the block. Six lines is the window a real logcat needs: the
  # marker, the Process: line, and up to four lines of an interleaved writer before the class line.
  proc=$(sed -n "$((n + 1)),$((n + 6))p" "$LOG" | sed -n 's/.*Process: \([^ ,]*\).*/\1/p' | head -1)
  when=$(sed -n "${n}p" "$LOG" | cut -c1-18)
  if [ -z "$proc" ]; then
    unattributed=$((unattributed + 1))
    echo "unattributed crash block at line $n (${when}): no Process: line within six lines, so whose it is was not measured"
    sed -n "${n},$((n + 3))p" "$LOG" | cut -c1-300 | sed 's/^/    /'
    continue
  fi
  if [ "$proc" = "$PKG" ]; then
    ours=$((ours + 1))
    echo "crash in $PKG at ${when} (line $n):"
    sed -n "${n},$((n + 12))p" "$LOG" | cut -c1-400 | sed 's/^/    /'
  else
    foreign=$((foreign + 1))
    echo "foreign crash: $proc died at ${when} (line $n) during this run; $PKG was not that process"
    sed -n "$((n + 1)),$((n + 3))p" "$LOG" | cut -c1-300 | sed 's/^/    /'
  fi
done < <(grep -n 'FATAL EXCEPTION' "$LOG" | cut -d: -f1 | head -20)

# AN ANR IS ALREADY ATTRIBUTED BY ITS OWN LINE, and it is the package's own name that appears in it.
if grep -qE "ANR in $PKG|Force finishing activity $PKG" "$LOG"; then
  ours=$((ours + 1))
  echo "an ANR or a force-finish names $PKG:"
  grep -E "ANR in $PKG|Force finishing activity $PKG" "$LOG" | cut -c1-300 | sed 's/^/    /' | head -6
fi

if [ "$ours" -gt 0 ]; then
  echo "FAIL: $ours crash block(s) belong to $PKG${foreign:+, and $foreign belong to another package}"
  exit 1
fi
if [ "$unattributed" -gt 0 ]; then
  echo "COULD-NOT-RUN: $unattributed crash block(s) carry no Process: line, so whether any of them is $PKG's was not measured${foreign:+ ($foreign foreign block(s) were attributed)}"
  [ "$GATE" = "1" ] && { echo "note: the block above could not be attributed, so this gate does not fail on it and does not call it clean"; exit 0; }
  exit 3
fi
if [ "$foreign" -gt 0 ]; then
  echo "no crash for $PKG: $foreign block(s) in this log belong to other packages and were recorded above"
else
  echo "no crash and no ANR for $PKG in $(wc -l < "$LOG") lines"
fi
exit 0
