#!/usr/bin/env bash
# Does the keystore a lane signs with hold the certificate this repository has on record?
#
# A signing key cannot be replaced: an APK signed with a different key cannot install over an app already on a
# phone. So the question a lane must answer before it publishes is not "did the build succeed" but "is this the
# same identity that signed the last one", and the only way to answer it is to read the certificate out of the
# keystore and compare it to the fingerprint on record - whole, not by prefix, and not by eye.
#
# The recorded value lives in tools/release/signing-identities.json, beside the lane, so a person can check it
# without hunting through secrets. Nothing here prints key material: an alias, a fingerprint and a byte count.
#
# usage: check-signing-identity.sh --keystore FILE --storepass-env VAR --alias ALIAS --expect-sha256 FP
#        check-signing-identity.sh --self-test
# exit: 0 the keystore holds the recorded certificate; 1 it holds another one, named; 3 could not measure.
set -uo pipefail

norm() { printf '%s' "$1" | tr -d ':' | tr '[:lower:]' '[:upper:]' | tr -d '[:space:]'; }

verdict() {  # <got> <want>
  local got want
  got=$(norm "$1"); want=$(norm "$2")
  if [ -z "$got" ]; then
    echo "COULD-NOT-RUN: the keystore's certificate fingerprint could not be read, so whether it is the recorded identity was not measured"
    return 3
  fi
  if [ -z "$want" ]; then
    echo "COULD-NOT-RUN: no expected certificate SHA-256 was given, so there is nothing to compare the keystore against"
    return 3
  fi
  if [ "$got" = "$want" ]; then
    echo "PASS: the keystore holds the recorded certificate (SHA-256 $2)"
    return 0
  fi
  echo "FAIL: the keystore holds a DIFFERENT certificate from the one on record."
  echo "      on record: $2"
  echo "      this file: $1"
  echo "      A package signed with this keystore cannot install over the app already on a phone. Do not publish."
  return 1
}

self_test() {
  local dir ok=0 total=0 rc fp
  dir=$(mktemp -d)
  if ! command -v keytool >/dev/null 2>&1; then
    echo "COULD-NOT-RUN: no keytool here, so the comparison could not be proved"
    return 3
  fi
  keytool -genkeypair -keystore "$dir/a.p12" -storetype PKCS12 -storepass 'selftest-only' \
    -keypass 'selftest-only' -alias t -keyalg RSA -keysize 2048 -validity 2 \
    -dname "CN=self-test" >/dev/null 2>&1 || { echo "COULD-NOT-RUN: keytool could not make a throwaway key"; return 3; }
  fp=$(keytool -list -v -keystore "$dir/a.p12" -storepass 'selftest-only' -alias t 2>/dev/null \
        | sed -n 's/.*SHA256: //p' | head -1)
  [ -n "$fp" ] || { echo "COULD-NOT-RUN: the throwaway keystore's fingerprint could not be read"; return 3; }
  total=$((total+1)); verdict "$fp" "$fp" >/dev/null; rc=$?
  if [ "$rc" = 0 ]; then ok=$((ok+1)); echo "PASS self-test: the recorded fingerprint matches (exit 0)"; else echo "FAIL self-test: a matching fingerprint was refused (exit $rc)"; fi
  total=$((total+1)); verdict "$fp" "AA:BB" >/dev/null; rc=$?
  if [ "$rc" = 1 ]; then ok=$((ok+1)); echo "PASS self-test: a different fingerprint is refused and named (exit 1)"; else echo "FAIL self-test: a mismatch was not refused (exit $rc)"; fi
  total=$((total+1)); verdict "" "$fp" >/dev/null; rc=$?
  if [ "$rc" = 3 ]; then ok=$((ok+1)); echo "PASS self-test: a keystore whose fingerprint cannot be read is could-not-run (exit 3)"; else echo "FAIL self-test: an unreadable keystore was not could-not-run (exit $rc)"; fi
  # THE COLONS AND THE CASE MUST NOT DECIDE IT. A fingerprint written in lower case without colons is the same
  # certificate, and a comparison that said otherwise would refuse a correct key for its spelling.
  total=$((total+1)); verdict "$(printf '%s' "$fp" | tr -d ':' | tr 'A-F' 'a-f')" "$fp" >/dev/null; rc=$?
  if [ "$rc" = 0 ]; then ok=$((ok+1)); echo "PASS self-test: the same fingerprint in another spelling matches (exit 0)"; else echo "FAIL self-test: spelling changed the verdict (exit $rc)"; fi
  rm -rf "$dir"
  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

KS=""; ENVNAME=""; ALIAS=""; EXPECT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --keystore) KS="$2"; shift 2 ;;
    --storepass-env) ENVNAME="$2"; shift 2 ;;
    --alias) ALIAS="$2"; shift 2 ;;
    --expect-sha256) EXPECT="$2"; shift 2 ;;
    *) echo "unknown argument: $1"; exit 3 ;;
  esac
done

command -v keytool >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no keytool on this machine, so the certificate was not read"; exit 3; }
[ -f "$KS" ] || { echo "COULD-NOT-RUN: no keystore at $KS, so nothing was measured"; exit 3; }
[ -n "$ENVNAME" ] || { echo "COULD-NOT-RUN: no --storepass-env, so the keystore could not be opened"; exit 3; }
STOREPASS=$(eval "printf '%s' \"\${$ENVNAME:-}\"")
[ -n "$STOREPASS" ] || { echo "COULD-NOT-RUN: $ENVNAME is empty, so the keystore could not be opened and nothing is claimed about it"; exit 3; }

echo "keystore: $KS ($(stat -c%s "$KS") bytes)"
echo "alias: $ALIAS"
OUT=$(keytool -list -v -keystore "$KS" -storepass "$STOREPASS" -alias "$ALIAS" 2>&1) || {
  echo "COULD-NOT-RUN: keytool could not read alias $ALIAS in this keystore: $(printf '%s' "$OUT" | tail -1)"
  exit 3
}
GOT=$(printf '%s\n' "$OUT" | sed -n 's/.*SHA256: //p' | head -1)
verdict "$GOT" "$EXPECT"
