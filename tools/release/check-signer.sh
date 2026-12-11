#!/usr/bin/env bash
# check-signer.sh <apk> <expected-sha256>
#
# Reads the certificate out of an APK and refuses when it is not the recorded one.
#
# Why: the certificate is the app's identity, and Android installs an update only when the key
# matches. A build signed by another key cannot install over the app on the phone - the phone says
# "App not installed" and the old app stays. Measured on FERRY 2026-12-11: three builds, three
# certificates, and the fixed APK could not install over the broken one.
#
# Exit: 0 the certificate is the expected one, 1 it is not, 2 the APK carries no readable certificate.
set -u
APK=${1:-}
WANT=$(printf '%s' "${2:-}" | tr -d ':' | tr 'A-Z' 'a-z')
test -n "$APK" || { echo "usage: check-signer.sh <apk> <expected-sha256>"; exit 2; }
test -f "$APK" || { echo "FAIL: no APK at $APK"; exit 2; }
test -n "$WANT" || { echo "FAIL: no expected fingerprint given - a check that cannot name the key is not a check"; exit 2; }

AS=$(ls "${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/android-sdk}}"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1)
[ -n "$AS" ] || AS=$(command -v apksigner || true)
test -n "$AS" || { echo "FAIL: no apksigner found"; exit 2; }

GOT=$("$AS" verify --print-certs "$APK" 2>/dev/null | sed -n 's/.*certificate SHA-256 digest: //p' | head -1 | tr -d ':' | tr 'A-Z' 'a-z')
DN=$("$AS" verify --print-certs "$APK" 2>/dev/null | sed -n 's/.*certificate DN: //p' | head -1)
echo "apk:      $APK"
echo "signer:   $DN"
echo "got:      $GOT"
echo "expected: $WANT"
test -n "$GOT" || { echo "FAIL: $APK carries no readable certificate"; exit 2; }
if [ "$GOT" != "$WANT" ]; then
  echo "FAIL: signed by $GOT, not by $WANT - this build cannot install over the app already on the phone"
  exit 1
fi
echo "PASS: signed by the recorded key"
