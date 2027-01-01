#!/usr/bin/env bash
# Planted cases for the paint row: the number must be able to say zero.
#
# The defect this exists for: the row passed or failed on a count of story cards, and the home of the
# direction the user chose draws six spheres and no story card. On 1.0.23 (run 53155802127) it failed a
# home that had painted, with "the page reported cards='0', so the home screen was empty". A row that
# reads one number about one kind of screen will be wrong about every other kind, and the fix must not
# be a green light that cannot go red - so the third case below is a page that really did paint nothing.
#
#   bash nur-android-gate/paint-row-test.sh      exit 0 all cases behave, 1 one did not
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FAILS=0; CASES=0
case_() { CASES=$((CASES+1)); }
ok()  { echo "PASS: $1"; }
bad() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }

# the two reporters device.sh uses, so the function under test runs unchanged
note() { NOTE="$1"; }
fail() { FAILED=1; NOTE="$1"; }

# pull paint_verdict out of device.sh rather than copying it: a copy would drift and this test would
# then be about the copy
eval "$(sed -n '/^paint_verdict() {/,/^}/p' "$HERE/device.sh")"

NOTE=""; RC=0
# run in this shell, not a subshell: the message the row would print is half the evidence
run() { NOTE=""; FAILED=0; paint_verdict "$1"; RC=$FAILED; }

case_
run 'probe home-painted ms=812 cards=0 tiles=13 build=nur-web-v321'
[ "$RC" = 0 ] && ok "a home of tiles and no story cards passes, and says tiles" || bad "the direction home was called empty ($NOTE)"
echo "      -> $NOTE"

case_
run 'probe home-painted ms=980 cards=110 tiles=117 build=nur-web-v321'
[ "$RC" = 0 ] && ok "a home with both counts passes" || bad "a home with both counts was called empty ($NOTE)"
echo "      -> $NOTE"

case_
run 'probe home-painted ms=1200 cards=0 tiles=0 build=nur-web-v321'
[ "$RC" = 1 ] && ok "a page that painted neither tiles nor cards fails" || bad "an empty page passed the paint row ($NOTE)"
echo "      -> $NOTE"

case_
run 'probe home-painted ms=700 cards=90 build=nur-web-v297'
[ "$RC" = 0 ] && ok "a build that reports no tile count and drew story cards still passes" || bad "the older build's line was called empty ($NOTE)"
echo "      -> $NOTE"

case_
run 'probe home-painted ms=700 cards=0 build=nur-web-v297'
[ "$RC" = 1 ] && ok "an older build that drew no card and reports no tiles fails" || bad "an old empty home passed ($NOTE)"
echo "      -> $NOTE"

echo
if [ "$FAILS" != 0 ]; then echo "FAIL: $FAILS case(s) did not behave as they say they do"; exit 1; fi
echo "PASS: $CASES planted case(s)"
