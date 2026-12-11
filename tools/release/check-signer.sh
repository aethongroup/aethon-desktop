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
# Exit: 0 the certificate is the expected one, 1 it is a different key, 3 the check could not measure
#       (no APK, no fingerprint, no apksigner, no readable certificate). 1 means one thing only.
set -u

# --- self-test -----------------------------------------------------------------------------------
# A checker that has never said no is a checker nobody knows. These cases run with a stand-in
# apksigner and a certificate blob, so they need no APK, no Android SDK and no network.
selftest() {
  FIX=$(cd "$(dirname "$0")" && pwd)/fixtures
  TMP=$(mktemp -d)
  cat > "$TMP/apksigner" <<'SH'
#!/usr/bin/env bash
cat "$SIGNER_BLOB"
SH
  chmod +x "$TMP/apksigner"
  : > "$TMP/not-an-apk"
  FP=$(sed -n 's/.*SHA-256 digest: //p' "$FIX/cert-recorded.txt")
  pass=0; fail=0
  case_run() {  # name expected-exit blob expected-fingerprint apk
    local name=$1 want=$2 blob=$3 fp=$4 apk=$5 got
    SIGNER_BLOB="$blob" PATH="$TMP:$PATH" ANDROID_HOME="" ANDROID_SDK_ROOT=""       bash "$0" "$apk" "$fp" >/dev/null 2>&1
    got=$?
    if [ "$got" = "$want" ]; then pass=$((pass+1)); echo "PASS self-test: $name (exit $got)"
    else fail=$((fail+1)); echo "FAIL self-test: $name expected $want, got $got"; fi
  }
  case_run "the recorded certificate passes"            0 "$FIX/cert-recorded.txt" "$FP" "$TMP/not-an-apk"
  case_run "one byte changed is another key"            1 "$FIX/cert-one-byte-changed.txt" "$FP" "$TMP/not-an-apk"
  case_run "a missing APK cannot be measured"           3 "$FIX/cert-recorded.txt" "$FP" "$TMP/absent.apk"
  case_run "no readable certificate cannot be measured" 3 /dev/null "$FP" "$TMP/not-an-apk"
  case_run "no expected fingerprint cannot be measured" 3 "$FIX/cert-recorded.txt" "" "$TMP/not-an-apk"
  rm -rf "$TMP"
  echo "self-test: $pass passed, $fail failed"
  [ "$fail" -eq 0 ] || { echo "FAIL self-test: the checker cannot be trusted until these pass"; exit 1; }
  exit 0
}
if [ "${1:-}" = "--self-test" ]; then selftest; fi

APK=${1:-}
WANT=$(printf '%s' "${2:-}" | tr -d ':' | tr 'A-Z' 'a-z')
test -n "$APK" || { echo "COULD-NOT-RUN: usage: check-signer.sh <apk> <expected-sha256>"; exit 3; }
test -f "$APK" || { echo "COULD-NOT-RUN: no APK at $APK"; exit 3; }
test -n "$WANT" || { echo "COULD-NOT-RUN: no expected fingerprint given - a check that cannot name the key is not a check"; exit 3; }

AS=$(ls "${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/android-sdk}}"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1)
[ -n "$AS" ] || AS=$(command -v apksigner || true)
test -n "$AS" || { echo "COULD-NOT-RUN: no apksigner found"; exit 3; }

GOT=$("$AS" verify --print-certs "$APK" 2>/dev/null | sed -n 's/.*certificate SHA-256 digest: //p' | head -1 | tr -d ':' | tr 'A-Z' 'a-z')
DN=$("$AS" verify --print-certs "$APK" 2>/dev/null | sed -n 's/.*certificate DN: //p' | head -1)
echo "apk:      $APK"
echo "signer:   $DN"
echo "got:      $GOT"
echo "expected: $WANT"
test -n "$GOT" || { echo "COULD-NOT-RUN: $APK carries no readable certificate"; exit 3; }
if [ "$GOT" != "$WANT" ]; then
  echo "FAIL: signed by $GOT, not by $WANT - this build cannot install over the app already on the phone"
  exit 1
fi
echo "PASS: signed by the recorded key"
