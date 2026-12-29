#!/bin/bash
# Print the red lines a job log carries, each with the command that produced it.
#
#   tools/ci/red-lines-with-provenance.sh <log> [--name FILE] [--limit N]
#
# WHY THIS EXISTS. A receipt that greps a job log for FAIL and prints what it finds cannot tell a finding
# from a proof. Measured 2026-12-30: tools/ci/lint-gate-exit-unadopted.py --self-test plants a fake a.yml,
# asserts the checker REFUSES it, and prints the refusal it expected - a line reading "FAIL: a.yml | the
# trapped step: bypasses gate-exit.sh and is not on the list". A sweep that quoted that line as a finding
# reported a disagreement in a tree that was clean, and the next person to read it would have "fixed" the
# ledger to satisfy a self-test's fixture. So every line is attributed to the command that ran it, and a
# command carrying --self-test is labelled as a self-test's expected refusal rather than a verdict.
#
# THE LOG FORMAT IS GITHUB'S. A step's script arrives as "##[group]Run <command>" ... "##[endgroup]". A red
# line before any group is printed with its provenance said to be unknown, because that is what it is: this
# script will not guess a command for a line it cannot place.
#
# Exit 0 always when it could read the log - it formats, it does not judge. Exit 3 when the log cannot be
# read, with the reason, because a receipt built on an unreadable log must say it could not look.
set -uo pipefail
log="${1:?usage: tools/ci/red-lines-with-provenance.sh <log> [--name FILE] [--limit N]}"
shift
name=""; limit=5
while [ $# -gt 0 ]; do
  case "$1" in
    --name) name="${2:-}"; shift 2 ;;
    --limit) limit="${2:-5}"; shift 2 ;;
    *) shift ;;
  esac
done
[ -r "$log" ] || { echo "COULD-NOT-RUN: $log could not be read, so which command said what was not measured"; exit 3; }

awk -v want="$name" -v lim="$limit" '
  BEGIN { cmd=""; n=0 }
  {
    line=$0
    gsub(/\033\[[0-9;]*[A-Za-z]/, "", line)
    if (match(line, /##\[group\]Run .*/)) {
      cmd=substr(line, RSTART+12)
      next
    }
    if (line ~ /##\[endgroup\]/) { cmd=""; next }
    if (line !~ /(FAIL|COULD-NOT-RUN)/) next
    if (want != "" && index(line, want) == 0) next
    if (n >= lim) exit
    sub(/^[^A-Za-z]+/, "", line)
    where = (cmd == "") ? "command not known from this log - provenance unmeasured" : cmd
    kind = (where ~ /--self-test/) ? "self-test, an expected refusal and not a finding" : where
    printf "- [%s] %s\n", kind, line
    n++
  }
' "$log"
exit 0
