#!/bin/sh
# Does the hold gate decide what it claims? Four cases, each one a run that happened or must happen.
#
#   1. no entry, tree 1.0.43, store serves 1.0.41        -> publish   (run 50819699972, which published 1.0.43)
#   2. entry names 1.0.42, tree 1.0.42, serves 1.0.41    -> publish   (run 50819103718: this is the deploy the old
#                                                                     switch swallowed; under a target it is the move)
#   3. entry names 1.0.42, tree 1.0.43, serves 1.0.41    -> skip, and say which versions disagreed
#   4. entry names 1.0.43, tree 1.0.44, serves 1.0.43    -> skip (standing still where the hold put it)
#   5. unreadable holds file                             -> COULD-NOT-RUN, exit 3, never a pass
set -u
GATE=${1:-tools/ci/almahdy-hold-gate.sh}
T=$(mktemp -d)
FAIL=0
mk() { printf '%s' "$2" > "$T/$1"; }
mk nv.json '{"product":"almahdy","version":"1.0.43","b":"almahdy-1.0.43"}'
mk nv42.json '{"product":"almahdy","version":"1.0.42","b":"almahdy-1.0.42"}'
mk nv44.json '{"product":"almahdy","version":"1.0.44","b":"almahdy-1.0.44"}'
mk empty.json '{"holds":{}}'
mk h42.json '{"holds":{"almahdy":{"version":"1.0.42","since":"2026-12-21T16:11:00+02:00","reason":"r","release_when":"w"}}}'
mk h43.json '{"holds":{"almahdy":{"version":"1.0.43","since":"2026-12-21T16:17:00+02:00","reason":"r","release_when":"w"}}}'
mk h44.json '{"holds":{"almahdy":{"version":"1.0.44","since":"2026-12-21T16:40:00+02:00","reason":"r","release_when":"w"}}}'
mk broken.json 'not json at all'

check() { # name expect_held expect_exit holds tree served must_say
  name=$1; want=$2; wexit=$3; holds=$4; tree=$5; served=$6; say=$7
  out=$(GITHUB_OUTPUT=$T/go.txt sh "$GATE" --holds "$T/$holds" --tree "$T/$tree" --dest production --served "$served" 2>&1)
  code=$?
  got=$(grep -c "^held=$want$" "$T/go.txt" 2>/dev/null || echo 0)
  : > "$T/go.txt"
  ok=1
  [ "$code" = "$wexit" ] || ok=0
  [ "$want" = "COULD-NOT-RUN" ] || [ "$got" = "1" ] || ok=0
  printf '%s' "$out" | grep -q "$say" || ok=0
  if [ "$ok" = "1" ]; then echo "ok   $name"; else echo "FAIL $name (exit $code, held=$got)"; printf '%s\n' "$out" | sed 's/^/       /'; FAIL=1; fi
}
check "no entry publishes"                false 0 empty.json nv.json  1.0.41 "may publish"
check "hold naming the tree publishes"    false 0 h42.json   nv42.json 1.0.41 "one move"
check "hold naming another version skips" true  0 h42.json   nv.json  1.0.41 "no tree here is cutting 1.0.42"
check "store already at the hold skips"   true  0 h43.json   nv44.json 1.0.43 "already serves 1.0.43"
check "unreadable holds is could-not-run" COULD-NOT-RUN 3 broken.json nv.json 1.0.41 "COULD-NOT-RUN"
[ "$FAIL" = "0" ] && echo "HOLD GATE OK: all 5 cases passed" || { echo "HOLD GATE FAILED"; exit 1; }
