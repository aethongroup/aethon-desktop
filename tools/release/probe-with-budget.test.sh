#!/usr/bin/env bash
# Three cases, each a planted exit code: the pass, the disagreement that must not be retried, and the
# could-not-measure that must be retried and then named. Counted by how many times the probe ran.
set -uo pipefail
cd "$(dirname "$0")"
C=$(mktemp); trap 'rm -f "$C"' EXIT
bad=0
check() { if [ "$2" = "$3" ]; then echo "PASS: $1"; else echo "FAIL: $1 (got $2 want $3)"; bad=$((bad+1)); fi; }

: > "$C"; bash ./probe-with-budget.sh --what t --attempts 3 --pause 0 -- bash -c 'echo x >> '"$C"'; exit 0' >/dev/null
check "an agreeing probe passes on the first read" "$(wc -l < "$C")" 1

: > "$C"; bash ./probe-with-budget.sh --what t --attempts 3 --pause 0 -- bash -c 'echo x >> '"$C"'; exit 1' >/dev/null; rc=$?
check "a disagreement is not retried" "$(wc -l < "$C")" 1
check "a disagreement exits 1" "$rc" 1

: > "$C"; bash ./probe-with-budget.sh --what t --attempts 3 --pause 0 -- bash -c 'echo x >> '"$C"'; exit 3' >/dev/null; rc=$?
check "a could-not-measure is retried to the budget" "$(wc -l < "$C")" 3
check "a could-not-measure exits 3" "$rc" 3

: > "$C"; bash ./probe-with-budget.sh --what t --attempts 3 --pause 0 -- bash -c 'echo x >> '"$C"'; exit 7' >/dev/null; rc=$?
check "a broken probe is not a verdict" "$rc" 64
[ "$bad" = 0 ] && { echo "probe-with-budget self-test: 5 passed"; exit 0; }
echo "probe-with-budget self-test: FAILED ($bad)"; exit 1
