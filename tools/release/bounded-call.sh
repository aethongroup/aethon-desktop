#!/usr/bin/env bash
# Run one command with a wall bound that actually stops it, and stream its output as it arrives.
#
# Why this exists. `timeout N cmd | sed | tee` does not bound the step. timeout signals the first process, and
# a command that does its work in a child - npx runs wrangler as one - leaves that child alive holding the
# write end of the pipe, so the pipeline never closes and the step outlives the bound it was given. Measured
# 2026-12-16 on PRISM: five preview runs spent 30.0, 34.4, 39.9, 40.1 and 34.4 minutes inside a call the
# script believed was bounded at ten, and the job ceiling ended all five. The sixth ended at the outer
# twenty-minute bound with 1319 bytes in its log, which is less than a full pass through the gates, so the
# log could not even say which call had eaten the time.
#
# So the call gets its own process group, the bound kills the group rather than one process, and a heartbeat
# prints how long it has been running and how much output it has produced. A stall then reads as a stall in
# the log, with the last thing the call said above it.
#
# usage: bounded-call.sh --timeout SECONDS [--log FILE] [--heartbeat SECONDS] [--selftest] -- command [args...]
# exit: the command's own status, or 124 when the bound was reached and the group was killed.
set -u

TIMEOUT=600
LOG=""
BEAT=15
SELFTEST=0
while [ $# -gt 0 ]; do
  case "$1" in
    --timeout) TIMEOUT="$2"; shift 2;;
    --log) LOG="$2"; shift 2;;
    --heartbeat) BEAT="$2"; shift 2;;
    --selftest) SELFTEST=1; shift;;
    --) shift; break;;
    *) echo "bounded-call: unknown argument $1" >&2; exit 2;;
  esac
done

if [ "$SELFTEST" = "1" ]; then
  ST_FAIL=0
  st(){ if [ "$1" = "ok" ]; then echo "PASS: $2"; else echo "FAIL: $2"; ST_FAIL=$((ST_FAIL+1)); fi; }

  # 1. A command that finishes is not disturbed, and its output reaches the caller and the log.
  L1=$(mktemp); t0=$(date +%s)
  out=$(bash "$0" --timeout 30 --heartbeat 1 --log "$L1" -- bash -c 'echo first; echo second') ; rc=$?
  el=$(( $(date +%s) - t0 ))
  [ "$rc" = "0" ] && printf '%s' "$out" | grep -q 'second' && grep -q 'second' "$L1" && [ "$el" -lt 10 ] \
    && st ok "a command that finishes keeps its own exit status and its output, in the log as well as on stdout" \
    || st bad "a command that finishes was disturbed (rc=$rc, ${el}s)"

  # 2. A command that never returns is stopped at the bound, and the bound is the wall clock, not a guess.
  L2=$(mktemp); t0=$(date +%s)
  bash "$0" --timeout 4 --heartbeat 1 --log "$L2" -- bash -c 'echo started; sleep 600' >/dev/null 2>&1; rc=$?
  el=$(( $(date +%s) - t0 ))
  [ "$rc" = "124" ] && [ "$el" -le 12 ] && grep -q 'started' "$L2" \
    && st ok "a command that never returns is stopped at its bound (${el}s for a 4s bound) and what it said is kept" \
    || st bad "a hanging command was not stopped at its bound (rc=$rc, ${el}s)"

  # 3. The case the plain timeout misses: the work is in a child that holds the pipe open.
  L3=$(mktemp); t0=$(date +%s)
  bash "$0" --timeout 4 --heartbeat 1 --log "$L3" -- bash -c 'sleep 600 & echo spawned-a-child; wait' >/dev/null 2>&1; rc=$?
  el=$(( $(date +%s) - t0 ))
  [ "$rc" = "124" ] && [ "$el" -le 12 ] \
    && st ok "a command whose work is in a child is still stopped at its bound (${el}s for a 4s bound)" \
    || st bad "a child holding the pipe outlived the bound (rc=$rc, ${el}s)"
  # 4. The command's own status is what comes back, not the pipeline's.
  bash "$0" --timeout 30 --heartbeat 1 --log "$(mktemp)" -- bash -c 'exit 7' >/dev/null 2>&1; rc=$?
  [ "$rc" = "7" ] \
    && st ok "a command that fails returns its own status, not the pipeline's" \
    || st bad "a failing command returned $rc instead of 7"

  # Nothing may survive the kill.
  sleep 1
  if pgrep -f 'sleep 600' >/dev/null 2>&1; then
    st bad "a process from the bounded call survived the kill"
  else
    st ok "no process from a killed call survives it"
  fi
  rm -f "$L1" "$L2" "$L3"
  [ "$ST_FAIL" = "0" ] || { echo "bounded-call SELF-TEST FAIL: $ST_FAIL case(s)"; exit 1; }
  echo "bounded-call self-test: 5 cases passed"
  exit 0
fi

[ $# -gt 0 ] || { echo "bounded-call: no command given" >&2; exit 2; }
[ -n "$LOG" ] || LOG=$(mktemp)
: > "$LOG"

_started=$(date +%s)
# Job control is what gives the pipeline below its own process group, so the kill reaches every process the
# command started and not only the first one.
# pipefail, so the status this returns is the command's own. Without it `wait` reports the status of the last
# element of the pipeline - sed or tee, both of which succeed - and every failure upstream reads as success.
# Found 2026-12-16 by the deploy self-test: the published-release check exited 3 and the wrapper reported 0,
# which turned a could-not-look into a pass and let the deploy run on.
set -o pipefail
set -m
{ "$@" </dev/null 2>&1 | sed -u 's/^/   /' | tee -a "$LOG"; } &
_job=$!
set +m

_timed_out=0
while kill -0 "$_job" 2>/dev/null; do
  sleep "$BEAT"
  kill -0 "$_job" 2>/dev/null || break
  _now=$(date +%s)
  if [ $((_now - _started)) -ge "$TIMEOUT" ]; then
    _timed_out=1
    echo "   bounded-call: ${TIMEOUT}s reached; stopping the whole call, not just its first process"
    kill -TERM -"$_job" 2>/dev/null || kill -TERM "$_job" 2>/dev/null || true
    sleep 3
    kill -KILL -"$_job" 2>/dev/null || true
    break
  fi
  printf '   bounded-call: %ss of %ss, %s bytes of output so far\n' "$((_now - _started))" "$TIMEOUT" "$(wc -c < "$LOG" 2>/dev/null || echo 0)"
done
wait "$_job" 2>/dev/null
_rc=$?
[ "$_timed_out" = "1" ] && _rc=124
exit "$_rc"
