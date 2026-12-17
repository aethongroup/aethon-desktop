#!/usr/bin/env bash
# The three rules, planted: an exact allowance passes, an unlisted row refuses, a FAIL refuses even when
# the unmeasured rows are all listed, and a gate that names no row refuses.
set -uo pipefail
cd "$(dirname "$0")"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
mk() { printf '%s\n' "$@" > "$TMP/g.sh"; }
run() { bash ./gate-allowance.sh "$1" -- bash "$TMP/g.sh" > "$TMP/out" 2>&1; echo $?; }
fail=0
check() { if [ "$3" = "$2" ]; then echo "PASS: $1 -> $3"; else echo "FAIL: $1 should exit $2 and exited $3"; sed -n '1,4p' "$TMP/out" | sed 's/^/      /'; fail=1; fi; }

mk 'echo "VERDICT: PASS"; echo "NOT MEASURED [weborigin evidence] no probe=weborigin line"; exit 3'
check "the named row is allowed" 0 "$(run 'weborigin evidence')"
check "an empty allowance refuses the same gate" 3 "$(run '')"
check "a different row in the allowance refuses" 3 "$(run 'something else')"

mk 'echo "NOT MEASURED [weborigin evidence] x"; echo "FAIL: the page drew nothing"; exit 3'
check "a FAIL refuses even with the row named" 1 "$(run 'weborigin evidence')"

mk 'echo "NOT MEASURED [a] x"; echo "NOT MEASURED [b] y"; exit 3'
check "one named and one not refuses" 3 "$(run 'a')"

mk 'echo "COULD-NOT-MEASURE - [recording frames] no launch surface"; exit 3'
check "a COULD-NOT-MEASURE row is nameable too" 0 "$(run 'recording frames')"

mk 'exit 3'
check "a gate that names no row refuses" 3 "$(run 'anything')"

mk 'exit 1'
check "a non-3 exit is never allowed" 1 "$(run 'anything')"

[ "$fail" = "0" ] && echo "gate allowance: 7 passed" || { echo "gate allowance: FAILED"; exit 1; }
