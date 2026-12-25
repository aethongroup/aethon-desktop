#!/usr/bin/env bash
# THE DIGEST OF NO BYTES IS NOT A DIGEST OF ANYTHING.
#
# `curl ... | sha256sum` answers e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 when
# curl wrote nothing - a refused connection, a 404, a timeout - because sha256sum hashed an empty stream.
# A step that then compares that value with a release's digest reports a mismatch and blames the host for
# bytes it never received: measured 2026-12-25 on alhayat-android-publish.yml:700, alhayat-handout.yml:55
# and lucid-build-android.yml:1219, where a failed read would have printed "the site serves an APK
# hashing to e3b0c442...".
#
# This prints the sha256 of a URL's body and nothing else, and it refuses in the two cases where that
# value would be a lie: the fetch failed, or the host answered with no bytes.
#
#   D=$(bash tools/release/fetched-digest.sh -L --max-time 30 "$url") || { ... COULD-NOT-RUN ...; }
#
# Exit 0 with the digest on stdout, 3 when the body could not be read or was empty.

set -uo pipefail
if [ "$#" -lt 1 ]; then
  echo "COULD-NOT-RUN: fetched-digest.sh needs a URL" >&2
  exit 3
fi
URL=${!#}
TMP=$(mktemp "${TMPDIR:-/tmp}/fetched-digest.XXXXXX") || { echo "COULD-NOT-RUN: no temporary file, so nothing could be fetched" >&2; exit 3; }
trap 'rm -f "$TMP"' EXIT
# `-f` is not optional: without it a 404 page hashes happily and the digest is of the error page, which
# is the same lie in a different font. Measured on the first version of this helper, 2026-12-25.
if ! curl -sS -f --retry 3 --retry-all-errors --max-time 120 "$@" -o "$TMP"; then
  echo "COULD-NOT-RUN: $URL could not be fetched, so what it serves was not read and no digest of it exists" >&2
  exit 3
fi
if [ ! -s "$TMP" ]; then
  echo "COULD-NOT-RUN: $URL answered with no bytes, so its digest would be the digest of nothing" >&2
  exit 3
fi
sha256sum "$TMP" | cut -d' ' -f1
