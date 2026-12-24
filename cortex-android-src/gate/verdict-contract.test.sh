#!/usr/bin/env bash
# Contract 16's own fixture: every check prints PASS, FAIL or NOT MEASURED, and NOT MEASURED fails the run.
#
# Both halves are proved here, because the rule has two: the words a gate answers with, and what a run's exit
# status does when a check could not get its evidence. The three lines that did this were copied into each gate
# script and could not be run without a device; the function and this fixture are why that is no longer true.
#
# NOT YET TRUE OF THE WHOLE GATE, said here rather than left for a reader to discover. verdict-words.py, run
# over the gate directory on 2026-12-24, refuses two lines in files this patch does not own:
#   fullscreen.sh:326      answers "NOT RUN:" and exits 78 - a fourth word, and an exit code that is not 1
#   startup-compare.sh:72  answers "VERDICT:" three times - a note wearing a verdict's shape
# Neither is fixed here, because whether "NOT RUN" is a sanctioned fourth verdict (with its own exit code, which
# the workflow already distinguishes) or a drift in fullscreen.sh is the contract owner's decision, not this
# fixture's. Until that is decided, this fixture's real-script case is perms.sh only, and the two lines above
# are the debt. Do not delete this paragraph to make the file read clean.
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
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
