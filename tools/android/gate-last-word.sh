#!/usr/bin/env bash
# gate-last-word.sh - the last thing the gate said, in the one place a reader without admin can see it.
#
# WHY THIS EXISTS. On 2026-12-29 run 52587165304 failed at the emulator step and the only reason anyone could
# read was the annotation step 15 happened to emit ("no row recorded a verdict"). The step's own log held the
# rest and a job log needs admin to read, so the lane that dispatched the run, and the person waiting on it,
# both had to ask somebody with a token what happened. That is the same defect as "the app died and not why",
# one level up: the evidence existed, and the only door to it was locked.
#
# An annotation is readable without admin. So the failing step leaves one behind, carrying the last row the
# gate reached and, when there is one, the crash line from the log - before the runner and the log go away.
#
#   bash tools/android/gate-last-word.sh --rows ev-gate/verdict.txt --evidence ev
#
# EXIT: always 0. This reports; it must never be the reason a run is red or green.
set -uo pipefail

ROWS="ev-gate/verdict.txt"; EVIDENCE="ev"; SELFTEST=0
while [ $# -gt 0 ]; do
  case "$1" in
    --rows) ROWS="$2"; shift 2;;
    --evidence) EVIDENCE="$2"; shift 2;;
    --self-test) SELFTEST=1; shift;;
    *) echo "unknown argument: $1" >&2; exit 0;;
  esac
done

# One line, because an annotation is one line: newlines and the %/CR/LF escapes GitHub reserves are flattened.
flatten() { printf '%s' "$1" | tr '\n\r' '  ' | sed 's/%/%25/g; s/  */ /g' | cut -c1-800; }

report() {
  local msg=""
  if [ -s "$ROWS" ]; then
    local last
    last=$(grep -E 'FAIL|NOT MEASURED|COULD NOT MEASURE|COULD-NOT-RUN' "$ROWS" | tail -1)
    [ -n "$last" ] || last=$(grep -v '^[[:space:]]*$' "$ROWS" | tail -1)
    msg="the gate's last row: ${last:-<the record is empty of rows>}"
  else
    msg="the gate recorded NO ROW AT ALL, so it stopped before its first one - nothing here is a finding about the app"
  fi
  local crash=""
  if [ -s "$EVIDENCE/logcat-full.txt" ]; then
    crash=$(grep -m1 -E 'FATAL EXCEPTION|Fatal signal|beginning of crash' "$EVIDENCE/logcat-full.txt")
  fi
  [ -n "$crash" ] && msg="$msg | the log's first fatal line: $crash"
  local lastline=""
  if [ -s "$EVIDENCE/launch.txt" ]; then
    lastline=$(grep -m1 -E 'Status|Error' "$EVIDENCE/launch.txt")
  fi
  [ -n "$lastline" ] && msg="$msg | the launch said: $lastline"
  echo "gate-last-word: $msg"
  echo "::error title=gate::$(flatten "$msg")"
}

if [ "$SELFTEST" = "1" ]; then
  T=$(mktemp -d); fails=0
  ok() { echo "PASS $1"; }
  bad() { echo "FAIL $1"; fails=$((fails+1)); }

  mkdir -p "$T/a/ev-gate" "$T/a/ev"
  cat > "$T/a/ev-gate/verdict.txt" <<'ROWS'
row launch 0 the app stayed in front for 60 s
row update 3 the update path was not asked: this is a gate build
row download 1 FAIL: no file landed in the app's downloads directory
ROWS
  cat > "$T/a/ev/logcat-full.txt" <<'LOG'
12-29 18:40:01.100  4321  4321 I STASH   : launch
12-29 18:40:02.200  4321  4321 E AndroidRuntime: FATAL EXCEPTION: main
LOG
  out=$(bash "$0" --rows "$T/a/ev-gate/verdict.txt" --evidence "$T/a/ev" 2>&1); rc=$?
  case "$out" in *"FAIL: no file landed"*) ok "the last failing row is carried";; *) bad "the last failing row is missing";; esac
  case "$out" in *"::error title=gate::"*) ok "the annotation is emitted";; *) bad "no annotation was emitted";; esac
  case "$out" in *"FATAL EXCEPTION"*) ok "the log's fatal line travels with it";; *) bad "the fatal line did not travel";; esac
  [ "$rc" = "0" ] && ok "it exits 0 even when the gate was red" || bad "it did not exit 0 (rc=$rc)"
  case "$out" in *$'\n::error'*$'\n'*) bad "the annotation is more than one line";; *) ok "the annotation is one line";; esac

  mkdir -p "$T/b/ev-gate" "$T/b/ev"
  out=$(bash "$0" --rows "$T/b/ev-gate/verdict.txt" --evidence "$T/b/ev" 2>&1)
  case "$out" in *"NO ROW AT ALL"*) ok "no record at all is said plainly, not read as a pass";; *) bad "a missing record was not named";; esac

  mkdir -p "$T/c/ev-gate" "$T/c/ev"
  printf 'row launch 0 the app stayed in front\n' > "$T/c/ev-gate/verdict.txt"
  out=$(bash "$0" --rows "$T/c/ev-gate/verdict.txt" --evidence "$T/c/ev" 2>&1)
  case "$out" in *"the app stayed in front"*) ok "a green row is carried when it is the last thing said";; *) bad "a lone green row was dropped";; esac

  echo "$fails failure(s)"
  [ "$fails" = "0" ] && exit 0 || exit 1
fi

report
exit 0
