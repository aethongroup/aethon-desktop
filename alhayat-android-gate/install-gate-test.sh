#!/usr/bin/env bash
# THE REFUSALS, PROVED BEFORE AN EMULATOR IS SPENT.
#
# A gate that only runs on a device cannot show that it refuses anything: a green run proves the
# happy path and nothing else, and the failure that cost two days of phone evidence was a refusal
# that never fired. Each case below is a value pair a real run produced, fed to the verdict function
# with no device, no adb and no APK. If any case stops producing its verdict, this script fails.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=install-gate.sh
. "$HERE/install-gate.sh"

BAD=0
check() {   # check <name> <expected-rc> <expected-substring> <args...>
  local name="$1" want_rc="$2" want_text="$3"; shift 3
  local out rc
  out=$(install_verdict "$@" 2>&1); rc=$?
  if [ "$rc" != "$want_rc" ]; then
    echo "FAIL: $name returned $rc, expected $want_rc"; echo "$out" | sed 's/^/    /'; BAD=$((BAD+1)); return
  fi
  if ! printf '%s' "$out" | grep -qF "$want_text"; then
    echo "FAIL: $name did not say '$want_text'"; echo "$out" | sed 's/^/    /'; BAD=$((BAD+1)); return
  fi
  echo "PASS: $name -> rc $rc, says '$want_text'"
}

PKG=com.datum.alhayat
# 1. the honest case: the APK is the build asked for, the device carries it, the bytes match
check "the build asked for, installed and matching" 0 "PASS: the device carries $PKG versionCode 10671" \
  "$PKG" 10671 10671 "$PKG" 10671 aaaa aaaa

# 2. THE CASE THAT COST TWO DAYS: the device still carries the retired 2.7.14 package
check "the device carries the old build" 1 "FAIL: the device reports versionCode 20714" \
  "$PKG" 10671 10671 "$PKG" 20714 aaaa aaaa

# 3. the device carries a different app entirely
check "the device carries another package" 1 "FAIL: the device carries package com.datum.other" \
  "$PKG" 10671 10671 com.datum.other 10671 aaaa aaaa

# 4. the APK is not the build the pass was asked for - refused before anything is installed
check "the APK is not the build asked for" 1 "FAIL: the APK is versionCode 10670 and this pass was asked for 10671" \
  "$PKG" 10670 10671 "$PKG" 10670 aaaa aaaa

# 5. the package on the device is not the bytes that were installed
check "the installed package is not the bytes" 1 "FAIL: the package on the device hashes to bbbb" \
  "$PKG" 10671 10671 "$PKG" 10671 aaaa bbbb

# 6. a version that cannot be read is COULD-NOT-RUN, not a pass
check "the APK's version cannot be read" 3 "COULD-NOT-RUN: the APK's versionCode could not be read" \
  "$PKG" "" 10671 "$PKG" 10671 aaaa aaaa

# 7. a pass that names no expected version is COULD-NOT-RUN, not a pass
check "the pass names no expected version" 3 "COULD-NOT-RUN: this pass named no expected versionCode" \
  "$PKG" 10671 "" "$PKG" 10671 aaaa aaaa

# 8. the device cannot name a version at all
check "the device names no version" 3 "COULD-NOT-RUN: the device named no versionCode" \
  "$PKG" 10671 10671 "$PKG" "" aaaa aaaa

if [ "$BAD" -ne 0 ]; then
  echo "FAIL: $BAD of 8 refusal cases did not hold - the gate cannot be trusted to refuse"
  exit 1
fi
echo "PASS: all 8 cases produce their verdict, including a device carrying the retired build"
