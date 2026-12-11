#!/bin/sh
# The APK's version comes from the page it wraps, not from whoever dispatched the build.
#
#   tools/apk-version.sh site/index.html        ->  "20613 2.6.13"
#
# The page carries <meta name="build" content="alhayat-web-2.6.13">; the stamp is the only version
# in this repository produced by building something rather than typed by a person. An APK whose
# versionCode arrives on the dispatch form can disagree with the page inside it - which is how a
# 2.5 build sat on the download page under a 2.6.14 installer, four versions behind, with nobody
# noticing - so this refuses a page with no stamp instead of defaulting to a number.
set -eu
page="${1:?usage: tools/apk-version.sh <page.html>}"
[ -f "$page" ] || { echo "NO VERSION: no such page: $page" >&2; exit 1; }
stamp=$(sed -n 's/.*alhayat-web-\([0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\).*/\1/p' "$page" | head -1)
if [ -z "$stamp" ]; then
  echo "NO VERSION: $page carries no alhayat-web-<major>.<minor>.<patch> stamp, so there is no version to derive" >&2
  exit 1
fi
major=$(printf '%s' "$stamp" | cut -d. -f1)
minor=$(printf '%s' "$stamp" | cut -d. -f2)
patch=$(printf '%s' "$stamp" | cut -d. -f3)
code=$((major * 10000 + minor * 100 + patch))
[ "$code" -gt 0 ] || { echo "NO VERSION: derived versionCode is $code" >&2; exit 1; }
printf '%s %s\n' "$code" "$stamp"
