#!/usr/bin/env bash
# Contract 16's own fixture: every check prints PASS, FAIL or NOT MEASURED, and NOT MEASURED fails the run.
#
# Both halves are proved here, because the rule has two: the words a gate answers with, and what a run's exit
# status does when a check could not get its evidence. The three lines that did this were copied into each gate
# script and could not be run without a device; the function and this fixture are why that is no longer true.
#
# The two lines this fixture found on 2026-12-24, and what happened to them, because a debt that disappears
# from a file without a trace reads like it was never there:
#   fullscreen.sh:326      answered "NOT RUN:" - now answers "NOT MEASURED:", and keeps exit 78 (gate-exit.sh's
#                          own contract turns 78 into a failed step with a NOT RUN title; see the comment there)
#   startup-compare.sh:72  answered "VERDICT:" three times while its status came from elsewhere - the
#                          classification is a note now and the one verdict is printed from the real exit
# Both are checked below against the real scripts, so this fixture cannot go green while either drifts back.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
st_case() { # <want> <description> <command...>
  local want=$1 desc=$2; shift 2
  local got out
  cases=$((cases + 1))
  out=$("$@" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$out" | tail -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$out" | tail -1)"; bad=$((bad + 1)); fi
}
# the exit half, run for real in a subshell with the counters set
exit_case() { # <fails> <unmeasured>
  ( . "$HERE/verdict-exit.sh"; FAILS=$1; UNMEASURED=$2; verdict_exit )
}
st_case 0 "a run where every check answered passes" exit_case 0 0
st_case 1 "a run with a failed check fails" exit_case 1 0
st_case 1 "a run whose check could not get its evidence fails the same way" exit_case 0 1
st_case 1 "a run with both fails" exit_case 2 3
# the vocabulary half, on a script that answers with a fourth word
cat > "$T/fourth.sh" <<'S'
echo "=== a gate"
echo "PASS: the page painted"
echo "WARN: the keyboard never came up"
S
st_case 1 "a fourth verdict word is refused" python3 "$HERE/verdict-words.py" "$T/fourth.sh"
cat > "$T/three.sh" <<'S'
echo "=== a gate"
echo "PASS: the page painted"
echo "FAIL: the sheet was the app's own"
echo "NOT MEASURED: the keyboard never came up"
S
st_case 0 "the three words are accepted" python3 "$HERE/verdict-words.py" "$T/three.sh"
# and the gates themselves, so this fixture cannot pass while the real scripts drift
st_case 0 "perms.sh answers with the three words only" python3 "$HERE/verdict-words.py" "$HERE/perms.sh"
st_case 0 "the gate script that does answer with three words passes" python3 "$HERE/verdict-words.py" "$HERE/verdict-exit.sh"
# a note printed as a verdict, which is what startup-compare.sh did three times
cat > "$T/verdict-note.sh" <<'S'
echo "=== a comparison"
echo "VERDICT: the stall waited in the renderer"
exit 0
S
st_case 1 "a note printed as a verdict is refused" python3 "$HERE/verdict-words.py" "$T/verdict-note.sh"
st_case 0 "fullscreen.sh answers with the three words only" python3 "$HERE/verdict-words.py" "$HERE/fullscreen.sh"
st_case 0 "startup-compare.sh answers with the three words only" python3 "$HERE/verdict-words.py" "$HERE/startup-compare.sh"
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
