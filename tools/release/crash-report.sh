#!/usr/bin/env bash
# What a logcat says went wrong, with the cause and not only the marker.
#
# WHY THIS EXISTS. The device gate's crash check used to print the matching marker line and stop there. On
# 2027-01-02 (run 53279505168) that produced exactly one line about a fatal crash - "FATAL EXCEPTION: BG
# Thread #0" - and left the exception class and the top frame, the two things that say what broke, in
# logcat.txt inside a 6 MB artifact behind an authenticated download. A gate that reports that a crash
# happened without the crash costs a manual download every time it fires, and on a run nobody can download
# from it reports a crash with no cause at all.
#
# It reports; it does not decide. It always exits 0 when it could read the log, so calling it can never
# change a gate's verdict - the gate keeps its own `fail`.
#
# usage: crash-report.sh <logcat file> [package]
set -uo pipefail
LOG=${1:-}
PKG=${2:-}
if [ -z "$LOG" ] || [ ! -f "$LOG" ]; then
  echo "  crash-report: no readable log at '${LOG:-<none given>}'" >&2
  exit 2
fi

if [ -n "$PKG" ]; then
  MARKER="FATAL EXCEPTION|ANR in ${PKG}|Force finishing activity ${PKG}"
else
  MARKER="FATAL EXCEPTION|ANR in |Force finishing activity "
fi

# The marker, then the lines that follow it: "Process:", the exception class and message, and the first
# frames. Cut long lines so one log line stays one line in the step log.
while IFS=: read -r n line; do
  [ -n "${n:-}" ] || continue
  printf '  %s:%s\n' "$n" "$line"
  sed -n "$((n + 1)),$((n + 12))p" "$LOG" | cut -c1-400 | sed 's/^/    /'
done < <(grep -nE "$MARKER" "$LOG" | head -10)

# An ANR's block is not always adjacent to its marker, and its Reason line is the whole diagnosis.
if [ -n "$PKG" ] && grep -qE "ANR in ${PKG}" "$LOG"; then
  grep -A40 "ANR in ${PKG}" "$LOG" | cut -c1-400 | sed 's/^/    /'
fi

exit 0
