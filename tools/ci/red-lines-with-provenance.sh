#!/bin/bash
# Print the red lines a job log carries, each with the command that produced it.
#
#   tools/ci/red-lines-with-provenance.sh <log> [--name FILE] [--limit N]
#   tools/ci/red-lines-with-provenance.sh <log> --names     # the files a red line names, sorted, one per line
#
# --names is the same reader, not a second one: it takes the first path-like token from each red line whose
# command is known and is not a --self-test. Measured 2026-12-30: a plain grep over the same log put a.yml and
# paths-only.yml in the receipt's file list, and neither is a file in this tree - they are the fake trees that
# lint-gate-exit-unadopted.py and lint-workflow-parse.py plant to prove their checks refuse.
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
name=""; limit=5; names=no
while [ $# -gt 0 ]; do
  case "$1" in
    --name) name="${2:-}"; shift 2 ;;
    --limit) limit="${2:-5}"; shift 2 ;;
    --names) names=yes; shift ;;
    *) shift ;;
  esac
done
[ -r "$log" ] || { echo "COULD-NOT-RUN: $log could not be read, so which command said what was not measured"; exit 3; }

awk -v want="$name" -v lim="$limit" -v names="$names" '
  BEGIN { cmd=""; n=0; unnamed=0 }
  {
    line=$0
    gsub(/\033\[[0-9;]*[A-Za-z]/, "", line)
    if (match(line, /##\[group\]Run .*/)) {
      cmd=substr(line, RSTART+12)
      sub(/^[[:space:]]+/, "", cmd)
      next
    }
    # AN ENDGROUP DOES NOT END THE COMMAND. Measured 2026-12-30 on the log of run 52638242646: GitHub writes
    # "##[group]Run <command>", the echoed command, "shell: ...", "##[endgroup]" - and then the OUTPUT of that
    # command follows outside the group. Clearing the command at the endgroup attributed every real red line to
    # nothing, which is how a receipt ends up saying provenance unmeasured about a line it could place.
    if (line ~ /##\[endgroup\]/) next
    if (line !~ /(FAIL|COULD-NOT-RUN)/) next
    sub(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z /, "", line)
    sub(/^[^A-Za-z]+/, "", line)
    if (names == "yes") {
      # A name is only taken from a line whose command is known and is not a self-test: a planted tree is not
      # a file in this repository, and a receipt that lists it sends someone to fix something that is not there.
      if (cmd == "") { unnamed++; next }
      if (cmd ~ /--self-test/) next
      tail = line
      sub(/^[^:]*:[[:space:]]*/, "", tail)
      sub(/[[:space:]]*\|.*$/, "", tail)
      if (match(tail, /[A-Za-z0-9_.-][A-Za-z0-9_.\/-]*\.(py|sh|mjs|js|yml|yaml|json|md|txt|tsv|toml|rs|go|java|kt)/)) {
        print substr(tail, RSTART, RLENGTH)
      }
      next
    }
    if (want != "" && index(line, want) == 0) next
    if (n >= lim) exit
    where = (cmd == "") ? "command not known from this log - provenance unmeasured" : cmd
    kind = (where ~ /--self-test/) ? "self-test, an expected refusal and not a finding" : where
    printf "- [%s] %s\n", kind, line
    n++
  }
  END {
    if (names == "yes" && unnamed > 0)
      printf "- COULD-NOT-RUN: %d red line(s) could not be attributed to a command, so any file they named is not in this list\n", unnamed
  }
' "$log"
exit 0
