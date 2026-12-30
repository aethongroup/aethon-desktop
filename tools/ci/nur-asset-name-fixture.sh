#!/usr/bin/env bash
# Proves the name NUR's cut publishes, and that the release it publishes carries that name AND the alias.
#
# WHY. The published 1.0.20 asset was "Nour.apk" - a name that says neither the version nor which build it is -
# and the icon row's glob for "Nour-Android-*.apk" found nothing, so that cut's icon was reported COULD-NOT-RUN.
# On 30 Dec the build job learned to compose Nour-Android-<version>-<release|debug>.apk, and this fixture proved
# that composition - while the publish job still renamed the artifact back to Nour.apk, so the fixture was
# proving a name that never shipped. A fixture that proves a name which never ships is worse than no fixture,
# because it reads as coverage.
#
# So this now runs the three things that decide what a release carries, in both directions each:
#   1. the android job's composition, out of the workflow file (SUFFIX=/OUT=), so a tree that reverts fails here;
#   2. tools/release/nur-name-apk.sh, the naming the publish job calls - versioned name, alias, same bytes;
#   3. tools/release/nur-release-assets-check.sh, which reads the release afterwards and refuses a missing alias
#      or an alias that is not the same bytes.
# The workflow itself is checked to CALL 2 and 3, so an inline rename cannot come back unnoticed.
#
# usage: tools/ci/nur-asset-name-fixture.sh [--workflow PATH]
#        --workflow points at a doctored copy, which is how the reverting direction is proved.
set -u
here=$(cd "$(dirname "$0")/../.." && pwd)
wf="$here/.github/workflows/nur-android.yml"
while [ $# -gt 0 ]; do case "$1" in --workflow) wf="$2"; shift 2 ;; *) echo "usage: $0 [--workflow PATH]"; exit 2 ;; esac; done
[ -f "$wf" ] || { echo "COULD-NOT-RUN: $wf is not a file, so the name this cut gives its APK was not read"; exit 3; }

fail=0
say() { printf '%s\n' "$*"; }

# ---- 1. the android job's composition, read from the workflow rather than retyped -----------------------
mapfile -t lines < <(grep -nE '^\s+(SUFFIX=|OUT="\$GITHUB_WORKSPACE/)' "$wf" | head -2 | sed -E 's/^[0-9]+://')
if [ "${#lines[@]}" -ne 2 ]; then
  say "COULD-NOT-RUN: expected two lines naming the APK (SUFFIX= and OUT=) in $wf and found ${#lines[@]}, so the name was not read"
  exit 3
fi
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
run_case() { # $1 = keystore value, $2 = expected suffix
  local ks="$1" out
  out=$( cd "$work" && GITHUB_WORKSPACE="$work" VERSION=1.0.21 KEYSTORE_B64="$ks" bash -c "${lines[0]}
${lines[1]}
printf '%s' \"\$OUT\"" 2>/dev/null )
  printf '%s' "$out"
}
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
# AND THE NAME MUST BE FINDABLE BY THE STEP THAT READS IT. The icon row globs Nour-Android-*.apk at the build
# output; a name that no glob finds is the COULD-NOT-RUN this fixture exists to prevent.
mkdir -p "$work/glob" && : > "$work/glob/Nour-Android-1.0.21-release.apk"
n=$(ls "$work/glob"/Nour-Android-*.apk 2>/dev/null | wc -l | tr -d ' ')
[ "$n" = 1 ] && say "PASS: the icon row's glob finds exactly one file" || { say "FAIL: the icon row's glob found $n files"; fail=1; }

# ---- 2. the publish job's naming, run for real -------------------------------------------------------------
NAMER="$here/tools/release/nur-name-apk.sh"
[ -x "$NAMER" ] || { say "COULD-NOT-RUN: $NAMER is not there or not executable, so the published name was not proved"; exit 3; }
mkdir -p "$work/a1" && head -c 2048 /dev/urandom > "$work/a1/Nour-Android-1.0.21-release.apk"
out=$(bash "$NAMER" --version 1.0.21 --artifact-dir "$work/a1" --out-dir "$work/o1" 2>&1); rc=$?
if [ "$rc" = 0 ] && [ -f "$work/o1/Nour-Android-1.0.21-release.apk" ] && [ -f "$work/o1/Nour.apk" ]; then
  a=$(sha256sum "$work/o1/Nour-Android-1.0.21-release.apk" | cut -d' ' -f1)
  b=$(sha256sum "$work/o1/Nour.apk" | cut -d' ' -f1)
  if [ "$a" = "$b" ]; then say "PASS: the release is named Nour-Android-1.0.21-release.apk and Nour.apk is the same bytes (sha256 ${a:0:12})"
  else say "FAIL: the versioned name and the alias carry different bytes ($a against $b)"; fail=1; fi
  for f in Nour-Android-1.0.21-release.apk.sha256 Nour-Android-1.0.21-release.apk.txt Nour.apk.sha256 Nour.apk.txt; do
    [ -s "$work/o1/$f" ] || { say "FAIL: $f was not written, so a reader or the release gate finds no digest for that name"; fail=1; }
  done
else
  say "FAIL: naming a 1.0.21 artifact exited $rc and did not write both names: $out"; fail=1
fi
# THE REFUSALS. A namer that only ever names is a namer nobody has seen refuse.
mkdir -p "$work/a2" && : > "$work/a2/Nour-Android-1.0.21-release.apk" && : > "$work/a2/Nour-Android-1.0.21-debug.apk"
out=$(bash "$NAMER" --version 1.0.21 --artifact-dir "$work/a2" --out-dir "$work/o2" 2>&1); rc=$?
[ "$rc" = 1 ] && case "$out" in *"holds 2 APKs"*) say "PASS: two APKs in the artifact is refused" ;; *) say "FAIL: two APKs was refused without naming the count: $out"; fail=1 ;; esac \
  || { say "FAIL: two APKs in the artifact exited $rc and must exit 1"; fail=1; }
out=$(bash "$NAMER" --version 1.0.22 --artifact-dir "$work/a1" --out-dir "$work/o3" 2>&1); rc=$?
[ "$rc" = 1 ] && case "$out" in *"not this version's build"*) say "PASS: another version's name is refused" ;; *) say "FAIL: another version's name was refused without naming the version: $out"; fail=1 ;; esac \
  || { say "FAIL: another version's name exited $rc and must exit 1"; fail=1; }

# ---- 3. the release afterwards: the alias is there and it is the same bytes ---------------------------------
CHECK="$here/tools/release/nur-release-assets-check.sh"
[ -x "$CHECK" ] || { say "COULD-NOT-RUN: $CHECK is not there or not executable, so what the release carries was not proved"; exit 3; }
mk() { printf '%s' "$1" > "$work/assets.json"; printf '%s' "$work/assets.json"; }
j=$(mk '{"assets":[{"name":"Nour-Android-1.0.21-release.apk","digest":"sha256:aa"},{"name":"Nour.apk","digest":"sha256:aa"},{"name":"Nour.apk.txt"}]}')
out=$(bash "$CHECK" --version 1.0.21 --assets-json "$j" 2>&1); rc=$?
[ "$rc" = 0 ] && say "PASS: a release carrying the versioned APK and an equal-bytes alias passes" || { say "FAIL: the healthy release was refused ($rc): $out"; fail=1; }
j=$(mk '{"assets":[{"name":"Nour-Android-1.0.21-release.apk","digest":"sha256:aa"}]}')
out=$(bash "$CHECK" --version 1.0.21 --assets-json "$j" 2>&1); rc=$?
[ "$rc" = 1 ] && case "$out" in *"no Nour.apk alias"*) say "PASS: a release with no alias is refused, and the refusal names the alias" ;; *) say "FAIL: a missing alias was refused without naming it: $out"; fail=1 ;; esac \
  || { say "FAIL: a release with no alias exited $rc and must exit 1"; fail=1; }
j=$(mk '{"assets":[{"name":"Nour-Android-1.0.21-release.apk","digest":"sha256:aa"},{"name":"Nour.apk","digest":"sha256:bb"}]}')
out=$(bash "$CHECK" --version 1.0.21 --assets-json "$j" 2>&1); rc=$?
[ "$rc" = 1 ] && case "$out" in *"is not the same build"*) say "PASS: an alias carrying different bytes is refused, and both digests are named" ;; *) say "FAIL: a drifting alias was refused without naming the digests: $out"; fail=1 ;; esac \
  || { say "FAIL: an alias with different bytes exited $rc and must exit 1"; fail=1; }
j=$(mk '{"assets":[{"name":"Nour-Android-1.0.21-release.apk"},{"name":"Nour.apk"}]}')
out=$(bash "$CHECK" --version 1.0.21 --assets-json "$j" 2>&1); rc=$?
[ "$rc" = 3 ] && say "PASS: a list with no digest and no --tag is COULD-NOT-RUN, not a pass" || { say "FAIL: a list with no digest exited $rc and must exit 3 (an unmeasured equality is not a pass): $out"; fail=1; }

# ---- 4. the workflow calls these, and does not rename inline ------------------------------------------------
# A MENTION IS NOT A CALL. The first version of this check grepped for the script's path, and the workflow's
# own comment names it, so a doctored copy that had replaced the call with an inline copy still passed.
calls=$(grep -E 'bash tools/release/nur-name-apk\.sh --version' "$wf" | grep -vcE '^\s*#')
[ "${calls:-0}" -ge 1 ] \
  && say "PASS: the publish job names the APK through tools/release/nur-name-apk.sh" \
  || { say "FAIL: $wf never calls tools/release/nur-name-apk.sh --version, so the published name is composed somewhere this fixture cannot see"; fail=1; }
if grep -qE 'cp .*"\$GITHUB_WORKSPACE/Nour\.apk"' "$wf"; then
  say "FAIL: $wf still copies the artifact to Nour.apk inline, so the alias is written twice and one of them can drift"; fail=1
else say "PASS: the workflow writes no Nour.apk of its own"; fi

[ "$fail" = 0 ] || { say "nur asset name: FAILED"; exit 1; }
say "nur asset name: the workflow's composition names the APK with the version and the build type, the publish job carries that name, and Nour.apk is an alias of the same bytes"
