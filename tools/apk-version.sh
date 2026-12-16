#!/bin/sh
# The APK's version comes from the page it wraps, not from whoever dispatched the build.
#
#   tools/apk-version.sh site/index.html        ->  "20613 2.6.13"
#
# The version is not read from one place any more, because one place is what went wrong. On 2026-12-16 the
# published 1.5.20 APK carried a page whose alhayat-web-1.5.20 comment had been edited by hand three releases
# running while the program underneath still said 1.5.16 in its own <meta name="build"> and in its APP_VERSION
# constant - and this script, reading only the comment, reported 1.5.20 for a 1.5.16 program. A version check
# that reads a comment is not a version check.
#
# So every version claim the page makes must be found and must agree:
#   the alhayat-web-<x.y.z> comment the bundler writes into the head
#   a <meta name="build" content="...-<x.y.z>"> the page carries
#   a literal APP_VERSION return, when the constant is not derived from the stamp
# A page with no claim at all is refused (there is nothing to derive), and a page whose claims disagree is
# refused with each one named, because that disagreement is exactly the defect: a new number wearing an old
# program.
set -eu
page="${1:?usage: tools/apk-version.sh <page.html>}"
[ -f "$page" ] || { echo "NO VERSION: no such page: $page" >&2; exit 1; }

stamp=$(sed -n 's/.*alhayat-web-\([0-9][0-9]*\.[0-9][0-9]*\.[0-9]*\).*/\1/p' "$page" | head -1)
[ -n "$stamp" ] || { echo "NO VERSION: $page carries no alhayat-web-<major>.<minor>.<patch> stamp, so there is no version to derive" >&2; exit 1; }

# Every other claim the page makes, one per line, as "<where>=<version>".
claims=$(sed -n \
  -e 's/.*<meta[^>]*name="build"[^>]*content="[^"]*-\([0-9][0-9]*\.[0-9][0-9]*\.[0-9]*\)".*/meta build=\1/p' \
  -e 's/.*return "\([0-9][0-9]*\.[0-9][0-9]*\.[0-9]*\)";.*/APP_VERSION literal=\1/p' \
  "$page" | head -4)

bad=0
if [ -n "$claims" ]; then
  while IFS= read -r claim; do
    [ -n "$claim" ] || continue
    v=${claim#*=}
    # 0.0.0 is not a claim, it is the page saying it could not find its own stamp. It is the honest fallback
    # for a derived constant: a page that cannot read its stamp should say unknown rather than name a version
    # it was not built as, which is what the literal 1.5.16 did inside the 1.5.20 package.
    [ "$v" = "0.0.0" ] && continue
    if [ "$v" != "$stamp" ]; then
      echo "VERSION DISAGREES: the page says $stamp in its alhayat-web stamp and ${claim%%=*}=$v. A page that" >&2
      echo "  claims two versions is a program wearing a number it did not build as, and publishing it is how a" >&2
      echo "  1.5.16 program went out as 1.5.20 on 2026-12-16. Rebuild the page; do not edit the stamp." >&2
      bad=1
    fi
  done <<EOF
$claims
EOF
fi
[ "$bad" = 0 ] || exit 1

major=$(printf '%s' "$stamp" | cut -d. -f1)
minor=$(printf '%s' "$stamp" | cut -d. -f2)
patch=$(printf '%s' "$stamp" | cut -d. -f3)
code=$((major * 10000 + minor * 100 + patch))
[ "$code" -gt 0 ] || { echo "NO VERSION: derived versionCode is $code" >&2; exit 1; }
printf '%s %s\n' "$code" "$stamp"
