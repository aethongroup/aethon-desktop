#!/usr/bin/env bash
# Which published APKs package a web build older than the one their site serves - for every product.
#
# The failure (13 Dec, CORTEX): the newest APK packaged web build v88298dc and the site had been serving
# vc3ab7e9 since 14:26Z. The build-time comparison passed when the artifact was made, and nothing ever
# read it again. A check that grades once, at the moment of writing, is a receipt. So this runs on a
# schedule, takes the newest PUBLISHED APK for each family, reads the build id out of the artifact, reads
# the build id the site serves right now, prints both with the product's name, and fails when the APK is
# behind.
#
#   IN STEP     the APK packages the build the site serves
#   AHEAD       the APK carries a build the site does not serve yet - printed, and not a failure
#   BEHIND      the APK packages an older build than the site serves: a failure
#   NOT MEASURED the family names no site, or a side could not be read - named, never silently skipped
#
# usage: apk-behind-fleet.sh [--only FAMILY] [--force-fail] [--repo OWNER/REPO] [--dir WORKDIR]
#   --force-fail  compare the first measurable product against a fixture site whose build differs, so a
#                 run can prove this check still goes red. A check nobody has seen fail is a receipt too.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=${REPO:-aethongroup/aethon-desktop}
ONLY=""; FORCE_FAIL=0; DIR=${RUNNER_TEMP:-/tmp}/apk-behind
while [ $# -gt 0 ]; do
  case "$1" in
    --only) ONLY=${2:-}; shift 2 ;;
    --force-fail) FORCE_FAIL=1; shift ;;
    --repo) REPO=${2:-}; shift 2 ;;
    --dir) DIR=${2:-}; shift 2 ;;
    *) echo "usage: apk-behind-fleet.sh [--only FAMILY] [--force-fail] [--repo OWNER/REPO] [--dir WORKDIR]" >&2; exit 2 ;;
  esac
done
mkdir -p "$DIR"
SITES="$HERE/apk-behind-sites.tsv"
[ -f "$SITES" ] || { echo "COULD-NOT-RUN: $SITES is missing, so no product's site is known"; exit 3; }

BEHIND=0; NOTMEASURED=0; CHECKED=0; FORCED=0
TOKEN=${GH_TOKEN:-${GITHUB_TOKEN:-}}
TAGS=$(git ls-remote --tags "https://x-access-token:${TOKEN}@github.com/${REPO}.git" 2>/dev/null | sed 's#.*refs/tags/##' | grep -v '\^{}$' || true)
[ -n "$TAGS" ] || TAGS=$(gh api "repos/$REPO/tags?per_page=100" --jq '.[].name' 2>/dev/null || true)
[ -n "$TAGS" ] || { echo "COULD-NOT-RUN: no tags could be read from $REPO, so no published APK could be found"; exit 3; }

while IFS=$'\t' read -r family site label; do
  case "$family" in ''|'#'*) continue ;; esac
  family=$(printf '%s' "$family" | tr -d ' ')
  site=$(printf '%s' "$site" | tr -d ' ')
  label=$(printf '%s' "$label" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  [ -n "$ONLY" ] && [ "$family" != "$ONLY" ] && continue
  if [ "$site" = "-" ]; then
    echo "NOT MEASURED  $label ($family): no site build id is known for this product, so what its APK packages cannot be compared with anything"
    NOTMEASURED=$((NOTMEASURED+1)); continue
  fi
  tag=$(printf '%s\n' "$TAGS" | grep -E "^${family}-v" | sort -V | tail -1)
  if [ -z "$tag" ]; then
    echo "NOT MEASURED  $label ($family): no published ${family}-v* tag exists, so there is no APK to read"
    NOTMEASURED=$((NOTMEASURED+1)); continue
  fi
  apk_url=$(gh api "repos/$REPO/releases/tags/$tag" --jq '[.assets[] | select(.name|test("\\.apk$"))][0].browser_download_url' 2>/dev/null || true)
  if [ -z "$apk_url" ] || [ "$apk_url" = "null" ]; then
    echo "NOT MEASURED  $label ($tag): the release carries no .apk asset, so there is nothing to read"
    NOTMEASURED=$((NOTMEASURED+1)); continue
  fi
  apk="$DIR/$family.apk"
  if ! curl -fsSL --max-time 300 -o "$apk" "$apk_url"; then
    echo "NOT MEASURED  $label ($tag): the asset could not be downloaded from $apk_url"
    NOTMEASURED=$((NOTMEASURED+1)); rm -f "$apk"; continue
  fi
  echo "== $label ($tag, $(stat -c%s "$apk" 2>/dev/null || echo '?') bytes)"
  compare_site=$site
  if [ "$FORCE_FAIL" = 1 ] && [ "$FORCED" = 0 ]; then
    printf '{"product":"%s","build":"vFORCEDFAIL","version":"0.0.0"}' "$label" > "$DIR/forced.json"
    compare_site="$DIR/forced.json"
    FORCED=1
    echo "   (forced: comparing against a fixture build so this run can prove it goes red)"
  fi
  out=$(python3 "$HERE/apk-vs-site.py" --apk "$apk" --site "$compare_site" --product "$label" 2>&1); rc=$?
  printf '%s\n' "$out" | sed 's/^/   /'
  case "$rc" in
    0) CHECKED=$((CHECKED+1)) ;;
    1) BEHIND=$((BEHIND+1)); echo "   VERDICT $label: BEHIND - the APK he would install is not the build the site serves" ;;
    *) NOTMEASURED=$((NOTMEASURED+1)) ;;
  esac
  rm -f "$apk"
done < "$SITES"

echo
echo "fleet: $CHECKED in step or ahead, $BEHIND behind, $NOTMEASURED not measured"
if [ "$BEHIND" -gt 0 ]; then
  echo "FAIL: $BEHIND published APK(s) package a web build older than their site's. The site is ahead of the phone."
  exit 1
fi
if [ "$NOTMEASURED" -gt 0 ] && [ "$CHECKED" -eq 0 ]; then
  echo "COULD-NOT-RUN: nothing was measurable, so this run says nothing about any product"
  exit 3
fi
echo "PASS: every measured published APK packages the build its site serves"
exit 0
