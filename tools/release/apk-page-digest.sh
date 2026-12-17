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

[ "$#" -ge 1 ] || { echo "usage: apk-page-digest.sh <apk> [apk ...] | --self-test" >&2; exit 3; }

# THE TWO ANSWERS THIS SCRIPT CAN GIVE ARE PROVED BEFORE EITHER IS USED ON A BUILD. A reader that can
# only say "there is no page" is indistinguishable from a reader that works, so the self-test builds the
# case that broke it: a page under assets/www with enough entries that grep -q exits before printf has
# finished writing. On 2026-12-15 the piped form said NUR 1.0.9 carried no page while it carried 1,332
# page files, and the run's log showed "printf: Broken pipe" directly above the verdict.
if [ "${1:-}" = '--self-test' ]; then
  T=$(mktemp -d)
  mkdir -p "$T/big/assets/www" "$T/none/assets/other"
  for i in $(seq 1 8000); do echo "$i" > "$T/big/assets/www/f$i.html"; done
  echo x > "$T/none/assets/other/a.txt"
  ( cd "$T/big" && zip -q -r "$T/big.apk" assets )
  ( cd "$T/none" && zip -q -r "$T/none.apk" assets )
  bad=0
  OUT=$(bash "$0" "$T/big.apk"); RC=$?
  [ "$RC" = 0 ] && printf '%s' "$OUT" | grep -q 'file(s), digest' \
    || { echo "FAIL: a page of 8000 files under assets/www was not measured (exit $RC: $OUT)"; bad=1; }
  OUT=$(bash "$0" "$T/none.apk"); RC=$?
  [ "$RC" = 3 ] && printf '%s' "$OUT" | grep -q 'carries no assets/www' \
    || { echo "FAIL: an APK with no page was not reported as could-not-run (exit $RC: $OUT)"; bad=1; }
  rm -rf "$T"
  [ "$bad" = 0 ] && { echo "apk-page-digest self-test: a large page is measured, an absent one is could-not-run"; exit 0; }
  exit 1
fi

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
  # MATCH THE LISTING IN THE SHELL, NOT THROUGH A PIPE. `printf ... | grep -q` looks right and is not:
  # grep -q exits at the first match, printf then takes EPIPE, and `set -o pipefail` (line 19) turns
  # that into a failed pipeline - so the "no page" branch fired on APKs that do carry one. Measured on
  # NUR 1.0.9 (run 49428141933): the APK carries assets/www and this script said it carried none, with
  # "printf: Broken pipe" two lines above the verdict. The larger the listing, the more certain the
  # false answer, which is the worst shape a reader can have.
  case "$listing" in
    *assets/www/*) ;;
    *) echo "COULD-NOT-RUN: $apk carries no assets/www, so there is no page to compare"
       rm -rf "$tmp"; rc=3; continue ;;
  esac
  unzip -q "$apk" 'assets/www/*' -d "$tmp" 2>/dev/null || true
  files=$(cd "$tmp" && find assets/www -type f | sort | wc -l)
  digest=$(cd "$tmp" && find assets/www -type f | sort | while IFS= read -r f; do
             printf '%s  %s\n' "$(sha256sum "$f" | cut -d' ' -f1)" "$f"
           done | sha256sum | cut -d' ' -f1)
  echo "page $(sha256sum "$apk" | cut -d' ' -f1) $(basename "$apk"): $files file(s), digest $digest"
  rm -rf "$tmp"
done
exit $rc
