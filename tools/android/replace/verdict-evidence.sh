#!/usr/bin/env bash
# Whether a line may be written into a row as a verdict.
#
# The row in tools/android/replace/fleet-state.tsv is the record of what was measured, so the one thing it
# must never contain is something that was not. Two kinds of run print a plausible-looking line and measured
# nothing:
#
#   NOT RUN (exit 78)  the guest never brought the app to the front, so the state a person updates from was
#                      never reached. Since 2026-12-22 that is a red run (tools/release/gate-exit.sh), which is
#                      what a reader of the run list needs; the line still says so in words, and it is not a
#                      verdict on the build and must never be written as one.
#   INJECTED FAULT     a run told to make the launch fault on purpose (GATE_INJECT_LAUNCH_FAULT=1, used to
#                      prove the NOT RUN path). It says so on every launch attempt, and its verdict line is a
#                      NOT RUN line as well; the log check is the belt to that braces, so a run whose log
#                      carries the injection can never be read as evidence even if the verdict file were
#                      copied from somewhere else.
#
# A real verdict line starts with REOPEN, names the product and the two versions, and carries the parts that
# were measured. Anything else is refused here rather than argued about later.
#
# Usage: verdict-evidence.sh <verdict-file> [<run log>]
#   exit 0  the line may be written; it is printed on stdout
#   exit 1  refused, with the reason
set -uo pipefail

REFUSE=1

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); F=0
  ok()  { echo "PASS self-test: $*"; }
  bad() { echo "SELF-TEST FAIL: $*"; F=$((F+1)); }
  want() { # <wanted exit> <label> <must appear> -- args
    w=$1; l=$2; must=$3; shift 4
    out=$(bash "$0" "$@" 2>&1); got=$?
    if [ "$got" != "$w" ]; then bad "$l wanted exit $w, got $got"; return; fi
    case "$out" in *"$must"*) ok "$l (exit $got)";; *) bad "$l exited $w but never printed '$must': $out";; esac
  }
  printf '%s\n' 'REOPEN STASH com.aethon.stash 1.1.1->1.1.2: updated - the package moved to 1.1.2; the data directory went 24 KB -> 153552 KB; 0 from the package in the shade; the person'"'"'s route opened it: yes after 2s | expected updated -> PASS' > "$T/good.txt"
  printf '%s\n' 'NOT RUN: REOPEN STASH com.aethon.stash 1.1.1 - the app never came to the front before the replacement (no after 1s)' > "$T/notrun.txt"
  : > "$T/empty.txt"
  printf '%s\n' 'REOPEN STASH com.aethon.stash 1.1.1->1.1.2: updated - everything fine' > "$T/good2.txt"
  printf '%s\n' 'REOPEN STASH com.aethon.stash 1.1.2->1.1.2: did-not-come-back - the package was not replaced (install exit 1), so coming back was not measured (harness fault, not a verdict)' > "$T/harness.txt"
  printf '%s\n' '  INJECTED FAULT (GATE_INJECT_LAUNCH_FAULT=1): the app is installed and deliberately not started' > "$T/injected.log"
  : > "$T/clean.log"
  want 0 "a measured verdict may be written"          "REOPEN STASH"            -- "$T/good.txt"
  want 1 "a NOT RUN line is refused"                  "NOT RUN"                 -- "$T/notrun.txt"
  want 1 "a missing file is refused"                  "no verdict file"         -- "$T/absent.txt"
  want 1 "an empty file is refused"                   "empty"                   -- "$T/empty.txt"
  want 1 "an injected run is refused even with a good line" "INJECTED FAULT"    -- "$T/good2.txt" "$T/injected.log"
  want 0 "a clean log with a good line passes"        "REOPEN STASH"            -- "$T/good2.txt" "$T/clean.log"
  want 1 "a line that says it is not a verdict is refused" "not a verdict"       -- "$T/harness.txt"
  rm -rf "$T"
  if [ "$F" = "0" ]; then echo "verdict-evidence: 7 of 7 planted cases behave"; exit 0; fi
  echo "verdict-evidence: FAIL"; exit 1
fi

V=${1:-}; LOG=${2:-}
[ -n "$V" ] || { echo "REFUSED: no verdict file was given, so there is no line to judge"; exit $REFUSE; }
[ -f "$V" ] || { echo "REFUSED: no verdict file at $V, so this run wrote nothing to judge"; exit $REFUSE; }
LINE=$(grep -v '^[[:space:]]*$' "$V" | tail -1)
[ -n "$LINE" ] || { echo "REFUSED: $V is empty, and an empty file is not a verdict"; exit $REFUSE; }

case "$LINE" in
  "NOT RUN"*)
    echo "REFUSED: this line is a NOT RUN, not a verdict - the guest never brought the app to the front, so nothing about the build was measured. The product keeps the verdict its last real check gave it."
    echo "  the line: $LINE"
    exit $REFUSE ;;
  *"not a verdict"*|*"(harness fault"*)
    echo "REFUSED: this line says in as many words that it is not a verdict - nothing about the build was measured, so the product keeps the verdict its last real check gave it."
    echo "  the line: $LINE"
    exit $REFUSE ;;
  "REOPEN "*)
    : ;;
  *)
    echo "REFUSED: this line is not a verdict line (a verdict starts with REOPEN), so writing it into a row would put something other than a measurement there."
    echo "  the line: $LINE"
    exit $REFUSE ;;
esac

if [ -n "$LOG" ]; then
  if [ ! -f "$LOG" ]; then
    echo "REFUSED: the log this line came from was given as $LOG and is not there, so whether the run was fault-injected was not checked - and a check that cannot be done is not a pass."
    exit $REFUSE
  fi
  if grep -q 'INJECTED FAULT' "$LOG"; then
    echo "REFUSED: this run's own log carries an INJECTED FAULT line, so the run was told to make the launch fault on purpose and is not evidence about the build, whatever its verdict file says."
    exit $REFUSE
  fi
fi

echo "$LINE"
exit 0
