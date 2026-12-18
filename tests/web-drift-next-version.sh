#!/usr/bin/env bash
# tools/release/next-above-tree.sh, proved in both directions and against a planted wrong answer.
#
# The fault this guards, measured 2026-12-18: web-drift computes the next version as the newest
# PUBLISHED tag plus one. ORION's document named orion-android-v0.5.2 while the tree was at 0.5.8
# (0.5.3, 0.5.4 and 0.5.7 are drafts), so the dispatcher asked a 0.5.8 tree to publish 0.5.3 and the
# version-agreement gate refused it - run 50391930139. The guard is only worth having if it says
# "not above" for exactly that pair, says "above" when the next version really is newer, and refuses
# to guess when the tree declares no comparable version.
#
#   bash tests/web-drift-next-version.sh     exit 0 = the guard answers the four cases it must
set -uo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT" || exit 1
GUARD="tools/release/next-above-tree.sh"
fails=0
pass() { echo "PASS $1"; }
fail() { echo "FAIL $1 :: $2"; fails=$((fails + 1)); }

[ -f "$GUARD" ] || { echo "FAIL: $GUARD is missing, so this fixture cannot check anything"; exit 1; }
bash -n "$GUARD" || { echo "FAIL: $GUARD does not parse"; exit 1; }

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

# A build file in the shape the fleet uses: versionName and versionCode on their own lines.
gradle() { # <path> <versionName>
  mkdir -p "$(dirname "$1")"
  printf 'android {\n    defaultConfig {\n        versionCode 508\n        versionName "%s"\n    }\n}\n' "$2" > "$1"
}

# expect <exit> <label> <build.gradle> <next-version>
expect() {
  local want=$1 label=$2 file=$3 next=$4 out rc
  out=$(bash "$GUARD" "$file" "$next" 2>&1)
  rc=$?
  if [ "$rc" = "$want" ]; then pass "$label (exit $rc: $out)"; else fail "$label" "wanted exit $want, got $rc: $out"; fi
}

gradle "$WORK/tree-0.5.8.gradle" 0.5.8
expect 4 "the measured pair: next 0.5.3 against a 0.5.8 tree is not above" "$WORK/tree-0.5.8.gradle" 0.5.3
expect 4 "equal is not above either: 0.5.8 against 0.5.8" "$WORK/tree-0.5.8.gradle" 0.5.8
expect 0 "a genuinely newer version: 0.5.9 against 0.5.8" "$WORK/tree-0.5.8.gradle" 0.5.9

# The answer must come from the tree, not from the number's shape: a tree far ahead is still ahead.
gradle "$WORK/tree-99.gradle" 99.0.0
expect 4 "a planted high tree refuses a small next version" "$WORK/tree-99.gradle" 0.5.9

# Two-digit segments, where a string compare would put 5.87.10 before 5.87.9.
gradle "$WORK/tree-5.87.9.gradle" 5.87.9
expect 0 "5.87.10 is above 5.87.9, which a plain string compare gets wrong" "$WORK/tree-5.87.9.gradle" 5.87.10

# LUCID's real tree carries a placeholder, not a version. Guessing from it would be worse than saying so.
gradle "$WORK/tree-stamped.gradle" 0.0.0-stamped-at-build
expect 3 "a stamped placeholder is could-not-run, not a comparison" "$WORK/tree-stamped.gradle" 0.5.9
expect 3 "a missing build file is could-not-run" "$WORK/nope/build.gradle" 0.5.9

# And the real ORION tree, so the fixture is anchored to the file the workflow will actually read.
if [ -f orion-android-src/app/build.gradle ]; then
  REAL=$(bash "$GUARD" orion-android-src/app/build.gradle 0.5.3 2>&1); RC=$?
  if [ "$RC" = 4 ]; then pass "the real orion tree refuses 0.5.3 (tree $REAL)"; else fail "the real orion tree" "wanted exit 4 for 0.5.3, got $RC: $REAL"; fi
  ABOVE=$(bash "$GUARD" orion-android-src/app/build.gradle 99.0.0 2>&1); RC=$?
  if [ "$RC" = 0 ]; then pass "the real orion tree accepts a version above it (tree $ABOVE)"; else fail "the real orion tree" "wanted exit 0 for 99.0.0, got $RC: $ABOVE"; fi
else
  fail "the real orion tree" "orion-android-src/app/build.gradle is missing"
fi

echo
if [ "$fails" -eq 0 ]; then echo "ALL PASS"; exit 0; fi
echo "$fails case(s) failed"; exit 1
