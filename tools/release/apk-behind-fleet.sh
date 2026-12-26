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
#   HELD        the APK is behind and that is the decision - the reason column says why. Counted apart from
#               BEHIND and from NOT MEASURED: not a gap, and not something a dispatch should "fix".
#   NO WEB BUILD (declared)
#               the artifact's own identity document says web_build: "none" - it carries no web page to be
#               behind. Counted with the not-applicable rows, never with the unmeasured ones, and never as a
#               pass for a product that does have a page: "there is nothing to compare" and "we could not
#               compare" are different answers and they never print the same line.
#   NOT APPLICABLE the family publishes an APK for a product with no web to be behind, and the row says why
#                 in a fifth column. Not a gap and not a shrug: a fact about the product, printed every run so
#                 nobody re-measures it and nobody reads it as a hole.
#
# usage: apk-behind-fleet.sh [--only FAMILY] [--force-fail] [--repo OWNER/REPO] [--dir WORKDIR]
#                             [--sites FILE] [--apk-dir DIR] [--self-test]
#                             [--releases FILE] [--tags FILE]
#   --releases    the releases API's JSON array, already fetched: the tag-to-asset map is read from the file
#                 instead of from gh. With --tags this makes the whole check runnable from public data, by any
#                 lane, in a sandbox with no token - a check that only runs in one place stops running the day
#                 that place changes. Same two inputs release-body-commit.mjs takes.
#   --tags        `git ls-remote --tags` output, or a plain list of tag names, one per line.
#   --force-fail  compare the first measurable product against a fixture site whose build differs, so a
#                 run can prove this check still goes red. A check nobody has seen fail is a receipt too.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of gh without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted once, AFTER the
# arguments are read: with --releases and --tags the tool is not needed at all, and a guard that fired
# first made the offline mode impossible to reach - which is the shape this file was named for.
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=${REPO:-aethongroup/aethon-desktop}
ONLY=""; FORCE_FAIL=0; DIR=${RUNNER_TEMP:-/tmp}/apk-behind; SITES_OVERRIDE=""; APK_DIR=""; SELFTEST=0; RELEASES_FILE=""; TAGS_FILE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --only) ONLY=${2:-}; shift 2 ;;
    --force-fail) FORCE_FAIL=1; shift ;;
    --repo) REPO=${2:-}; shift 2 ;;
    --dir) DIR=${2:-}; shift 2 ;;
    --sites) SITES_OVERRIDE=${2:-}; shift 2 ;;
    --apk-dir) APK_DIR=${2:-}; shift 2 ;;
    --releases) RELEASES_FILE=${2:-}; shift 2 ;;
    --tags) TAGS_FILE=${2:-}; shift 2 ;;
    --self-test) SELFTEST=1; shift ;;
    *) echo "usage: apk-behind-fleet.sh [--only FAMILY] [--force-fail] [--repo OWNER/REPO] [--dir WORKDIR]" >&2; exit 2 ;;
  esac
done
if [ "$SELFTEST" = 0 ] && { [ -z "$RELEASES_FILE" ] || [ -z "$TAGS_FILE" ]; }; then
  command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine and no --releases/--tags given, so nothing was proved here. Pass both to run this from public data: --releases <releases api json> --tags <git ls-remote --tags output>"; exit 3; }
fi
[ -z "$RELEASES_FILE" ] || [ -f "$RELEASES_FILE" ] || { echo "COULD-NOT-RUN: --releases $RELEASES_FILE is not a file, so no published APK could be found"; exit 3; }
[ -z "$TAGS_FILE" ] || [ -f "$TAGS_FILE" ] || { echo "COULD-NOT-RUN: --tags $TAGS_FILE is not a file, so no published APK could be found"; exit 3; }
[ -z "$RELEASES_FILE" ] || command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: --releases needs node to read the releases file and there is no node on this machine, so no published APK could be found"; exit 3; }
mkdir -p "$DIR"
SITES=${SITES_OVERRIDE:-$HERE/apk-behind-sites.tsv}
# How many families this file names. A run that compared one of them is not a statement about the fleet, and
# the verdict lines below say how many were compared so a green cannot be read as wider than it was.
FAMILIES=$(awk '/^[[:space:]]*(#|$)/{next} {n++} END{print n+0}' "$SITES")
[ -f "$SITES" ] || { echo "COULD-NOT-RUN: $SITES is missing, so no product's site is known"; exit 3; }

if [ "$SELFTEST" = 1 ]; then
  # The cases. This file can say IN STEP, BEHIND, NOT MEASURED and COULD-NOT-RUN, and the fixture rule is
  # that every refusal carries a case that makes it fail - so each case here plants an artifact and a site
  # document and requires one verdict, and then the whole suite runs again against a copy of this file with
  # the BEHIND refusal taken out, where the behind case must go red.
  ST=$(mktemp -d); trap 'rm -rf "$ST"' EXIT
  mkdir -p "$ST/apks" "$ST/run"
  plant_bare() { # <family> - an APK that carries no identity document at all
    mkdir -p "$ST/x/assets"; printf 'nothing to read here\n' > "$ST/x/assets/readme.txt"
    ( cd "$ST/x" && zip -q -r "$ST/apks/$1.apk" assets ); rm -rf "$ST/x"
  }
  plant() { # <family> <json>
    mkdir -p "$ST/x/assets"; printf '%s' "$2" > "$ST/x/assets/version.json"
    ( cd "$ST/x" && zip -q -r "$ST/apks/$1.apk" assets ); rm -rf "$ST/x"
  }
  plant fam-instep  '{"product":"x","build":"vAAAA","version":"1.0.0"}'
  plant fam-behind  '{"product":"x","build":"vAAAA","version":"1.0.0"}'
  printf '%s' '{"product":"x","build":"vAAAA","version":"1.0.0"}' > "$ST/site-instep.json"
  printf '%s' '{"product":"x","build":"vCCCC","version":"1.0.2"}' > "$ST/site-behind.json"
  PASSED=0; FAILED=0
  case_run() { # <name> <want_rc> <want_word> <sites file> [extra flags...]
    local out rc
    out=$(bash "$0" --sites "$4" --apk-dir "$ST/apks" --dir "$ST/run" "${@:5}" 2>&1); rc=$?
    if [ "$rc" = "$2" ] && printf '%s' "$out" | grep -qE "$3"; then
      PASSED=$((PASSED+1)); echo "selftest ok: $1"
    else
      FAILED=$((FAILED+1)); echo "selftest FAIL: $1 (wanted exit $2 and /$3/, got exit $rc)"; printf '%s\n' "$out" | tail -4 | sed 's/^/    /'
    fi
  }
  printf 'fam-instep\thttps://example.invalid\tINSTEP\n' > "$ST/s1.tsv"
  printf '{"product":"x","build":"vAAAA","version":"1.0.0"}' > "$ST/site-instep.json"
  sed -i "s#https://example.invalid#$ST/site-instep.json#" "$ST/s1.tsv"
  case_run "a family in step is a pass" 0 "IN STEP" "$ST/s1.tsv"

  printf 'fam-behind\t%s\tBEHIND\n' "$ST/site-behind.json" > "$ST/s2.tsv"
  case_run "a family behind is a failure" 1 "BEHIND" "$ST/s2.tsv"

  # A hold is only a hold while the thing it holds is behind: the same row, same fixture, plus the reason.
  printf 'fam-behind\t%s\tBEHIND\tgate-suite\tthe site serves a shell he has not approved\n' "$ST/site-behind.json" > "$ST/s6.tsv"
  case_run "a behind row with a recorded hold is HELD, and the run does not fail on it" 0 "HELD" "$ST/s6.tsv"
  # A red has to route itself. The owner column reaches the verdict line, and a row that carries no owner
  # says "unowned" rather than leaving the reader to work out who builds the product - which is how four
  # products sat unrouted while the check knew exactly which site each of them had to match.
  printf 'fam-behind\t%s\tBEHIND\tgate-suite\nfam-none\t-\tNONE\n' "$ST/site-behind.json" > "$ST/s4.tsv"
  out=$(bash "$0" --sites "$ST/s4.tsv" --apk-dir "$ST/apks" --dir "$ST/run" 2>&1); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q "\[owner: gate-suite\]" && printf '%s' "$out" | grep -q "\[owner: unowned\]"; then
    PASSED=$((PASSED+1)); echo "selftest ok: a red names the lane that owns the product, and a row without one says unowned"
  else
    FAILED=$((FAILED+1)); echo "selftest FAIL: a red does not name its owner (exit $rc)"; printf '%s\n' "$out" | tail -5 | sed 's/^/    /'
  fi

  printf 'fam-nosite\t-\tNOSITE\n' > "$ST/s3.tsv"
  case_run "a family with no site is NOT MEASURED, and nothing measurable is COULD-NOT-RUN" 3 "NOT MEASURED" "$ST/s3.tsv"

  # A family whose row records WHY it has no site is NOT APPLICABLE: a fact about the product, not a gap in
  # our attention. And a run made only of those still measured nothing, so it must not print PASS.
  printf 'fam-napp\t-\tNAPPL\tLANE\tthe feed publishes no web for this product\n' > "$ST/s5.tsv"
  case_run "a row with a recorded reason is NOT APPLICABLE, and a run of only those is COULD-NOT-RUN" 3 "NOT APPLICABLE" "$ST/s5.tsv"

  # A hold covers a decision, never a blind read: an artifact with no identity document stays NOT MEASURED even
  # when its row carries a hold, and a run made only of that is COULD-NOT-RUN rather than a quiet hold. The
  # hold is the one line in this file that can turn a red into a green, so it is the one that most needs a case
  # proving what it cannot do.
  plant_bare fam-heldbare
  printf 'fam-heldbare\t%s\tHELD\tLANE\tthe site serves a shell he has not approved\n' "$ST/site-behind.json" > "$ST/s8.tsv"
  out=$(bash "$0" --sites "$ST/s8.tsv" --apk-dir "$ST/apks" --dir "$ST/run" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q "NOT MEASURED" && ! printf '%s' "$out" | grep -q "HELD (deliberate)"; then
    PASSED=$((PASSED+1)); echo "selftest ok: a hold cannot cover an artifact that carries no identity document"
  else
    FAILED=$((FAILED+1)); echo "selftest FAIL: a hold covered a blind read (exit $rc)"; printf '%s\n' "$out" | tail -5 | sed 's/^/    /'
  fi

  # A declaration is not a shrug. STASH writes web_build: "none" so that "there is nothing to compare" stops
  # printing the same line as "we could not compare" - so the same artifact runs twice, once with the
  # declaration and once without, and the two runs must not say the same thing.
  mkdir -p "$ST/x/assets"; printf '%s' '{"product":"stash","web_build":"none","build":null,"payload":"pe3b0c44","version":"1.0.14","note":"its assets are locales only"}' > "$ST/x/assets/version.json"
  ( cd "$ST/x" && zip -q -r "$ST/apks/fam-decl.apk" assets ); rm -rf "$ST/x"
  mkdir -p "$ST/x/assets"; printf '%s' '{"product":"stash","build":null,"payload":"pe3b0c44","version":"1.0.14"}' > "$ST/x/assets/version.json"
  ( cd "$ST/x" && zip -q -r "$ST/apks/fam-undecl.apk" assets ); rm -rf "$ST/x"
  # The site document shares no key with this artifact on purpose: the point is what the artifact says about
  # itself, not a comparison that happens to work out.
  printf '{"build":"vAAAA"}' > "$ST/site-only-build.json"
  printf 'fam-decl\t%s\tDECL\tLANE\n' "$ST/site-only-build.json" > "$ST/s9.tsv"
  out=$(bash "$0" --sites "$ST/s9.tsv" --apk-dir "$ST/apks" --dir "$ST/run" 2>&1); rc=$?
  if printf '%s' "$out" | grep -q "NO WEB BUILD (declared)" && ! printf '%s' "$out" | grep -q "NOT MEASURED -"; then
    PASSED=$((PASSED+1)); echo "selftest ok: an artifact that declares it has no web build is not read as an unmeasured one"
  else
    FAILED=$((FAILED+1)); echo "selftest FAIL: a declared no-web-build artifact still reads as unmeasured (exit $rc)"; printf '%s\n' "$out" | tail -5 | sed 's/^/    /'
  fi
  printf 'fam-undecl\t%s\tUNDECL\tLANE\n' "$ST/site-only-build.json" > "$ST/s10.tsv"
  out=$(bash "$0" --sites "$ST/s10.tsv" --apk-dir "$ST/apks" --dir "$ST/run" 2>&1); rc=$?
  if printf '%s' "$out" | grep -q "NOT MEASURED" && ! printf '%s' "$out" | grep -q "NO WEB BUILD"; then
    PASSED=$((PASSED+1)); echo "selftest ok: the same artifact without the declaration stays NOT MEASURED, so the branch cannot swallow one"
  else
    FAILED=$((FAILED+1)); echo "selftest FAIL: an artifact with no declaration was read as a declared no-web-build (exit $rc)"; printf '%s\n' "$out" | tail -5 | sed 's/^/    /'
  fi

  printf 'fam-missing\t%s\tMISSING\n' "$ST/site-instep.json" > "$ST/s4.tsv"
  case_run "a family whose artifact is not there is NOT MEASURED" 3 "no artifact was planted" "$ST/s4.tsv"

  # A filter that matches nothing. The keys in the sites file are families (prism-android), not product
  # names (prism), and a caller who passes the product name gets zero rows: that must be COULD-NOT-RUN with
  # the key named, not a pass over nothing.
  case_run "a --only key that matches no family is COULD-NOT-RUN, not a pass" 3 "matched no family" "$ST/s1.tsv" --only no-such-family

  # THE OFFLINE PATH, PROVEN WITH gh OUT OF REACH. --releases/--tags exist so this check runs where there is
  # no token; a fixture that let gh answer would prove nothing about that. So these two cases put a `gh` on
  # PATH that exits 127 and says so, plant a release whose asset URL is a local file, and require the same
  # IN STEP verdict - then require a draft (an asset id and no URL) to be NOT MEASURED rather than a pass.
  mkdir -p "$ST/ghbin"
  printf '#!/bin/sh\necho "GH-CALLED" >&2\nexit 127\n' > "$ST/ghbin/gh"; chmod +x "$ST/ghbin/gh"
  printf 'fam-instep-v1.0.0\n' > "$ST/tags.txt"
  printf '[{"tag_name":"fam-instep-v1.0.0","draft":false,"assets":[{"name":"fam-instep.apk","id":11,"browser_download_url":"file://%s/apks/fam-instep.apk"}]}]' "$ST" > "$ST/rel.json"
  out=$(PATH="$ST/ghbin:$PATH" bash "$0" --sites "$ST/s1.tsv" --dir "$ST/run-off" --releases "$ST/rel.json" --tags "$ST/tags.txt" 2>&1); rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q "IN STEP" && ! printf '%s' "$out" | grep -q "GH-CALLED"; then
    PASSED=$((PASSED+1)); echo "selftest ok: --releases/--tags reach the verdict with no gh on the path, and gh is never called"
  else
    FAILED=$((FAILED+1)); echo "selftest FAIL: the offline inputs did not reach IN STEP without gh (exit $rc)"; printf '%s\n' "$out" | tail -5 | sed 's/^/    /'
  fi
  printf '[{"tag_name":"fam-instep-v1.0.0","draft":true,"assets":[{"name":"fam-instep.apk","id":11,"browser_download_url":""}]}]' > "$ST/rel-draft.json"
  out=$(PATH="$ST/ghbin:$PATH" bash "$0" --sites "$ST/s1.tsv" --dir "$ST/run-off2" --releases "$ST/rel-draft.json" --tags "$ST/tags.txt" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q "which is a draft" && printf '%s' "$out" | grep -q "NOT MEASURED"; then
    PASSED=$((PASSED+1)); echo "selftest ok: an asset id with no browser URL is NOT MEASURED as a draft, not a pass and not a broken asset"
  else
    FAILED=$((FAILED+1)); echo "selftest FAIL: a draft asset was not reported as NOT MEASURED (exit $rc)"; printf '%s\n' "$out" | tail -5 | sed 's/^/    /'
  fi

  # The suite proves itself: with the BEHIND refusal taken out, the behind case must go red.
  # The copy sits beside this file, not in the fixture directory: the script finds its reader with
  # dirname "$0", so a copy elsewhere would look for apk-vs-site.py where there is none and every case
  # would come back COULD-NOT-RUN - which is what the first version of this proof did.
  NEUTERED="$HERE/.neutered-$$.sh"
  sed 's/^  exit 1$/  exit 0/' "$0" > "$NEUTERED"
  trap 'rm -f "$NEUTERED"; rm -rf "$ST"' EXIT
  if cmp -s "$0" "$NEUTERED"; then
    FAILED=$((FAILED+1)); echo "selftest FAIL: the BEHIND refusal could not be taken out, so the suite cannot prove it tests it"
  else
    out=$(bash "$NEUTERED" --sites "$ST/s2.tsv" --apk-dir "$ST/apks" --dir "$ST/run" 2>&1); rc=$?
    if [ "$rc" = 0 ]; then
      PASSED=$((PASSED+1)); echo "selftest ok: with the BEHIND refusal removed the behind case goes red, so the case tests it"
    else
      FAILED=$((FAILED+1)); echo "selftest FAIL: with the BEHIND refusal removed the behind case still failed (exit $rc), so the case does not test the refusal"
    fi
  fi
  # A narrowed run must not read as a fleet verdict. On 2026-12-13 a dispatch with --only measured one product
  # and passed while five others were behind; the pass line said nothing about the other families, so a green
  # that meant "I looked at one thing" was read as "the fleet is fine". The line now carries the count.
  printf 'fam-instep\t%s\tINSTEP\nfam-behind\t%s\tBEHIND\nfam-none\t-\tNONE\n' "$ST/site-instep.json" "$ST/site-behind.json" > "$ST/s3.tsv"
  out=$(bash "$0" --sites "$ST/s3.tsv" --apk-dir "$ST/apks" --dir "$ST/run" --only fam-instep 2>&1); rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -qE "1 of 3 families compared \(--only fam-instep"; then
    PASSED=$((PASSED+1)); echo "selftest ok: a narrowed run says how many families it compared, so a one-product green cannot read as a fleet green"
  else
    FAILED=$((FAILED+1)); echo "selftest FAIL: a narrowed run does not say how many families it compared (exit $rc)"; printf '%s\n' "$out" | tail -4 | sed 's/^/    /'
  fi
  echo
  if [ "$FAILED" = 0 ]; then echo "PASS self-test: $PASSED cases, and the suite fails when the refusal it proves is taken out"; exit 0; fi
  echo "FAIL self-test: $FAILED case(s) wrong"; exit 1
fi

BEHIND=0; BEHIND_NAMES=""; HELD=0; HELD_NAMES=""; NOTMEASURED=0; NOTAPPLICABLE=0; CHECKED=0; FORCED=0; MATCHED=0
TOKEN=${GH_TOKEN:-${GITHUB_TOKEN:-}}
if [ -n "$TAGS_FILE" ]; then
  # The same shape release-body-commit.mjs reads: `git ls-remote --tags` output, where an annotated tag's
  # peeled line ends in ^{} and is dropped. A plain list of names passes through unchanged.
  TAGS=$(sed 's#.*refs/tags/##' "$TAGS_FILE" | grep -v '\^{}$' | awk '{print $1}' || true)
else
  TAGS=$(git ls-remote --tags "https://x-access-token:${TOKEN}@github.com/${REPO}.git" 2>/dev/null | sed 's#.*refs/tags/##' | grep -v '\^{}$' || true)
  [ -n "$TAGS" ] || TAGS=$(gh api --paginate "repos/$REPO/tags?per_page=100" --jq '.[].name' 2>/dev/null || true)
fi
[ -n "$TAGS" ] || { echo "COULD-NOT-RUN: no tags could be read from $REPO, so no published APK could be found"; exit 3; }

while IFS=$'\t' read -r family site label owner reason; do
  case "$family" in ''|'#'*) continue ;; esac
  family=$(printf '%s' "$family" | tr -d ' ')
  site=$(printf '%s' "$site" | tr -d ' ')
  label=$(printf '%s' "$label" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  # Who builds this product. A red that does not name an owner routes itself to whoever is reading the log,
  # which is how four products sat unrouted; "unowned" is a finding and a blank column is not, so a row
  # without one says so in the verdict rather than leaving the reader to guess.
  owner=$(printf '%s' "${owner:-}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  [ -n "$owner" ] || owner=unowned
  # A fifth column, read only when the site column is a dash: WHY this family has nothing to compare. It is
  # the difference between a gap and a fact. "Not measured" is a shrug that gets re-measured every run and
  # mistaken for a hole; a family that publishes an APK for a product with no web has nothing to be behind,
  # and saying so once, with the reason, is a statement about the product rather than about our attention.
  reason=$(printf '%s' "${reason:-}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  # The same column carries a DELIBERATE HOLD on a row that does have a site: the APK is behind and that is the
  # decision, so the run prints it as HELD rather than BEHIND - counted apart from behind and from
  # not-measured, so nobody reads it as a gap and nobody "fixes" it with a dispatch. Measured 2026-12-14: ORION
  # packages orion-web-v280 while its site serves b9d5d3d88de4, and bringing the phone up to the site would put
  # a shell on someone's phone that was not approved, which is worse than a phone that is behind. One column,
  # read by the row's shape: a dash means "why there is nothing to compare", a site means "why this is held".
  # (It is one column and not two because bash collapses an empty field between two IFS tabs, so a blank
  # fifth column would shift the sixth's value into it.)
  [ -n "$ONLY" ] && [ "$family" != "$ONLY" ] && continue
  # A row the filter kept. Counted so that a filter which keeps nothing can be told apart from a filter
  # that measured nothing: the first is a caller's mistake and the second is a product's gap, and before
  # this counter both printed the same PASS over zero rows.
  MATCHED=$((MATCHED+1))
  if [ "$site" = "-" ] && [ -n "$reason" ]; then
    echo "NOT APPLICABLE  $label ($family): $reason [owner: $owner]"
    NOTAPPLICABLE=$((NOTAPPLICABLE+1)); continue
  fi
  if [ "$site" = "-" ]; then
    echo "NOT MEASURED  $label ($family): no site build id is known for this product, so what its APK packages cannot be compared with anything [owner: $owner]"
    NOTMEASURED=$((NOTMEASURED+1)); continue
  fi
  if [ -n "$APK_DIR" ]; then
    # A fixture run has no published tag to find: the artifact is the file the caller planted, and the
    # name of a tag nobody published would be a lie in the output.
    tag="${family}-vfixture"
  else
    tag=$(printf '%s\n' "$TAGS" | grep -E "^${family}-v" | sort -V | tail -1)
  fi
  if [ -z "$tag" ]; then
    echo "NOT MEASURED  $label ($family): no published ${family}-v* tag exists, so there is no APK to read [owner: $owner]"
    NOTMEASURED=$((NOTMEASURED+1)); continue
  fi
  apk="$DIR/$family.apk"
  if [ -n "$APK_DIR" ]; then
    # A fixture run: the artifact is a file the caller planted, so nothing is downloaded and the tag is
    # whatever the caller's sites file says. This is how the self-test exercises the verdicts.
    if ! cp "$APK_DIR/$family.apk" "$apk" 2>/dev/null; then
      echo "NOT MEASURED  $label ($tag): no artifact was planted for $family in $APK_DIR [owner: $owner]"
      NOTMEASURED=$((NOTMEASURED+1)); continue
    fi
  else
    # A DRAFT RELEASE IS INVISIBLE TO A TOKEN THAT CANNOT SEE DRAFTS, and a build waits for its gate as a
    # draft - so the by-tag read answered 404 for lucid-android-v1.10.140 all day on 2026-12-23 while the
    # release sat there holding LUCID-1.10.140-release.apk (7,860,473 bytes, release id 494530226), and this
    # reader said NOT MEASURED for the one product it exists to watch. The device gate already proves the
    # pattern (lucid-device-gate.yml: "a draft release is readable only with a token that can see drafts");
    # apk-behind-site.yml now passes RELEASE_TOKEN here for the same reason. The three facts about drafts -
    # which token sees one, that its bytes are at the asset endpoint and never at a browser URL, and that gh api
    # prints a 404's error body on stdout - are written out where the next reader will meet them, above the
    # download step in .github/workflows/lucid-device-gate.yml.
    # gh api PRINTS THE ERROR BODY ON STDOUT for a 404, so an emptiness test is not enough: this reader used
    # to hand {"message":"Not Found",...} to curl as if it were a URL and report "the asset could not be
    # downloaded from <that JSON>", which reads as a broken asset rather than a release the token cannot see.
    #
    # AND A DRAFT'S ASSET IS NOT AT A BROWSER URL AT ALL: releases/download/untagged-<hash>/<name> answers 404
    # to everything, with or without a token, and the bytes come from the asset endpoint with
    # Accept: application/octet-stream. Measured on 2026-12-23 against lucid-android-v1.10.140 (release id
    # 494530226): the browser URL 404'd with a token, the asset id downloaded 7,860,473 bytes.
    read_apk_url() { gh api "$1" --jq '[.assets[] | select(.name|test("\\.apk$"))][0].browser_download_url' 2>/dev/null | grep -E '^https?://' || true; }
    read_apk_asset() { gh api "$1" --jq '[.assets[] | select(.name|test("\\.apk$"))][0].id' 2>/dev/null | grep -E '^[0-9]+$' || true; }
    if [ -n "$RELEASES_FILE" ]; then
      # THE SAME TWO ANSWERS, READ OUT OF THE FILE. A draft has an asset id and no browser URL; a release with
      # no .apk has neither. Both are answers about the file, and the caller decides what they mean.
      line=$(node "$HERE/release-asset.mjs" --releases "$RELEASES_FILE" --tag "$tag") || {
        echo "COULD-NOT-RUN: --releases $RELEASES_FILE could not answer for $tag, so no APK was looked up"; exit 3; }
      apk_url=$(printf '%s' "$line" | cut -f1)
      apk_asset=$(printf '%s' "$line" | cut -f2)
      [ -n "$apk_url" ] && echo "   (from --releases: $tag carries $apk_url)"
    else
      apk_url=$(read_apk_url "repos/$REPO/releases/tags/$tag")
      apk_asset=""
      if [ -z "$apk_url" ]; then
        rel_id=$(gh api --paginate "repos/$REPO/releases?per_page=100" --jq ".[]|select(.tag_name==\"$tag\")|.id" 2>/dev/null | head -1 || true)
        if [ -n "$rel_id" ]; then
          apk_asset=$(read_apk_asset "repos/$REPO/releases/$rel_id")
          [ -n "$apk_asset" ] && echo "   (reading $tag as a draft release, id $rel_id, asset id $apk_asset)"
        fi
      fi
    fi
    if [ -z "$apk_url" ] && [ -z "$apk_asset" ]; then
      if [ -n "$RELEASES_FILE" ]; then
        # THE OFFLINE SENTENCE IS A DIFFERENT SENTENCE. "Visible to this token" is false when no token was used:
        # the answer came from a file, and the file holds what the caller fetched.
        echo "NOT MEASURED  $label ($tag): --releases $RELEASES_FILE carries no release with that tag, or the release it carries has no .apk asset - a file holds one page unless the caller fetched more, and a DRAFT is not in a public page at all [owner: $owner]"
      else
        echo "NOT MEASURED  $label ($tag): no release with that tag is visible to this token, or its release carries no .apk asset - a DRAFT release needs a token that can see drafts (RELEASE_TOKEN, set in apk-behind-site.yml) [owner: $owner]"
      fi
      NOTMEASURED=$((NOTMEASURED+1)); continue
    fi
    if [ -n "$apk_url" ]; then
      if ! curl -fsSL --max-time 300 -o "$apk" "$apk_url"; then
        echo "NOT MEASURED  $label ($tag): the asset could not be downloaded from $apk_url"
        NOTMEASURED=$((NOTMEASURED+1)); rm -f "$apk"; continue
      fi
    elif [ -n "$RELEASES_FILE" ]; then
      echo "NOT MEASURED  $label ($tag): --releases names asset id $apk_asset and no browser URL, which is a draft - a draft's bytes are readable only through the API, so the offline inputs cannot fetch them [owner: $owner]"
      NOTMEASURED=$((NOTMEASURED+1)); rm -f "$apk"; continue
    elif ! gh api "repos/$REPO/releases/assets/$apk_asset" -H "Accept: application/octet-stream" > "$apk" 2>/dev/null || [ ! -s "$apk" ]; then
      echo "NOT MEASURED  $label ($tag): the draft's asset (id $apk_asset) could not be downloaded through the API"
      NOTMEASURED=$((NOTMEASURED+1)); rm -f "$apk"; continue
    fi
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
    1)
      if [ -n "$reason" ]; then
        HELD=$((HELD+1)); HELD_NAMES="$HELD_NAMES${HELD_NAMES:+, }$label"
        echo "   VERDICT $label: HELD (deliberate) - behind, and that is the decision: $reason [owner: $owner]"
      else
        BEHIND=$((BEHIND+1))
        # THE FAIL LINE NAMES EVERY ONE. A count with no names, or with fewer names than the count, is a red
        # nobody can act on - the same defect as the desktop sweep's "8 containers" that named six families
        # (run 51821475541). The label is the product; the tag and the artifact say which build it is.
        BEHIND_NAMES="$BEHIND_NAMES${BEHIND_NAMES:+
}$label (${tag:-no tag})"
        echo "   VERDICT $label: BEHIND - the APK he would install is not the build the site serves [owner: $owner]"
      fi
      ;;
    4) NOTAPPLICABLE=$((NOTAPPLICABLE+1)); echo "   VERDICT $label: NO WEB BUILD (declared) - the artifact's own identity document says it has no web build, so there is nothing to be behind. Counted with the not-applicable rows, not with the unmeasured ones, and not as a pass for a product that has a page [owner: $owner]" ;;
    *) NOTMEASURED=$((NOTMEASURED+1)); echo "   VERDICT $label: NOT MEASURED - one side could not be read, and neither a hold nor a pass may cover that [owner: $owner]" ;;
  esac
  rm -f "$apk"
done < "$SITES"

echo
MEASURED=$((CHECKED+BEHIND+HELD))
SCOPE=""
if [ -n "$ONLY" ]; then
  SCOPE=" (--only $ONLY: this run says nothing about the other $((FAMILIES-1)) families)"
fi
# Composed as parts and joined, because the held part is conditional and a string built by hand lost a space
# the first time it was written ("1 behind,0 not measured").
FLEET_PARTS=("$CHECKED in step or ahead" "$BEHIND behind")
[ "$HELD" -gt 0 ] && FLEET_PARTS+=("held (deliberate: $HELD_NAMES)")
FLEET_PARTS+=("$NOTMEASURED not measured" "$NOTAPPLICABLE not applicable")
FLEET_LINE=""
for part in "${FLEET_PARTS[@]}"; do FLEET_LINE="${FLEET_LINE:+$FLEET_LINE, }$part"; done
echo "fleet: $FLEET_LINE - $MEASURED of $FAMILIES families compared$SCOPE"
# A --only key that matches no row measured nothing, and a run that measured nothing must not print PASS:
# measured 2026-12-13, `--only prism` skipped every row (the keys are prism-android and friends, not the
# product name) and this script ended "fleet: 0 in step or ahead, 0 behind, 0 not measured / PASS". That is
# the third time tonight an empty measurement has been reported as a green verdict.
if [ -n "$ONLY" ] && [ "$MATCHED" -eq 0 ]; then
  echo "COULD-NOT-RUN: --only '$ONLY' matched no family in $SITES, so nothing was measured. The keys are the first column, for example prism-android, lucid-android, eon-windows."
  exit 3
fi

if [ "$BEHIND" -gt 0 ]; then
  echo "FAIL: $BEHIND published APK(s) package a web build older than their site's. The site is ahead of the phone:"
  printf '%s\n' "$BEHIND_NAMES" | sed 's/^/   BEHIND /'
  echo "   ($BEHIND APK(s), every one named above)"
  exit 1
fi
# A ROW THAT CANNOT BE READ IS NOT A ROW THAT IS FINE. On 2026-12-20 LUCID's row went NOT MEASURED because its
# release asset answered 404, and the run would have ended green with that row inside it: the fleet line counted
# it, and nothing else did. A gate whose coverage can shrink without the verdict moving reports on fewer
# products every month and looks exactly the same each time. This is the same exit the all-unmeasurable case
# already used, so the two cannot disagree about what an unreadable row is worth.
if [ "$NOTMEASURED" -gt 0 ]; then
  echo "FAIL: $NOTMEASURED family(ies) could not be measured, and an unreadable row is not a passing row. Each one is named above with what could not be read."
  exit 3
fi
# Nothing measured is never a pass, whatever the mix of reasons: not-applicable rows are facts, not coverage.
if [ "$MEASURED" -eq 0 ]; then
  echo "COULD-NOT-RUN: no family was measurable, so this run says nothing about any product"
  exit 3
fi
# The held rows are NAMED in the pass line, not only counted: a green that quietly contains a thirteen-version
# drift is the kind of green this file exists to stop, and a reader who sees only the count has to go looking
# for which product it was.
if [ "$HELD" -gt 0 ]; then
  echo "PASS: every measured published APK packages the build its site serves, except the rows held deliberately - $HELD_NAMES. Each is measured and printed above with its reason and owner, and none of them is in step - $MEASURED of $FAMILIES families compared$SCOPE"
else
  echo "PASS: every measured published APK packages the build its site serves - $MEASURED of $FAMILIES families compared$SCOPE"
fi
exit 0
