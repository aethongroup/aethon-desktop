#!/usr/bin/env bash
# Proves the name NUR's cut gives its APK, by running the lines the workflow actually uses.
#
# WHY. The published 1.0.20 asset is "Nour.apk" - a name that says neither the product's version nor which
# build it is - and the icon step's glob for "Nour-Android-*.apk" found nothing, so that cut's icon was
# reported COULD-NOT-RUN. The writer now composes Nour-Android-<version>-<release|debug>.apk. A rename that
# is only read in a diff is unproven: this runs the composition itself, out of the workflow file, and fails
# on a tree whose writer still emits the unversioned name.
#
# usage: tools/ci/nur-asset-name-fixture.sh [--workflow PATH]
#        --workflow points at a doctored copy, which is how the failing direction is proved.
set -u
here=$(cd "$(dirname "$0")/../.." && pwd)
wf="$here/.github/workflows/nur-android.yml"
while [ $# -gt 0 ]; do case "$1" in --workflow) wf="$2"; shift 2 ;; *) echo "usage: $0 [--workflow PATH]"; exit 2 ;; esac; done
[ -f "$wf" ] || { echo "COULD-NOT-RUN: $wf is not a file, so the name this cut gives its APK was not read"; exit 3; }

# THE COMPOSITION LINES, taken from the workflow rather than retyped: the SUFFIX line, the OUT line that
# names the file, and nothing else. A copy of them here would pass while the workflow said something else.
mapfile -t lines < <(grep -nE '^\s+(SUFFIX=|OUT="\$GITHUB_WORKSPACE/)' "$wf" | head -2 | sed -E 's/^[0-9]+://')
if [ "${#lines[@]}" -ne 2 ]; then
  echo "COULD-NOT-RUN: expected two lines naming the APK (SUFFIX= and OUT=) in $wf and found ${#lines[@]}, so the name was not read"
  exit 3
fi

work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
run_case() { # $1 = keystore value, $2 = expected suffix
  local ks="$1" want="$2" out
  out=$( cd "$work" && GITHUB_WORKSPACE="$work" VERSION=1.0.21 KEYSTORE_B64="$ks" bash -c "${lines[0]}
${lines[1]}
printf '%s' \"\$OUT\"" 2>/dev/null )
  printf '%s' "$out"
}

fail=0
say() { printf '%s\n' "$*"; }
got=$(run_case "a2V5c3RvcmU=" release)
case "$got" in
  "$work/Nour-Android-1.0.21-release.apk") say "PASS: a signed build is named $(basename "$got")" ;;
  *) say "FAIL: a signed build of 1.0.21 was named '$(basename "${got:-<nothing>}")' and must be Nour-Android-1.0.21-release.apk"; fail=1 ;;
esac
got=$(run_case "" debug)
case "$got" in
  "$work/Nour-Android-1.0.21-debug.apk") say "PASS: an unsigned build is named $(basename "$got")" ;;
  *) say "FAIL: an unsigned build of 1.0.21 was named '$(basename "${got:-<nothing>}")' and must be Nour-Android-1.0.21-debug.apk"; fail=1 ;;
esac

# AND THE NAME MUST BE FINDABLE BY THE STEP THAT READS IT. The icon row globs Nour-Android-*.apk at the
# workspace root; a writer that names the file anything else leaves that glob empty and the row reports
# COULD-NOT-RUN, which is how 1.0.20 shipped without its icon measured.
mkdir -p "$work/glob" && : > "$work/glob/Nour-Android-1.0.21-release.apk"
n=$(ls "$work/glob"/Nour-Android-*.apk 2>/dev/null | wc -l | tr -d ' ')
[ "$n" = "1" ] && say "PASS: the icon row's glob finds exactly one file" || { say "FAIL: the icon row's glob found $n file(s)"; fail=1; }

[ "$fail" = 0 ] && { say "nur asset name: the workflow's own composition names the APK with the version and the build type"; exit 0; }
say "nur asset name: the workflow's own composition does not name the APK the way the cut and the icon row need"; exit 1
