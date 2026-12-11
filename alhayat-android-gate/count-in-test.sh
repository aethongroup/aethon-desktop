#!/usr/bin/env bash
# count_in must tell "no match" from "could not read", because the row behind it passes a screen when
# the count is 0. Three of these cases are the ones that used to be one number.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2
. alhayat-android-gate/count-in.sh
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
bad=0

printf 'DATUM one\nnothing here\nDATUM two\n' > "$TMP/hits.txt"
got=$(count_in "$TMP/hits.txt" 'datum|داتوم'); rc=$?
[ "$rc" = 0 ] && [ "$got" = 2 ] && echo "ok   two matching lines -> 2" || { echo "FAIL: two matching lines gave '$got' (exit $rc)"; bad=1; }

printf 'nothing here at all\n' > "$TMP/none.txt"
got=$(count_in "$TMP/none.txt" 'datum|داتوم'); rc=$?
[ "$rc" = 0 ] && [ "$got" = 0 ] && echo "ok   a readable file with no match -> 0, not a refusal" || { echo "FAIL: a readable file with no match gave '$got' (exit $rc)"; bad=1; }

got=$(count_in "$TMP/absent.txt" 'datum|داتوم'); rc=$?
[ "$rc" = 3 ] && [ -z "$got" ] && echo "ok   a missing file -> exit 3 and no number" || { echo "FAIL: a missing file gave '$got' (exit $rc)"; bad=1; }

printf 'DATUM\n' > "$TMP/locked.txt"; chmod 000 "$TMP/locked.txt"
got=$(count_in "$TMP/locked.txt" 'datum'); rc=$?
if [ "$(id -u)" = 0 ]; then
  echo "skip an unreadable file: running as root, where chmod 000 still reads"
else
  [ "$rc" = 3 ] && [ -z "$got" ] && echo "ok   an unreadable file -> exit 3 and no number" || { echo "FAIL: an unreadable file gave '$got' (exit $rc)"; bad=1; }
fi
chmod 644 "$TMP/locked.txt"

# The shape this replaced, proved wrong in the same test: || true turns the missing file into 0.
got=$(grep -ciE 'datum' "$TMP/absent.txt" 2>/dev/null || true)
[ -z "$got" ] && echo "ok   the || true shape gives an empty string here, which is why a caller defaulted it to 0" || { echo "FAIL: expected the swallowed shape to print nothing, got '$got'"; bad=1; }

exit "$bad"
