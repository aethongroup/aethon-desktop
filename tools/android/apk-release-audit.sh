#!/usr/bin/env bash
# Read a release APK's own manifest and certificate out of the file, rather than reasoning about the tree.
#
# A release manifest is not the debug one: `src/debug/AndroidManifest.xml` can add flags the release build never
# carries, and a build-time check that refuses a string outside src/debug proves the string is not in the debug tree,
# not that the release manifest lacks it. The only evidence is the artefact.
#
# usage: bash tools/android/apk-release-audit.sh <apk> [expected-cert-sha256]
#
# Asserts, on the packaged file:
#   usesCleartextTraffic is absent
#   INTERNET is present
#   REQUEST_INSTALL_PACKAGES is present
#   an update provider is declared (a FileProvider, by authority)
# And prints the signing certificate, which is the other half of "will this install over what is already there".
set -u

# Each refusal below, planted and fired. The tools that read an APK are stubbed, because the point is the
# direction of each check rather than aapt2's parsing: a guard nobody has seen refuse may not refuse at all.
self_test() {
  local dir bad=0 bin
  dir=$(mktemp -d); bin="$dir/bin"; mkdir -p "$bin"
  cat > "$bin/aapt2" <<'STUB'
#!/bin/bash
case "${CASE:-clean}" in
  clean)  printf 'E: manifest\n  A: android.permission.INTERNET\n  A: android.permission.REQUEST_INSTALL_PACKAGES\n  E: provider (line=40)\n    A: authorities\n' ;;
  cleartext) printf 'E: manifest\n  A: usesCleartextTraffic\n  A: android.permission.INTERNET\n  A: android.permission.REQUEST_INSTALL_PACKAGES\n  E: provider\n    A: authorities\n' ;;
  nointernet) printf 'E: manifest\n  A: android.permission.REQUEST_INSTALL_PACKAGES\n  E: provider\n    A: authorities\n' ;;
  noprovider) printf 'E: manifest\n  A: android.permission.INTERNET\n  A: android.permission.REQUEST_INSTALL_PACKAGES\n' ;;
esac
exit 0
STUB
  cat > "$bin/apksigner" <<'STUB'
#!/bin/bash
echo "Signer #1 certificate SHA-256 digest: ${CERT:-aaaa}"
exit 0
STUB
  chmod +x "$bin/aapt2" "$bin/apksigner"
  printf 'not-a-real-apk' > "$dir/x.apk"
  run() { # <label> <want> <case> [cert] [want-cert]
    local label=$1 want=$2 c=$3 cert=${4:-aaaa} wantcert=${5:-} rc
    CASE="$c" CERT="$cert" PATH="$bin:$PATH" bash "$0" "$dir/x.apk" ${wantcert:+"$wantcert"} >"$dir/out" 2>&1 && rc=0 || rc=$?
    if [ "$rc" = "$want" ]; then echo "PASS self-test: $label exits $want"
    else echo "SELF-TEST FAIL: $label exited $rc, wanted $want; said: $(head -2 "$dir/out" | tr '\n' ' ')"; bad=1; fi
  }
  run "a clean release manifest"            0 clean
  run "usesCleartextTraffic present"        1 cleartext
  run "INTERNET missing"                    1 nointernet
  run "no provider declared"                1 noprovider
  run "certificate matches the published one" 0 clean aaaa aaaa
  run "certificate differs from the published one" 1 clean bbbb aaaa
  rm -rf "$dir"
  return "$bad"
}
[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }

APK=${1:?usage: bash tools/android/apk-release-audit.sh <apk> [expected-cert-sha256]}
WANT_CERT=${2:-}
test -s "$APK" || { echo "COULD-NOT-RUN: no APK at $APK"; exit 3; }
for t in aapt2 apksigner; do
  command -v "$t" >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no $t on PATH, so the artefact cannot be read"; exit 3; }
done

TREE=$(mktemp); trap 'rm -f "$TREE"' EXIT
aapt2 dump xmltree --file AndroidManifest.xml "$APK" > "$TREE" 2>/dev/null || {
  echo "COULD-NOT-RUN: aapt2 could not read the manifest out of $APK"; exit 3; }

bad=0
if grep -qi 'usesCleartextTraffic' "$TREE"; then
  echo "FAIL: the release manifest declares usesCleartextTraffic, which a shipped build must not carry"; bad=1
else
  echo "PASS: usesCleartextTraffic is absent from the release manifest"
fi
grep -q 'android.permission.INTERNET' "$TREE" \
  && echo "PASS: INTERNET is declared" \
  || { echo "FAIL: INTERNET is not declared, so the updater cannot reach its feed"; bad=1; }
grep -q 'android.permission.REQUEST_INSTALL_PACKAGES' "$TREE" \
  && echo "PASS: REQUEST_INSTALL_PACKAGES is declared" \
  || { echo "FAIL: REQUEST_INSTALL_PACKAGES is not declared, so the installer can never be started"; bad=1; }
grep -qi 'provider' "$TREE" && grep -qi 'authorities' "$TREE" \
  && echo "PASS: a provider is declared" \
  || { echo "FAIL: no provider is declared, so nothing can hand the downloaded file to the installer by content URI"; bad=1; }

echo "--- signing certificate, read from the file ---"
apksigner verify --print-certs "$APK" 2>/dev/null | sed -n '1,6p'
CERT=$(apksigner verify --print-certs "$APK" 2>/dev/null | sed -n 's/^Signer #1 certificate SHA-256 digest: //p' | head -1)
echo "signer sha256: ${CERT:-unreadable}"
if [ -n "$WANT_CERT" ]; then
  if [ "${CERT:-}" = "$WANT_CERT" ]; then
    echo "PASS: the certificate is the one published builds carry, so this installs over them"
  else
    echo "FAIL: this certificate is not $WANT_CERT, so an install over an existing build would be refused"
    bad=1
  fi
fi
[ "$bad" = 0 ] && echo "VERDICT: PASS - the release artefact carries what the updater needs and nothing it must not" \
  || echo "VERDICT: FAIL - see the lines above"
exit "$bad"
