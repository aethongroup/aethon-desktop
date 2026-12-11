#!/usr/bin/env bash
# count_in <file> <extended regex> - the number of lines that match, or a refusal.
#
# grep -c prints 0 and exits 1 when nothing matched, and prints nothing at all when it cannot read the
# file. `grep -c ... || true` collapses those into one number, so an unreadable screen file came back as
# "0 mentions of DATUM" and the row then passed a screen nobody had read. The three states are kept
# apart here: a count that was read is printed and the function succeeds (0 included), and a file that
# could not be read returns 3 with nothing on stdout, so the caller has to say NOT MEASURED by name.
count_in() {
  local f=$1 re=$2 out rc=0
  out=$(grep -ciE "$re" "$f" 2>/dev/null) || rc=$?
  case $rc in
    0|1) printf '%s\n' "${out:-0}" ;;
    *)   return 3 ;;
  esac
}
