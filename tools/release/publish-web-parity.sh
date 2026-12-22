#!/usr/bin/env bash
# Does the APK a publish just put on the release package the page its site is serving?
#
# Why this exists: apk-behind-fleet.sh answers that question on a schedule, and a schedule is a day late.
# NUR 1.0.8 shipped nur-web-v246 while the host served nur-web-v270 - 24 stamps - and every build-time check
# passed, because the site moved after the cut and nothing read the pairing again. The site's own watch found
# it the next day. So the same comparison runs in the publish job, on the bytes that were just uploaded.
#
# It does not carry its own copy of the comparison: the site for each family comes from
# apk-behind-sites.tsv, which is the one table the fleet reads, and the pairing is apk-vs-site.py, which is
# the one reader. This file only decides WHICH artifact and WHICH site, so the answer here and the answer in
# the fleet cannot drift apart.
#
#   PASS            the published APK packages the build the site serves                 exit 0
#   AHEAD           it carries a build the site does not serve yet (printed, not a failure) exit 0
#   NO WEB BUILD    the artifact says in its own identity document that it has no web build exit 0
#   FAIL            it packages a different build from the one the site serves            exit 1
#   COULD-NOT-RUN   a side could not be read, or the family has no row or no artifact     exit 3
#
# usage: publish-web-parity.sh FAMILY [--apk FILE] [--sites FILE] [--tag TAG] [--dir DIR]
#        publish-web-parity.sh --self-test
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of gh without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so nothing was proved here"; exit 3; }
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=${REPO:-aethongroup/aethon-desktop}
FAMILY=""; APK=""; SITES=""; TAG=""; DIR=${RUNNER_TEMP:-/tmp}/publish-parity; SELFTEST=0
while [ $# -gt 0 ]; do
  case "$1" in
    --self-test) SELFTEST=1; shift ;;
    --apk) APK=${2:-}; shift 2 ;;
    --sites) SITES=${2:-}; shift 2 ;;
    --tag) TAG=${2:-}; shift 2 ;;
    --dir) DIR=${2:-}; shift 2 ;;
    -*) echo "usage: publish-web-parity.sh FAMILY [--apk FILE] [--sites FILE] [--tag TAG] [--dir DIR]" >&2; exit 2 ;;
    *) FAMILY=$1; shift ;;
  esac
done
SITES=${SITES:-$HERE/apk-behind-sites.tsv}

if [ "$SELFTEST" = 1 ]; then
  ST=$(mktemp -d); trap 'rm -rf "$ST"' EXIT
  mkdir -p "$ST/apks" "$ST/run"
  plant() { mkdir -p "$ST/x/assets"; printf '%s' "$2" > "$ST/x/assets/version.json"; ( cd "$ST/x" && zip -q -r "$ST/apks/$1.apk" assets ); rm -rf "$ST/x"; }
  plant fam-instep '{"product":"x","build":"vAAAA","version":"1.0.0"}'
  plant fam-behind '{"product":"x","build":"vAAAA","version":"1.0.0"}'
  printf '{"product":"x","build":"vAAAA","version":"1.0.0"}' > "$ST/site-instep.json"
  printf '{"product":"x","build":"vCCCC","version":"1.0.2"}' > "$ST/site-behind.json"
  printf 'fam-instep\t%s\tINSTEP\tLANE\nfam-behind\t%s\tBEHIND\tLANE\nfam-nosite\t-\tNOSITE\tLANE\tthe feed publishes no web for this product\n' \
    "$ST/site-instep.json" "$ST/site-behind.json" > "$ST/sites.tsv"
  PASSED=0; FAILED=0
  case_run() { # <name> <want_rc> <want_word> <family> [extra]
    local out rc
    out=$(bash "$0" "$4" --sites "$ST/sites.tsv" --dir "$ST/run" --apk "$ST/apks/$4.apk" 2>&1); rc=$?
    if [ "$rc" = "$2" ] && printf '%s' "$out" | grep -qE "$3"; then
      PASSED=$((PASSED+1)); echo "selftest ok: $1"
    else
      FAILED=$((FAILED+1)); echo "selftest FAIL: $1 (wanted exit $2 and /$3/, got exit $rc)"; printf '%s\n' "$out" | tail -3 | sed 's/^/    /'
    fi
  }
  case_run "a published APK that packages the served page passes" 0 "IN STEP|AHEAD" fam-instep
  case_run "a published APK that packages another page fails" 1 "BEHIND" fam-behind
  # A row with a dash says why there is nothing to compare: a fact about the product, not a gap, and not a
  # failure the publish has to answer for.
  case_run "a family with no site is NOT APPLICABLE and does not fail the publish" 0 "NOT APPLICABLE" fam-nosite
  # A family this table does not name is COULD-NOT-RUN: a publish nobody is watching must not read as watched.
  out=$(bash "$0" fam-unknown --sites "$ST/sites.tsv" --apk "$ST/apks/fam-instep.apk" --dir "$ST/run" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q "no row"; then PASSED=$((PASSED+1)); echo "selftest ok: a family with no row in the table is COULD-NOT-RUN"; else FAILED=$((FAILED+1)); echo "selftest FAIL: a family with no row (exit $rc): $(printf '%s' "$out" | tail -1)"; fi
  # An artifact that is not there is a could-not-look, never a pass.
  out=$(bash "$0" fam-instep --sites "$ST/sites.tsv" --apk "$ST/apks/nope.apk" --dir "$ST/run" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q "no APK"; then PASSED=$((PASSED+1)); echo "selftest ok: a missing artifact is COULD-NOT-RUN"; else FAILED=$((FAILED+1)); echo "selftest FAIL: a missing artifact (exit $rc): $(printf '%s' "$out" | tail -1)"; fi
  echo
  if [ "$FAILED" = 0 ]; then echo "PASS self-test: $PASSED cases"; exit 0; fi
  echo "FAIL self-test: $FAILED case(s) wrong"; exit 1
fi

[ -n "$FAMILY" ] || { echo "COULD-NOT-RUN: no family was given, so neither the site nor the artifact is known"; exit 3; }
[ -f "$SITES" ] || { echo "COULD-NOT-RUN: $SITES is missing, so the site for $FAMILY is unknown"; exit 3; }
# The table is tab-separated with runs of empty columns for alignment, so a fixed field number is wrong:
# the fields are read in order and the empty ones dropped, which is what makes the row mean the same thing
# however many tabs the author used to line it up.
row=$(awk -F'\t' -v f="$FAMILY" -v OFS='|' '$1 ~ "^[[:space:]]*"f"[[:space:]]*$" {
         n=0; s="";
         for (i=1;i<=NF;i++) { gsub(/^[[:space:]]+|[[:space:]]+$/,"",$i); if ($i != "") { s = s (n?OFS:"") $i; n++ } }
         print s; exit }' "$SITES")
[ -n "$row" ] || { echo "COULD-NOT-RUN: $SITES has no row for $FAMILY, so a publish of it is not watched by anything"; exit 3; }
site=$(printf '%s' "$row" | cut -d'|' -f2)
label=$(printf '%s' "$row" | cut -d'|' -f3)
reason=$(printf '%s' "$row" | cut -d'|' -f5)
[ -n "$label" ] || label=$FAMILY
if [ "$site" = "-" ]; then
  echo "NOT APPLICABLE: $label packages no web this gate could compare${reason:+ - $reason}"
  exit 0
fi

mkdir -p "$DIR"
if [ -z "$APK" ]; then
  if [ -z "$TAG" ]; then
    TAG=$(gh release list --repo "$REPO" --limit 300 --json tagName,isDraft \
            --jq '.[] | select(.isDraft==false) | .tagName' 2>/dev/null \
          | awk -v f="$FAMILY" '$0 ~ "^"f"-v" {print}' | sort -V | tail -1)
    [ -n "$TAG" ] || { echo "COULD-NOT-RUN: no published $FAMILY-v* tag could be found, so there is no APK to read"; exit 3; }
  fi
  url=$(gh api "repos/$REPO/releases/tags/$TAG" --jq '[.assets[] | select(.name|test("\\.apk$"))][0].browser_download_url' 2>/dev/null || true)
  [ -n "$url" ] && [ "$url" != "null" ] || { echo "COULD-NOT-RUN: $TAG carries no .apk asset, so nothing about this publish can be measured"; exit 3; }
  APK="$DIR/$FAMILY.apk"
  curl -fsSL --max-time 300 -o "$APK" "$url" || { echo "COULD-NOT-RUN: the asset could not be downloaded from $url"; exit 3; }
fi
[ -f "$APK" ] || { echo "COULD-NOT-RUN: no APK at $APK, so nothing about this publish can be measured"; exit 3; }

echo "measuring $label: the published artifact against $site"
out=$(python3 "$HERE/apk-vs-site.py" --apk "$APK" --site "$site" --product "$label" 2>&1); rc=$?
printf '%s\n' "$out" | sed 's/^/  /'
case "$rc" in
  0) exit 0 ;;
  4) echo "NO WEB BUILD: $label states in its own identity document that it has no web build, so there is nothing to be behind"; exit 0 ;;
  1) echo "FAIL: the APK this publish just put on the release does not package the page its site serves. The phone would install a page the site is not showing."; exit 1 ;;
  *) echo "COULD-NOT-RUN: a side could not be read, so this run says nothing about the pairing"; exit 3 ;;
esac
