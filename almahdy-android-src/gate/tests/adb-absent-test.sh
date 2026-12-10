#!/usr/bin/env bash
# The guard that stops a missing adb from arriving as an empty inset, proved both ways.
#
# It reads the guard out of opening.sh itself rather than a copy, so the test cannot pass on text
# that is not the text the gate runs.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
SRC=almahdy-android-src/gate/opening.sh
GUARD=$(awk '/COULD NOT RUN: adb is not on this machine/{print prev; print; exit} {prev=$0}' "$SRC")
[ -n "$GUARD" ] || { echo "FAIL: the adb guard is not in $SRC"; exit 1; }

# 1. adb absent: the guard must name the tool and stop with 3, and must not fall through.
TMP=$(mktemp -d)
mkdir -p "$TMP/bin"
OUT=$(PATH="$TMP/bin" /bin/bash -c "$GUARD
echo GUARD_FELL_THROUGH" 2>&1); RC=$?
printf '%s\n' "$OUT" | sed 's/^/  adb absent: /'
if [ "$RC" = 3 ] && printf '%s' "$OUT" | grep -q 'adb is not on this machine' && ! printf '%s' "$OUT" | grep -q GUARD_FELL_THROUGH; then
  echo "PASS: with no adb the guard names the tool and exits 3"
else
  echo "FAIL: with no adb the guard did not name the tool and exit 3 (rc=$RC)"; exit 1
fi

# 2. adb present: the guard must let the block run, silently.
printf '#!/bin/sh\nexit 0\n' > "$TMP/bin/adb"; chmod +x "$TMP/bin/adb"
OUT=$(PATH="$TMP/bin:/usr/bin:/bin" /bin/bash -c "$GUARD
echo GUARD_FELL_THROUGH" 2>&1); RC=$?
printf '%s\n' "$OUT" | sed 's/^/  adb present: /'
if [ "$RC" = 0 ] && printf '%s' "$OUT" | grep -q GUARD_FELL_THROUGH && ! printf '%s' "$OUT" | grep -q 'COULD NOT RUN'; then
  echo "PASS: with adb present the guard says nothing and the block runs"
else
  echo "FAIL: with adb present the guard blocked the block (rc=$RC)"; exit 1
fi
rm -rf "$TMP"
