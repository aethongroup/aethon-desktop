#!/usr/bin/env bash
# Does this APK carry the certificate its product is allowed to ship under?
#
# usage: pin-signer.sh <product> <apk>
#        pin-signer.sh --self-test
#
# exit: 0 the signer is the product's recorded certificate
#       1 a different signer - the package installs nowhere that already has this app
#       3 could not measure - no such product, no record file, no readable certificate
#
# Why this exists as a separate entry point: `tools/android/check-signer.sh` already answers the
# question for one APK and one fingerprint, and it is the thing that has been proved to refuse. What
# was missing is where the fingerprint comes from. On 11 Dec FERRY published one build signed by
# another key (ferry-va456465, c6c1edea...) in the middle of a correct lineage, because the value the
# publish path compared against was an input a dispatcher could set, and the check was added after
# that build had gone. So the pin is read from `published-signers.txt`, a file with one measured line
# per product, and a dispatch cannot change it: there is nothing in a workflow to fill in.
#
# A caller reads the product's line, never a fingerprint of its own, so a build that is trying to get
# out cannot name the identity it wants to be judged by.
set -u

HERE=$(cd "$(dirname "$0")" && pwd)
RECORD="$HERE/published-signers.txt"
CHECK="$HERE/check-signer.sh"

line_for() {
  # A line is: product, fingerprint, source tag. Comments and blank lines are skipped, so a product
  # whose identity was never measured has no line and gets exit 3 rather than an empty comparison.
  awk -v p="$1" '
    /^[[:space:]]*#/ { next }
    NF < 2 { next }
    toupper($1) == toupper(p) { print $2; exit }
  ' "$2" 2>/dev/null
}

self_test() {
  set +e
  local rc fails=0
  tmp=$(mktemp -d)

  cat > "$tmp/record.txt" <<'EOF'
# comment line
FERRY        62a3b71f2de6b5eccd671c13cc2d8fe2f883163f77f5211c19eee8c434428045    ferry-v0.1.2
ALHAYAT      AE:DE:E8:43:D1:21:25:58:70:62:55:B4:71:F4:06:06:F6:85:74:B1:43:F5:1B:E0:6C:6C:09:89:4C:15:09:99    alhayat-android-v2.7.5
EOF

  got=$(line_for ferry "$tmp/record.txt"); rc=$?
  if [ "$got" = "62a3b71f2de6b5eccd671c13cc2d8fe2f883163f77f5211c19eee8c434428045" ]; then
    echo "PASS self-test: a product's own line is read, whatever its case"
  else echo "FAIL self-test: FERRY's line came back as '$got'"; fails=$((fails+1)); fi

  got=$(line_for ALHAYAT "$tmp/record.txt")
  if [ "$got" = "AE:DE:E8:43:D1:21:25:58:70:62:55:B4:71:F4:06:06:F6:85:74:B1:43:F5:1B:E0:6C:6C:09:89:4C:15:09:99" ]; then
    echo "PASS self-test: a colon-separated pin is returned as written, so the comparator normalises it"
  else echo "FAIL self-test: the colon-separated pin came back as '$got'"; fails=$((fails+1)); fi

  got=$(line_for ORION "$tmp/record.txt")
  if [ -z "$got" ]; then
    echo "PASS self-test: a product with no line resolves to nothing, which is exit 3 and not a pass"
  else echo "FAIL self-test: ORION has no line but resolved to '$got'"; fails=$((fails+1)); fi

  got=$(line_for FERRY "$tmp/nonexistent.txt")
  if [ -z "$got" ]; then
    echo "PASS self-test: a missing record file resolves to nothing rather than to an empty pin that matches"
  else echo "FAIL self-test: a missing record file returned '$got'"; fails=$((fails+1)); fi

  # The delegate is the thing that refuses, so prove the wiring reaches it: an unknown product must
  # never fall through to the delegate with an empty pin, which would compare nothing to nothing.
  # Two things were wrong with this case and neither was the reader. It named ORION, and
  # tools/android/published-signers.txt grew an ORION line on 2026-12-16 - so a real product was passed
  # through to the comparator instead of being refused. And it passed the temp record path as the APK
  # argument, which is the second positional, so the comparator was asked to read a certificate out of a
  # record file. The product is now one no record can carry, and the argument is an APK path.
  out=$("$0" NO-SUCH-PRODUCT-XYZ "$tmp/not-an.apk" 2>&1); rc=$?
  if [ "$rc" = "3" ] && printf '%s' "$out" | grep -q "no recorded signing identity"; then
    echo "PASS self-test: an unmeasured product exits 3 and says so"
  else echo "FAIL self-test: an unmeasured product exited $rc with: $out"; fails=$((fails+1)); fi

  rm -rf "$tmp"
  if [ "$fails" = 0 ]; then echo "selftest passed: 5 cases"; exit 0; fi
  echo "selftest failed: $fails case(s)"; exit 1
}

if [ "${1:-}" = "--self-test" ]; then self_test; fi

PRODUCT="${1:-}"; APK="${2:-}"
if [ -z "$PRODUCT" ] || [ -z "$APK" ]; then
  echo "usage: pin-signer.sh <product> <apk> | --self-test" >&2; exit 3
fi
if [ ! -f "$RECORD" ]; then
  echo "pin-signer: no record file at $RECORD, so there is nothing to compare against" >&2; exit 3
fi
WANT=$(line_for "$PRODUCT" "$RECORD")
if [ -z "$WANT" ]; then
  echo "pin-signer: no recorded signing identity for '$PRODUCT' in $RECORD - that is not a pass, it is a product nobody measured" >&2
  exit 3
fi
if [ ! -x "$CHECK" ] && [ ! -f "$CHECK" ]; then
  echo "pin-signer: the comparator is missing ($CHECK), so nothing was compared" >&2; exit 3
fi
# The delegate accepts a fingerprint in the colon-separated form it prints itself, and refuses a file
# it cannot read a fingerprint out of. The record keeps the compact form, so the form is made here -
# and a line that is not 32 bytes of hex is refused as unmeasured rather than passed on to be compared
# as an empty string.
# Everything that is not a hex digit goes, rather than a list of separators: `tr -d ':-[:space:]'` reads
# ':-[' as a range and eats digits, which turned a 64-digit fingerprint into 50 on the first run.
HEX=$(printf '%s' "$WANT" | sed 's/[^0-9A-Fa-f]//g' | tr 'A-F' 'a-f')
if [ "${#HEX}" -ne 64 ]; then
  echo "pin-signer: the record's line for '$PRODUCT' is not a SHA-256 fingerprint (${#HEX} hex digits), so nothing was compared" >&2
  exit 3
fi
COLON=$(printf '%s' "$HEX" | sed 's/../&:/g; s/:$//')
PIN=$(mktemp)
printf '%s\n' "$COLON" > "$PIN"
bash "$CHECK" "$APK" --pin "$PIN"
rc=$?
rm -f "$PIN"
exit "$rc"
