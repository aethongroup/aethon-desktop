#!/usr/bin/env bash
# Which published desktop releases package a web build older than the one their site serves - for every product.
#
# The gap this exists for: /dl/lucid/mac handed a Mac user lucid-desktop-v1.10.30 while the site advertised
# 1.10.34, and nothing reported it, because apk-behind-fleet.sh compares Android only and a .dmg cannot be
# opened without a container reader per format.
#
# The fix is not a reader per format. Each desktop release publishes a small identity document beside its
# artifacts - build-identity-<container>.json, a few hundred bytes naming the build, the version, the source
# commit and the container it was cut for - and this reads that document with the SAME comparison the APK
# reader uses, so the two cannot drift apart in wording or in what counts as behind.
#
#   IN STEP      every container in the newest release packages the build the site serves
#   AHEAD        the release carries a build the site does not serve yet - printed, not a failure
#   BEHIND       a container packages an older build than the site serves: a failure
#   HELD         behind, and the reason column says it is a decision rather than a defect
#   NOT MEASURED a side could not be read
#   COULD-NOT-RUN the release publishes no identity document, so there is nothing to read. A release cut before
#                the document existed is this case, and it is named with its tag rather than skipped: a reader
#                that silently skips the old releases would report a fleet that is in step because it stopped
#                looking.
#   NOT APPLICABLE the row records why there is nothing to compare
#
# usage: desk-behind-fleet.sh [--only FAMILY] [--sites FILE] [--asset-dir DIR] [--dir WORKDIR] [--self-test]
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of gh without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so nothing was proved here"; exit 3; }
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=${REPO:-aethongroup/aethon-desktop}
ONLY=""; SITES_OVERRIDE=""; ASSET_DIR=""; DIR=${RUNNER_TEMP:-/tmp}/desk-behind; SELFTEST=0
while [ $# -gt 0 ]; do
  case "$1" in
    --only) ONLY=${2:-}; shift 2 ;;
    --sites) SITES_OVERRIDE=${2:-}; shift 2 ;;
    --asset-dir) ASSET_DIR=${2:-}; shift 2 ;;
    --dir) DIR=${2:-}; shift 2 ;;
    --self-test) SELFTEST=1; shift ;;
    *) echo "usage: desk-behind-fleet.sh [--only FAMILY] [--sites FILE] [--asset-dir DIR] [--dir WORKDIR] [--self-test]" >&2; exit 2 ;;
  esac
done
mkdir -p "$DIR"
SITES=${SITES_OVERRIDE:-$HERE/desk-behind-sites.tsv}
[ -f "$SITES" ] || { echo "COULD-NOT-RUN: $SITES is missing, so no product's desktop site is known"; exit 3; }
FAMILIES=$(awk '/^[[:space:]]*(#|$)/{next} {n++} END{print n+0}' "$SITES")

if [ "$SELFTEST" = 1 ]; then
  ST=$(mktemp -d); trap 'rm -rf "$ST"' EXIT
  mkdir -p "$ST/assets" "$ST/run"
  printf '{"product":"x","container":"mac","build":"vAAAA","version":"1.0.0","source_commit":"abc1234"}' > "$ST/assets/fam-instep.build-identity-mac.json"
  printf '{"product":"x","container":"mac","build":"vAAAA","version":"1.0.0","source_commit":"abc1234"}' > "$ST/assets/fam-behind.build-identity-mac.json"
  printf '{"product":"x","container":"mac","build":null,"version":null,"note":"cut before the build id was recorded"}' > "$ST/assets/fam-broken.build-identity-mac.json"
  printf 'not json at all' > "$ST/assets/fam-unreadable.build-identity-mac.json"
  printf '{"product":"x","build":"vAAAA","version":"1.0.0"}' > "$ST/site-instep.json"
  printf '{"product":"x","build":"vCCCC","version":"1.0.2"}' > "$ST/site-behind.json"
  PASSED=0; FAILED=0
  case_run() { # <name> <want_rc> <want_word> <sites file> [extra...]
    local out rc
    out=$(bash "$0" --sites "$4" --asset-dir "$ST/assets" --dir "$ST/run" "${@:5}" 2>&1); rc=$?
    if [ "$rc" = "$2" ] && printf '%s' "$out" | grep -qE "$3"; then
      PASSED=$((PASSED+1)); echo "selftest ok: $1"
    else
      FAILED=$((FAILED+1)); echo "selftest FAIL: $1 (wanted exit $2 and /$3/, got exit $rc)"; printf '%s\n' "$out" | tail -4 | sed 's/^/    /'
    fi
  }
  printf 'fam-instep\thttps://example.invalid\tINSTEP\n' > "$ST/s1.tsv"
  sed -i "s#https://example.invalid#$ST/site-instep.json#" "$ST/s1.tsv"
  case_run "a container in step is a pass" 0 "IN STEP" "$ST/s1.tsv"

  printf 'fam-behind\t%s\tBEHIND\n' "$ST/site-behind.json" > "$ST/s2.tsv"
  case_run "a container behind is a failure" 1 "BEHIND" "$ST/s2.tsv"

  # The suite proves itself: with the BEHIND refusal taken out, the behind case must go red.
  NEUTERED="$HERE/.neutered-desk-$$.sh"
  sed 's/^  exit 1$/  exit 0/' "$0" > "$NEUTERED"
  trap 'rm -f "$NEUTERED"; rm -rf "$ST"' EXIT
  if cmp -s "$0" "$NEUTERED"; then
    FAILED=$((FAILED+1)); echo "selftest FAIL: the BEHIND refusal could not be taken out, so the suite cannot prove it tests it"
  else
    out=$(bash "$NEUTERED" --sites "$ST/s2.tsv" --asset-dir "$ST/assets" --dir "$ST/run" 2>&1); rc=$?
    if [ "$rc" = 0 ]; then PASSED=$((PASSED+1)); echo "selftest ok: with the BEHIND refusal removed the behind case goes red, so the case tests it"
    else FAILED=$((FAILED+1)); echo "selftest FAIL: with the BEHIND refusal removed the behind case still failed (exit $rc)"; printf '%s\n' "$out" | tail -4 | sed 's/^/    /'; fi
  fi

  # A release with no identity document is the finding, not a skip - and it must say which release.
  printf 'fam-noasset\t%s\tNOASSET\n' "$ST/site-instep.json" > "$ST/s3.tsv"
  case_run "a release with no identity document is COULD-NOT-RUN and names the reason" 3 "publishes no build-identity" "$ST/s3.tsv"

  # An identity document that is not JSON is unreadable, not in step.
  printf 'fam-unreadable\t%s\tUNREADABLE\n' "$ST/site-instep.json" > "$ST/s4.tsv"
  case_run "an identity document that cannot be parsed is COULD-NOT-RUN" 3 "could not be read" "$ST/s4.tsv"

  # A document that names no build at all is the third shape of the same gap.
  printf 'fam-broken\t%s\tBROKEN\n' "$ST/site-instep.json" > "$ST/s5.tsv"
  case_run "an identity document with no build id is COULD-NOT-RUN" 3 "names no build" "$ST/s5.tsv"

  # A row that records why there is nothing to compare is NOT APPLICABLE, and a run of only those measured nothing.
  printf 'fam-napp\t-\tNAPPL\tLANE\tthe product publishes no desktop build\n' > "$ST/s6.tsv"
  case_run "a row with a recorded reason is NOT APPLICABLE, and a run of only those is COULD-NOT-RUN" 3 "NOT APPLICABLE" "$ST/s6.tsv"

  # A --only key that matches no row is a caller's mistake, not a pass over nothing.
  case_run "a --only key that matches no family is COULD-NOT-RUN, not a pass" 3 "matched no family" "$ST/s1.tsv" --only no-such-family

  echo
  if [ "$FAILED" = 0 ]; then echo "PASS self-test: $PASSED cases, and the suite fails when the refusal it proves is taken out"; exit 0; fi
  echo "FAIL self-test: $FAILED case(s) wrong"; exit 1
fi

BEHIND=0; BEHIND_NAMES=""; HELD=0; HELD_NAMES=""; NOTMEASURED=0; NOTAPPLICABLE=0; CHECKED=0; MATCHED=0; FAMILIES_BEHIND=""
if [ -z "$ASSET_DIR" ]; then
  # THE LIMIT WAS 300 AND THE REPOSITORY HAS 1766 PUBLISHED RELEASES (measured 2026-12-23). A family whose
  # newest release was older than the 300th newest was therefore reported as "no published <family>-v* release
  # exists" - a confident statement about a release that was published and simply below the cut. Measured the
  # same night: eon-mac-v1.11.8 is published (2026-12-06) and the gate called the family's releases absent.
  # The list is read whole now, and a list that fills its own limit says so rather than answering from it.
  REL_LIMIT=5000
  RELEASES=$(gh release list --repo "$REPO" --limit $REL_LIMIT --json tagName,isDraft,publishedAt --jq '.[] | select(.isDraft==false) | "\(.publishedAt) \(.tagName)"' 2>/dev/null || true)
  [ -n "$RELEASES" ] || { echo "COULD-NOT-RUN: no published releases could be read from $REPO, so no desktop release could be found"; exit 3; }
  REL_READ=$(printf '%s\n' "$RELEASES" | grep -c . || true)
  if [ "$REL_READ" -ge "$REL_LIMIT" ]; then
    echo "COULD-NOT-RUN: the release list filled its own limit ($REL_LIMIT, $REL_READ read), so a family this run does not find may be below that line rather than unpublished - nothing below is evidence that such a family has no release"
  fi
fi

while IFS=$'\t' read -r family site label owner reason; do
  case "$family" in ''|'#'*) continue ;; esac
  family=$(printf '%s' "$family" | tr -d ' ')
  site=$(printf '%s' "$site" | tr -d ' ')
  label=$(printf '%s' "$label" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  owner=$(printf '%s' "${owner:-}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//'); [ -n "$owner" ] || owner=unowned
  reason=$(printf '%s' "${reason:-}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  hold=""
  case "$reason" in HOLD:*|hold:*|Hold:*) hold=$(printf '%s' "${reason#*:}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//'); reason="";; esac
  [ -n "$ONLY" ] && [ "$family" != "$ONLY" ] && continue
  MATCHED=$((MATCHED+1))
  if [ "$site" = "-" ] && [ -n "$reason" ]; then
    echo "NOT APPLICABLE  $label ($family): $reason [owner: $owner]"; NOTAPPLICABLE=$((NOTAPPLICABLE+1)); continue
  fi
  if [ "$site" = "-" ]; then
    echo "NOT MEASURED  $label ($family): no site is named for this product, so what its release packages cannot be compared with anything [owner: $owner]"
    NOTMEASURED=$((NOTMEASURED+1)); continue
  fi

  if [ -n "$ASSET_DIR" ]; then
    tag="${family}-vfixture"
    docs=$(ls "$ASSET_DIR/$family".build-identity*.json 2>/dev/null || true)
  else
    tag=$(printf '%s\n' "$RELEASES" | awk -v f="$family" '$2 ~ "^"f"-v" {print $2}' | sort -V | tail -1)
    if [ -z "$tag" ]; then
      echo "NOT MEASURED  $label ($family): no published ${family}-v* release exists, so there is no release to read [owner: $owner]"
      NOTMEASURED=$((NOTMEASURED+1)); continue
    fi
    names=$(gh release view "$tag" --repo "$REPO" --json assets --jq '.assets[].name' 2>/dev/null || true)
    docs=""
    for n in $names; do
      case "$n" in build-identity*.json) docs="$docs $n" ;; esac
    done
    docs=$(printf '%s' "$docs" | sed 's/^ *//')
  fi

  if [ -z "$docs" ]; then
    echo "COULD-NOT-RUN  $label ($tag): the release publishes no build-identity document, so the build inside its containers cannot be read. A release cut before the document existed is this case, and it is named rather than skipped [owner: $owner]"
    NOTMEASURED=$((NOTMEASURED+1)); continue
  fi

  FAM_VERDICT=in-step; FAM_WHY=""
  for doc in $docs; do
    if [ -n "$ASSET_DIR" ]; then
      f="$doc"; name=$(basename "$doc")
    else
      name="$doc"; f="$DIR/$family-$doc"
      gh release download "$tag" --repo "$REPO" --pattern "$doc" --dir "$DIR" --clobber >/dev/null 2>&1 || { echo "NOT MEASURED  $label ($tag): $doc could not be downloaded [owner: $owner]"; NOTMEASURED=$((NOTMEASURED+1)); FAM_VERDICT=skip; break; }
      f="$DIR/$doc"
    fi
    echo "== $label ($tag, $name)"
    out=$(python3 "$HERE/apk-vs-site.py" --doc "$f" --site "$site" --product "$label" 2>&1); rc=$?
    printf '%s\n' "$out" | sed 's/^/   /'
    case "$rc" in
      0) CHECKED=$((CHECKED+1)) ;;
      1) if [ -n "$hold" ]; then
           HELD=$((HELD+1)); HELD_NAMES="$HELD_NAMES${HELD_NAMES:+, }$label"; FAM_VERDICT=held
           echo "   VERDICT $label: HELD - behind, and that is the decision: $hold [owner: $owner]"
         else
           BEHIND=$((BEHIND+1)); FAM_VERDICT=behind
           # EVERY CONTAINER, BY NAME. Measured 2026-12-25 (run 51821475541, step 5): the FAIL line said "8
           # desktop container(s)" and then named six families, because one family can carry three containers -
           # LUCID desktop, its linux family and its win family - and the label was appended once per family. A
           # count larger than the list it prints is a red nobody can act on: the two unnamed containers are
           # exactly the ones no one would fix.
           BEHIND_NAMES="$BEHIND_NAMES${BEHIND_NAMES:+
}$label ($tag, $name)"
           echo "   VERDICT $label: BEHIND - the release he would install is not the build the site serves [owner: $owner]"
         fi ;;
      4) NOTAPPLICABLE=$((NOTAPPLICABLE+1)) ;;
      *) NOTMEASURED=$((NOTMEASURED+1)); FAM_VERDICT=skip
         echo "   VERDICT $label: NOT MEASURED - the identity document could not be read, and neither a hold nor a pass may cover that [owner: $owner]" ;;
    esac
  done
  [ "$FAM_VERDICT" = behind ] && FAMILIES_BEHIND="$FAMILIES_BEHIND${FAMILIES_BEHIND:+, }$label"
done < "$SITES"

echo
MEASURED=$((CHECKED+BEHIND+HELD))
SCOPE=""
[ -n "$ONLY" ] && SCOPE=" (--only $ONLY: this run says nothing about the other $((FAMILIES-1)) families)"
PARTS=("$CHECKED in step or ahead" "$BEHIND behind")
[ "$HELD" -gt 0 ] && PARTS+=("held (deliberate: $HELD_NAMES)")
PARTS+=("$NOTMEASURED not measured" "$NOTAPPLICABLE not applicable")
LINE=""
for part in "${PARTS[@]}"; do LINE="${LINE:+$LINE, }$part"; done
echo "desktop fleet: $LINE - $MEASURED of $FAMILIES families compared$SCOPE"
if [ -n "$ONLY" ] && [ "$MATCHED" -eq 0 ]; then
  echo "COULD-NOT-RUN: --only '$ONLY' matched no family in $SITES, so nothing was measured"
  exit 3
fi
if [ "$BEHIND" -gt 0 ]; then
  echo "FAIL: $BEHIND desktop container(s) package a web build older than their site's:"
  printf '%s\n' "$BEHIND_NAMES" | sed 's/^/   BEHIND /'
  echo "   ($BEHIND container(s) across these families: $FAMILIES_BEHIND)"
  exit 1
fi
if [ "$MEASURED" -eq 0 ]; then
  echo "COULD-NOT-RUN: no family was measurable, so this run says nothing about any product"
  exit 3
fi
echo "PASS: every measured desktop release packages the build its site serves - $MEASURED of $FAMILIES families compared$SCOPE"
exit 0
