#!/usr/bin/env bash
# One digest for the page an APK carries.
#
# The rows that ask the page what it is showing - which language its chrome is in, where a recitation
# is served from - need a build with the WebView devtools channel open, and a release build never opens
# it (the channel is gated on BuildConfig.DEBUG, because an intent extra is set by whoever launches the
# activity). So those rows run against a debug APK from the same build.
#
# That is only honest if the debug build carries the same page the release build carries. This prints
# one digest over every file under assets/www in an APK - path and sha256 of each, sorted, hashed once -
# so two APKs can be compared without anybody reading a file list by eye.
#
# usage: apk-page-digest.sh app-release.apk [app-debug.apk ...]
# exit:  0 all digests printed (comparison is the caller's job)
#        3 an APK could not be read, or carries no assets/www at all - nothing was measured
set -uo pipefail

[ "$#" -ge 1 ] || { echo "usage: apk-page-digest.sh <apk> [apk ...]" >&2; exit 3; }

rc=0
for apk in "$@"; do
  if [ ! -f "$apk" ]; then
    echo "COULD-NOT-RUN: $apk does not exist, so its page was not measured"
    rc=3; continue
  fi
  tmp=$(mktemp -d)
  # Listing first, because "unzip matched nothing" and "this is not an APK" are different answers and
  # unzip reports both as a non-zero exit. A page that is not there is a could-not-run about the page;
  # a file that is not a zip is a could-not-run about the reader.
  if ! listing=$(unzip -Z1 "$apk" 2>/dev/null); then
    echo "COULD-NOT-RUN: $apk could not be read as an APK, so its page was not measured"
    rm -rf "$tmp"; rc=3; continue
  fi
  if ! printf '%s\n' "$listing" | grep -q '^assets/www/'; then
    echo "COULD-NOT-RUN: $apk carries no assets/www, so there is no page to compare"
    rm -rf "$tmp"; rc=3; continue
  fi
  unzip -q "$apk" 'assets/www/*' -d "$tmp" 2>/dev/null || true
  files=$(cd "$tmp" && find assets/www -type f | sort | wc -l)
  digest=$(cd "$tmp" && find assets/www -type f | sort | while IFS= read -r f; do
             printf '%s  %s\n' "$(sha256sum "$f" | cut -d' ' -f1)" "$f"
           done | sha256sum | cut -d' ' -f1)
  echo "page $(sha256sum "$apk" | cut -d' ' -f1) $(basename "$apk"): $files file(s), digest $digest"
  rm -rf "$tmp"
done
exit $rc
