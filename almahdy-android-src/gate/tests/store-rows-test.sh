#!/usr/bin/env bash
# The store-shaped rows, proved both ways: a publishing store has no fixture account, and a run that
# measured it must not report the rows that need one as its own failure.
#
# Why this exists. On 2026-12-16 a publish dispatch against almahdy-store.pages.dev measured 20 rows and
# refused to call itself a pass on nine it could not resolve, six of them because there is no fixture
# account on the yard's real store and there never will be - a fixture in production is not something
# this project does. The verdict was honest and the release could not happen, which is the same shape as
# a gate that lies, one step later. The measuring store and the publishing store are now two runs: the
# gate store, which is disposable and carries the fixture, judges the session rows; a publishing run
# records them as not applicable, by name, and a publish requires the gate-store run for the same cut.
#
# This test holds the first half of that. It extracts the row helpers from run.sh - the same way
# row-inputs-test.sh does, so it tests the code that runs rather than a copy - and asserts:
#   1. on the publishing store a fixture row is NOT-APPLICABLE, says which store, and says where it is
#      judged instead;
#   2. on the gate store the same call is still COULD-NOT-MEASURE with its own sentence untouched, so
#      nothing about the store that does have a fixture changed;
#   3. a store nobody named is not treated as the publishing store: unknown behaves as before;
#   4. modern_api() reads the device's own level, and an unreadable level is not "modern".
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
SRC=almahdy-android-src/gate/run.sh
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

awk '/^inp\(\) \{/{f=1} f{print} f&&/^\}$/{exit}' "$SRC" > "$TMP/defs.sh"
awk '/^row\(\) \{/{f=1} f{print} f&&/^\}$/{exit}' "$SRC" >> "$TMP/defs.sh"
awk '/^fixture_row\(\) \{/{f=1} f{print} f&&/^\}$/{exit}' "$SRC" >> "$TMP/defs.sh"
awk '/^device_sdk\(\) /{f=1} f{print} f&&/^\}$/{exit}' "$SRC" >> "$TMP/defs.sh"
awk '/^modern_api\(\) \{/{f=1} f{print} f&&/^\}$/{exit}' "$SRC" >> "$TMP/defs.sh"
# The derivation itself, not just the flag: which store kind turns the fixture rows off is the decision
# this test is about, so it is extracted and exercised rather than assumed.
awk '/^STORE_KIND=\$\{ALMAHDY_STORE_KIND:-unknown\}$/{f=1} f{print} f&&/NO_FIXTURE=1$/{exit}' "$SRC" >> "$TMP/defs.sh"
grep -q 'NO_FIXTURE=1' "$TMP/defs.sh" || { echo "FAIL: the store-kind derivation was not found in $SRC, so this test measured nothing"; exit 1; }
for fn in inp row fixture_row device_sdk modern_api; do
  grep -q "^$fn() " "$TMP/defs.sh" || { echo "FAIL: $fn() was not found in $SRC, so this test measured nothing"; exit 1; }
done

fail=0
# call <ALMAHDY_STORE_KIND> <SITE_HOST> -> prints the row line the helpers produce, with the flag
# derived from the store kind exactly as run.sh derives it
call() {
  ( ROWS="$TMP/rows.txt"; : > "$ROWS"
    ALMAHDY_STORE_KIND="$1"; SITE_HOST="$2"; SITE=${3:-}
    . "$TMP/defs.sh"
    fixture_row "login log:read" "the page did not accept the fixture sign-in" ) 2>"$TMP/err.txt"
}

out=$(call publish almahdy-store.pages.dev)
case "$out" in
  "NOT-APPLICABLE: [login log: read] the page did not accept the fixture sign-in (not judged here: this run measured the publishing store almahdy-store.pages.dev"*)
    echo "PASS: on the publishing store the row is not-applicable, names the store and where it is judged instead" ;;
  *) echo "FAIL: a publishing store did not record the fixture row as not-applicable: $out"; fail=1 ;;
esac
grep -q 'gate store for the same cut' <<< "$out" || { echo "FAIL: the not-applicable row does not say where the row is judged"; fail=1; }

out=$(call gate almahdy-store-gate.pages.dev)
case "$out" in
  "COULD-NOT-MEASURE: [login log: read] the page did not accept the fixture sign-in"*)
    echo "PASS: on the gate store the same row is still could-not-measure, in its own words" ;;
  *) echo "FAIL: the gate store's row changed shape: $out"; fail=1 ;;
esac
grep -q 'NOT-APPLICABLE' <<< "$out" && { echo "FAIL: a gate-store row was recorded not-applicable"; fail=1; }

# Unknown is not publish. A run whose store kind nobody set must behave exactly as the gate did before
# the split, or a dispatch that forgets the variable would quietly excuse the session rows.
out=$(call "" "")
case "$out" in
  "COULD-NOT-MEASURE: [login log: read] "*) echo "PASS: an unnamed store is not treated as the publishing store" ;;
  *) echo "FAIL: an unnamed store changed the row: $out"; fail=1 ;;
esac

# modern_api() against a stub adb: 33 is modern, 30 is not, and an empty answer is not modern either -
# a level nobody could read must not retire a row.
mkdir -p "$TMP/bin"
adb_stub() { printf '#!/bin/sh\necho "%s"\n' "$1" > "$TMP/bin/adb"; chmod +x "$TMP/bin/adb"; }
for pair in "33 yes" "34 yes" "30 no" "29 no" "'' no"; do
  level=${pair% *}; want=${pair#* }
  if [ "$level" = "''" ]; then printf '#!/bin/sh\nexit 0\n' > "$TMP/bin/adb"; chmod +x "$TMP/bin/adb"
  else adb_stub "$level"; fi
  got=$( ( PATH="$TMP/bin:$PATH"; . "$TMP/defs.sh"; if modern_api; then echo yes; else echo no; fi ) )
  if [ "$got" = "$want" ]; then
    echo "PASS: an API level of ${level} is judged ${want}"
  else
    echo "FAIL: an API level of ${level} was judged ${got}, wanted ${want}"; fail=1
  fi
done

[ "$fail" = "0" ] && echo "PASS: the fixture rows follow the store, unknown is not publish, and a launch row is retired only on an API level that was actually read"
exit "$fail"
