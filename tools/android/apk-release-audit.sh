#!/usr/bin/env bash
# Read a release APK's own manifest and certificate out of the file, rather than reasoning about the tree.
#
# A release manifest is not the debug one: `src/debug/AndroidManifest.xml` can add flags the release build never
# carries, and a build-time check that refuses a string outside src/debug proves the string is not in the debug tree,
# not that the release manifest lacks it. The only evidence is the artefact.
#
# usage: bash tools/android/apk-release-audit.sh <apk> [expected-cert-sha256]
#        SIGNER_ONLY=1 bash tools/android/apk-release-audit.sh <apk> <expected-cert-sha256>   certificate only
#
# Asserts, on the packaged file:
#   usesCleartextTraffic is absent
#   INTERNET is present
#   REQUEST_INSTALL_PACKAGES is present
#   an update provider is declared (a FileProvider, by authority)
# And prints the signing certificate, which is the other half of "will this install over what is already there".
set -u
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v apksigner >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no apksigner on this machine, so nothing was proved here"; exit 3; }

# Each refusal below, planted and fired. The tools that read an APK are stubbed, because the point is the
# direction of each check rather than aapt2's parsing: a guard nobody has seen refuse may not refuse at all.
self_test() {
  local dir bad=0 bin
  dir=$(mktemp -d); bin="$dir/bin"; mkdir -p "$bin"
  cat > "$bin/aapt2" <<'STUB'
#!/bin/bash
case "${CASE:-clean}" in
  clean|modern)  printf 'E: manifest\n  A: android.permission.INTERNET\n  A: android.permission.REQUEST_INSTALL_PACKAGES\n  E: provider (line=40)\n    A: authorities\n' ;;
  cleartext) printf 'E: manifest\n  A: usesCleartextTraffic\n  A: android.permission.INTERNET\n  A: android.permission.REQUEST_INSTALL_PACKAGES\n  E: provider\n    A: authorities\n' ;;
  nointernet) printf 'E: manifest\n  A: android.permission.REQUEST_INSTALL_PACKAGES\n  E: provider\n    A: authorities\n' ;;
  noprovider) printf 'E: manifest\n  A: android.permission.INTERNET\n  A: android.permission.REQUEST_INSTALL_PACKAGES\n' ;;
esac
exit 0
STUB
  cat > "$bin/apksigner" <<'STUB'
#!/bin/bash
if [ "${CASE:-clean}" = "modern" ]; then
  echo "V3.0 Signer: certificate DN: CN=test"
  echo "V3.0 Signer: certificate SHA-256 digest: ${CERT:-aaaa}"
else
  echo "Signer #1 certificate SHA-256 digest: ${CERT:-aaaa}"
fi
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
  # The other install shape: no provider in the manifest, and that is correct for a product that
  # writes into a PackageInstaller session.
  CASE=noprovider INSTALL_PATH=session PATH="$bin:$PATH" bash "$0" "$dir/x.apk" >"$dir/out3" 2>&1 && rc3=0 || rc3=$?
  if [ "$rc3" = 0 ] && grep -q "needs no provider" "$dir/out3"; then
    echo "PASS self-test: a session-based installer needs no provider and the audit says why"
  else
    echo "SELF-TEST FAIL: INSTALL_PATH=session with no provider exited $rc3: $(head -3 "$dir/out3" | tr '\n' ' ')"; bad=1
  fi
  run "certificate matches the published one" 0 clean aaaa aaaa
  run "certificate differs from the published one" 1 clean bbbb aaaa
  # The fixture that would have caught 0.1.5: the same digest, but with the trailing whitespace
  # apksigner can leave on its line. The comparison trims, so this must pass - and a real mismatch
  # above must still fail. Without both, the fix could be "always pass" and nothing would notice.
  run "a matching certificate with trailing whitespace on the tool's line" 0 clean "aaaa " aaaa
  run "a mismatched certificate with trailing whitespace on the tool's line" 1 clean "bbbb " aaaa
  # The format is not the certificate: keytool prints colon-separated upper case, apksigner prints bare
  # lower case, and on 2026-12-14 a caller passed the first form to a build signed by the right key.
  run "the colon-separated form of the same certificate" 0 clean aaaa "aa:aa"
  # The shape that broke it: the newer apksigner prints "V3.0 Signer: certificate SHA-256 digest:", and
  # the reader matched only "Signer #1 ...". A matching certificate has to pass in that shape too.
  run "a matching certificate in the newer apksigner shape" 0 modern aaaa aaaa
  # And the fault is planted, not assumed: a wrong certificate in that shape must go red and must name
  # both digests, because a check that failed on "unreadable" once will fail that way again.
  CASE=modern CERT=bbbb PATH="$bin:$PATH" bash "$0" "$dir/x.apk" aaaa >"$dir/out2" 2>&1 && rc2=0 || rc2=$?
  # The refusal now prints each digest with its byte count beside it - "the file carries [bbbb] (4 bytes),
  # published builds carry [aaaa] (4 bytes)" - so the two greps that looked for "carries bbbb" and "carry aaaa"
  # could not match the sentence they were written against, and this case failed while the check was right.
  # The case's intent is unchanged: both digests, both named.
  if [ "$rc2" = 1 ] && grep -qF "carries [bbbb]" "$dir/out2" && grep -qF "carry [aaaa]" "$dir/out2"; then
    echo "PASS self-test: a wrong certificate in the newer shape fails and names both digests"
  else
    echo "SELF-TEST FAIL: the wrong-certificate case exited $rc2 and said: $(head -3 "$dir/out2" | tr '\n' ' ')"; bad=1
  fi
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
# SIGNER_ONLY=1 runs the certificate comparison and nothing else. A release workflow that already
# asserts its own manifest facts needs the pin, not a second opinion about the manifest, and a check
# that fails for a reason unrelated to the question it was added for is how a gate gets bypassed.
if [ "${SIGNER_ONLY:-0}" != "1" ]; then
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
# Two ways to hand a package to the installer, and this check used to know only one of them. A product
# that downloads the file and passes a content:// URI needs a provider; a product that opens a
# PackageInstaller session and writes the bytes into it needs no provider at all, and demanding one
# there asks for a component that would exist only to satisfy this check. The caller declares which
# shape its app is (INSTALL_PATH=session), and for that shape the session write is asserted in the
# source by the caller, because an APK cannot show which one it does.
if [ "${INSTALL_PATH:-provider}" = "session" ]; then
  echo "PASS: this product installs by PackageInstaller session, so it needs no provider; the session write is asserted in the caller's source"
else
  grep -qi 'provider' "$TREE" && grep -qi 'authorities' "$TREE" \
    && echo "PASS: a provider is declared" \
    || { echo "FAIL: no provider is declared, so nothing can hand the downloaded file to the installer by content URI (a product that installs by PackageInstaller session declares INSTALL_PATH=session instead)"; bad=1; }
fi

fi

echo "--- signing certificate, read from the file ---"
apksigner verify --print-certs "$APK" 2>/dev/null | sed -n '1,6p'
# Two shapes of apksigner output: older builds say "Signer #1 certificate SHA-256 digest: <hex>",
# newer ones say "V3.0 Signer: certificate SHA-256 digest: <hex>". Matching only the first read nothing
# on the newer tool, printed "unreadable" one line under the correct digest, and failed the comparison
# against an empty string - a red on the instrument, on a file whose certificate was exactly right.
# The digest is trimmed on both sides before it is compared. On 0.1.5 this check refused an APK
# whose certificate was exactly right: apksigner's line came back with a trailing character that
# echo does not show, so the message read "carries <digest>, published builds carry <digest>" with
# the same digest twice while [ "$CERT" = "$WANT_CERT" ] was false. A comparison that cannot say why
# it failed is not evidence, so both values lose their whitespace and a mismatch prints them
# between markers, where a hidden character is visible.
CERT=$(apksigner verify --print-certs "$APK" 2>/dev/null | sed -n 's/^.*certificate SHA-256 digest: //p' | head -1 | tr -d '[:space:]')
WANT_CERT=$(printf '%s' "$WANT_CERT" | tr -d '[:space:]')
echo "signer sha256: ${CERT:-unreadable}"
if [ -n "$WANT_CERT" ]; then
  if [ -z "${CERT:-}" ]; then
    echo "COULD-NOT-RUN: the signer certificate could not be read, so whether it is the published one was not measured"
    exit 3
  fi
  # COMPARE THE DIGEST, NOT THE WAY IT WAS PRINTED. keytool prints the SHA-256 as colon-separated upper
  # case, apksigner prints 64 bare hex characters, and on 2026-12-14 a caller passed keytool's form to a
  # build signed by exactly the right key: the audit reported "this certificate is not the published one"
  # about a correct package. A false red here is the most dangerous kind, because the cheapest way out is
  # to re-sign or to widen the expectation, and both destroy the guarantee this check exists for. So both
  # sides are reduced to the same thing - hex digits, lower case - and no caller has to know the format.
  cert_norm=$(printf '%s' "$CERT" | tr -d ':[:space:]-' | tr 'A-F' 'a-f')
  want_norm=$(printf '%s' "$WANT_CERT" | tr -d ':[:space:]-' | tr 'A-F' 'a-f')
  if [ "$cert_norm" = "$want_norm" ]; then
    echo "PASS: the certificate is the one published builds carry, so this installs over them"
  else
    echo "FAIL: this certificate is not the published one, so an install over an existing build would be refused: the file carries [${CERT:-unreadable}] ($(printf '%s' "${CERT:-}" | wc -c) bytes), published builds carry [$WANT_CERT] ($(printf '%s' "$WANT_CERT" | wc -c) bytes)"
    bad=1
  fi
fi
[ "$bad" = 0 ] && echo "VERDICT: PASS - the release artefact carries what the updater needs and nothing it must not" \
  || echo "VERDICT: FAIL - see the lines above"
exit "$bad"
