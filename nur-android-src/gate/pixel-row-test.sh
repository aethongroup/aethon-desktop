#!/usr/bin/env bash
# The decision at the end of gate.sh, proved on fixtures rather than on a phone.
#
# Why this exists. On 2026-12-23 the parent ruled that a row needing a pixel is non-blocking when the
# guest's renderer is what failed, and that the draw-free rows stay blocking. That rule lives in one
# block at the tail of nur-android-src/gate/gate.sh, and the whole value of it is which branch each
# state takes - a branch nobody has watched fire is a branch that may not work, and this one decides
# whether a shipped product publishes.
#
# The block is EXTRACTED from gate.sh, not copied: a copy would pass while the file it is meant to
# prove drifted. The extraction is asserted non-empty first, because a test that reads nothing and
# passes is the failure this file is written against.
#
# No adb, no emulator, no network: the block reads counters and one log file.
#
# usage: bash nur-android-src/gate/pixel-row-test.sh
# exit: 0 every case took its branch | 1 a case took the wrong one | 3 the block could not be extracted
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
GATE="$HERE/gate.sh"
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
FAILS=0
case_pass() { echo "PASS: $*"; }
case_fail() { echo "FAIL: $*"; FAILS=$((FAILS + 1)); }

# The tail block, from the FAILS branch to the closing DONE, taken out of the file itself.
awk '/^if \[ "\$\{FAILS:-0\}" != 0 \]; then$/,/^echo "DONE"$/' "$GATE" > "$T/block.sh"
if [ ! -s "$T/block.sh" ]; then
  echo "COULD-NOT-RUN: the decision block was not found in $GATE, so nothing here was proved"
  exit 3
fi
grep -q 'NM_DRAW' "$T/block.sh" || { echo "COULD-NOT-RUN: the extracted block does not carry the renderer branch, so this test would prove a rule that is not in the file"; exit 3; }
echo "extracted $(wc -l < "$T/block.sh") line(s) from $GATE"

# run <fails> <nm> <nm_draw> <tile lines> -> exit code; output in $T/out
run() {
  local fails=$1 nm=$2 nmdraw=$3 tile=$4
  : > "$T/log.txt"
  local i=0
  while [ "$i" -lt "$tile" ]; do echo "E chromium: [ERROR:tile_manager.cc(833)] WARNING: tile memory limits exceeded" >> "$T/log.txt"; i=$((i + 1)); done
  mkdir -p "$T/run" && cd "$T/run" || return 1
  rm -rf ev
  GATE_LOGCAT="$T/log.txt" FAILS="$fails" NM="$nm" NM_DRAW="$nmdraw" FOCUS_FAULT=0 \
    bash -c 'set -u; SPLIT_FAIL=0; '"$(cat "$T/block.sh")" > "$T/out" 2>&1
  local rc=$?
  cd - >/dev/null || true
  return $rc
}

run 1 0 0 0; rc=$?
[ "$rc" = 1 ] && case_pass "a red row exits 1" || case_fail "a red row exited $rc, wanted 1"

run 0 1 0 0; rc=$?
[ "$rc" = 3 ] && case_pass "a draw-free row that could not be measured exits 3" || case_fail "a draw-free unmeasured row exited $rc, wanted 3"

run 0 0 1 72; rc=$?
if [ "$rc" = 0 ]; then
  case_pass "a row that needs the renderer, on a guest whose renderer failed 72 times, exits 0"
else
  case_fail "the renderer-fault case exited $rc, wanted 0: $(tail -3 "$T/out")"
fi
if grep -q 'tile memory limits exceeded' "$T/out" && grep -q 'non-blocking' "$T/out"; then
  case_pass "the non-blocking branch says which fault it saw and that it is not blocking"
else
  case_fail "the non-blocking branch did not name the renderer fault: $(tail -3 "$T/out")"
fi
if [ -s "$T/run/ev/pixel-not-photographed.txt" ] && grep -q 'لم تُصوَّر' "$T/run/ev/pixel-not-photographed.txt" && grep -q 'was not photographed' "$T/run/ev/pixel-not-photographed.txt"; then
  case_pass "the sentence for the release body is written in Arabic and in English"
else
  case_fail "the release-body sentence is missing or is not in both languages"
fi

run 0 0 1 0; rc=$?
[ "$rc" = 3 ] && case_pass "the same row with no renderer fault in the log exits 3, so a page the app failed to draw still blocks" || case_fail "the no-fault case exited $rc, wanted 3"

run 0 0 0 72; rc=$?
[ "$rc" = 0 ] && case_pass "a clean run exits 0" || case_fail "a clean run exited $rc, wanted 0"

if [ "$FAILS" = 0 ]; then
  echo "pixel-row test: 7 cases, none of them needing a device"
  exit 0
fi
echo "pixel-row test: $FAILS case(s) took the wrong branch"
exit 1
