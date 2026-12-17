#!/usr/bin/env bash
# Read a host over the network and keep the three outcomes apart: measured, disagreed, could-not-measure.
#
# Three checks in this repository had the same defect written three times: they read a host once, immediately
# after promoting an alias, and reported the propagation window as a defect in the thing being measured. On
# 2026-12-17 that produced three reds in one evening - the alias shapes (11 rows, then 15, then 4), the
# freshness probe (a worker deploy mid-flight), and PRISM's /api/health (no data at 19:03:49, correct data at
# 19:05:31). Each cost somebody ten minutes of reading a log to conclude that nothing had happened.
#
# So: the command says what it saw by its exit code, and this only decides how long to keep asking.
#   0  measured, and it agreed            -> stop, pass
#   1  measured, and it disagreed         -> stop, fail: more attempts will not change an answer
#   3  could not measure                  -> retry, then report COULD-NOT-RUN with the attempt count
# Any other code is a broken probe, not a verdict, and is reported as such rather than folded into either.
#
# Usage:
#   probe-with-budget.sh --what "the /latest rules" --attempts 3 --pause 15 -- <command...>
# Prints one line per attempt and a final verdict. Exit: the command's last verdict (0, 1 or 3), or 64 on misuse.
set -uo pipefail
WHAT=""; ATTEMPTS=3; PAUSE=15
while [ $# -gt 0 ]; do
  case "$1" in
    --what) WHAT="$2"; shift 2;;
    --attempts) ATTEMPTS="$2"; shift 2;;
    --pause) PAUSE="$2"; shift 2;;
    --) shift; break;;
    *) echo "probe-with-budget: unknown argument $1" >&2; exit 64;;
  esac
done
[ $# -gt 0 ] || { echo "probe-with-budget: no command after --" >&2; exit 64; }
[ -n "$WHAT" ] || WHAT="the host"

n=0; rc=3
while [ "$n" -lt "$ATTEMPTS" ]; do
  n=$((n+1))
  "$@"; rc=$?
  case "$rc" in
    0) [ "$n" -gt 1 ] && echo "  $WHAT: agreed on attempt $n"; exit 0;;
    1) [ "$n" -gt 1 ] && echo "  $WHAT: disagreed on attempt $n"; exit 1;;
    3) if [ "$n" -lt "$ATTEMPTS" ]; then echo "  $WHAT: could not be read on attempt $n, waiting ${PAUSE}s"; sleep "$PAUSE"; fi;;
    *) echo "  $WHAT: the probe itself exited $rc, which is neither a verdict nor a could-not-measure"; exit 64;;
  esac
done
echo "COULD-NOT-RUN: $WHAT was read $n time(s) and never answered as data. Nothing here says it is wrong; it says the host could not be read."
exit 3
