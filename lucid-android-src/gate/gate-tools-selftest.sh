#!/usr/bin/env bash
# Planted faults for the tools guard in device-gate.sh.
#
# The defect this exists for: a gate that shells out to a program it has not checked fails from inside a
# measurement, and "command not found" then reads like a finding about the app. So each program the gate calls
# is removed on purpose, one at a time, and the gate must stop with exit 3 and name the one that is missing.
# A guard nobody has seen fire is not a guard.
#
# A program this machine does not have is still planted as absent, and every OTHER program is stubbed if it is
# missing, so each guard is exercised on any machine rather than skipped into silence.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
GATE="$HERE/device-gate.sh"
PROGS="python3 adb awk sed grep cut tr sort tail head wc unzip sha256sum stat find mktemp sleep cat"
n=0; bad=0; skipped=0
for missing in $PROGS; do
  d=$(mktemp -d)
  for p in $PROGS; do
    [ "$p" = "$missing" ] && continue
    if command -v "$p" >/dev/null 2>&1; then
      ln -s "$(command -v "$p")" "$d/$p"
    else
      # A STUB, SO THE FAULT CAN BE PLANTED ON A MACHINE THAT ALREADY LACKS THE PROGRAM. Without this, a box
      # with no adb stops at adb for every case and the other guards are never exercised - which is the same
      # "the check could not run" silence this file exists to catch.
      printf '#!/bin/sh\nexit 0\n' > "$d/$p"; chmod +x "$d/$p"
    fi
  done
  out=$(env PATH="$d" APK=/tmp/none.apk /bin/bash "$GATE" 2>&1); rc=$?
  n=$((n+1))
  case "$missing" in
    python3|awk) want="COULD-NOT-RUN: $missing is not on this machine" ;;
    *)           want="COULD-NOT-RUN: $missing is not on PATH" ;;
  esac
  if [ "$rc" != 3 ]; then
    bad=$((bad+1)); echo "FAIL ${missing} removed: exit $rc, wanted 3 :: $(printf '%s' "$out" | tail -1)"
  elif ! printf '%s' "$out" | grep -qF "$want"; then
    bad=$((bad+1)); echo "FAIL ${missing} removed: exit 3 but it did not say '$want' :: $(printf '%s' "$out" | tail -1)"
  else
    echo "ok   ${missing} removed -> exit 3 naming it"
  fi
  rm -rf "$d"
done
# AND WITH EVERYTHING PRESENT THE GUARD IS SILENT AND SAYS SO.
d=$(mktemp -d)
for p in $PROGS; do
  if command -v "$p" >/dev/null 2>&1; then ln -s "$(command -v "$p")" "$d/$p"; else printf '#!/bin/sh\nexit 0\n' > "$d/$p"; chmod +x "$d/$p"; fi
done
out=$(env PATH="$d" APK=/tmp/none.apk /bin/bash "$GATE" --tools-check 2>&1); rc=$?
rm -rf "$d"
n=$((n+1))
if [ "$rc" = 0 ] && printf '%s' "$out" | grep -qF "every program this gate calls is on PATH"; then
  echo "ok   every program present -> exit 0 and says so"
else
  bad=$((bad+1)); echo "FAIL with every program present the guard answered exit $rc :: $(printf '%s' "$out" | tail -1)"
fi
if [ "$bad" -ne 0 ]; then echo "gate-tools selftest: $bad of $n case(s) failed"; exit 1; fi
echo "gate-tools selftest: $n/$n case(s) behaved ($skipped program(s) skipped, not on this machine)"
