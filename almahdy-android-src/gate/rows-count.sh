#!/usr/bin/env bash
# THE COUNT BESIDE THE VERDICT. Main, 2026-12-27: a reader of "25 green" cannot see that eight rows were never in
# play. This derives the sentence from the rows in a verdict file, so it cannot be a constant: judged rows are the
# ones that passed or failed; the ones this device cannot judge are the not-applicable and the declared; a run's own
# gaps (could-not-run, could-not-measure) are neither and are named separately when they are there.
# Usage: rows-count.sh <verdict-file>
set -uo pipefail
V="${1:-}"
[ -f "$V" ] || { echo "COULD-NOT-RUN: no verdict file at '${V:-}'"; exit 3; }
get() { sed -n "s/^$1=//p" "$V" | head -1; }
num() { case "${1:-}" in ''|*[!0-9]*) echo "" ;; *) echo "$1" ;; esac; }
p=$(num "$(get passed)"); f=$(num "$(get failed)"); na=$(num "$(get not_applicable)")
d=$(num "$(get declared)"); cnr=$(num "$(get could_not_run)"); cnm=$(num "$(get could_not_measure)")
for v in "$p" "$f" "$na" "$cnr" "$cnm"; do
  [ -n "$v" ] || { echo "COULD-NOT-RUN: a row count in $V is not a number, so the total cannot be derived"; exit 3; }
done
[ -n "$d" ] || d=0
judged=$((p + f)); cannot=$((na + d)); total=$((judged + cannot + cnr + cnm))
printf '%s rows: %s judged, %s this device cannot judge' "$total" "$judged" "$cannot"
[ "$cnr" != "0" ] && printf ', %s this run could not run' "$cnr"
[ "$cnm" != "0" ] && printf ', %s this run did not measure' "$cnm"
printf '\n'
