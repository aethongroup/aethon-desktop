#!/usr/bin/env bash
# Which published desktop releases package a web build older than the one their site serves - for every product.
#
# The gap this exists for: /dl/lucid/mac handed a Mac user lucid-desktop-v1.10.30 while the site advertised
# 1.10.34, and nothing reported it, because apk-behind-fleet.sh compares Android only and a .dmg cannot be
# opened without a container reader per format.
#
# The fix is not a reader per format. Each desktop release publishes a small identity document beside its
# artifacts - build-identity-<container>.json, or <product>-<version>.build-identity-<container>.json, a few
# hundred bytes naming the build, the version, the source commit and the container it was cut for - and this reads that document with the SAME comparison the APK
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
# usage: desk-behind-fleet.sh [--only FAMILY] [--sites FILE] [--asset-dir DIR] [--dir WORKDIR]
#                              [--releases FILE] [--tags FILE] [--self-test]
#
# --releases / --tags make the check runnable from public data, with no token and no gh:
#   --releases  the api's /releases JSON (a JSON array), read for asset names and browser URLs
#   --tags      one tag per line, read instead of `gh release list`
# The same two inputs release-body-commit.mjs already takes. Given both, the check answers the same
# questions it answers with a token, and says NOT MEASURED where a draft's bytes are unreachable.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of gh without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted below, once
# --releases and --tags have been read: with both of those, gh is not on this path at all.
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=${REPO:-aethongroup/aethon-desktop}
ONLY=""; SITES_OVERRIDE=""; ASSET_DIR=""; DIR=${RUNNER_TEMP:-/tmp}/desk-behind; SELFTEST=0
RELEASES_FILE=""; TAGS_FILE="";
while [ $# -gt 0 ]; do
  case "$1" in
    --only) ONLY=${2:-}; shift 2 ;;
    --sites) SITES_OVERRIDE=${2:-}; shift 2 ;;
    --asset-dir) ASSET_DIR=${2:-}; shift 2 ;;
    --dir) DIR=${2:-}; shift 2 ;;
    --releases) RELEASES_FILE=${2:-}; shift 2 ;;
    --tags) TAGS_FILE=${2:-}; shift 2 ;;
    --self-test) SELFTEST=1; shift ;;
    *) echo "usage: desk-behind-fleet.sh [--only FAMILY] [--sites FILE] [--asset-dir DIR] [--dir WORKDIR] [--releases FILE] [--tags FILE] [--self-test]" >&2; exit 2 ;;
  esac
done
for f in "$RELEASES_FILE" "$TAGS_FILE"; do
  [ -z "$f" ] || [ -f "$f" ] || { echo "COULD-NOT-RUN: $f was given as an offline input and does not exist, so nothing was measured"; exit 3; }
done
[ -z "$RELEASES_FILE" ] || command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: --releases needs node to read the releases file and there is no node on this machine, so nothing was measured"; exit 3; }
if [ -z "$RELEASES_FILE" ] || [ -z "$TAGS_FILE" ]; then
  # HALF THE INPUTS IS NOT THE OFFLINE PATH. With one file and no gh the run would answer some tags from the
  # file and the rest from a tool that is not there, so it refuses rather than mixing the two.
  command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine and not both --releases and --tags were given (releases='${RELEASES_FILE}', tags='${TAGS_FILE}'), so nothing was proved here"; exit 3; }
fi
mkdir -p "$DIR"
SITES=${SITES_OVERRIDE:-$HERE/desk-behind-sites.tsv}
[ -f "$SITES" ] || { echo "COULD-NOT-RUN: $SITES is missing, so no product's desktop site is known"; exit 3; }
FAMILIES=$(awk '/^[[:space:]]*(#|$)/{next} {n++} END{print n+0}' "$SITES")

# THE CONTAINER IS ONE PLATFORM UNDER TWO NAMES. The same fleet publishes build-identity-win.json (lucid,
# prism, cortex) and ...-build-identity-windows.json (alhayat-room, eon) for the platform a person installs on
# Windows, and the documents themselves say "container": "win" in one case and "windows" in the other. A report
# that shows those as two platforms is a report nobody can act on, so every container named anywhere below is
# read through this.
container_of() {  # <document name> -> windows|linux|mac, or whatever the name said if it is neither
  local n c
  n=${1##*/}
  case "$n" in
    *build-identity-*) c=${n##*build-identity-}; c=${c%.json} ;;
    *) c=unknown ;;
  esac
  case "$c" in
    win|windows|win32|win64|win-x64) printf 'windows' ;;
    linux|deb|appimage|linux-deb|x86_64) printf 'linux' ;;
    mac|macos|darwin|dmg|mac-intel|mac-arm64) printf 'mac' ;;
    *) printf '%s' "${c:-unknown}" ;;
  esac
}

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

  # THE OFFLINE PATH, PROVEN WITH gh OUT OF REACH (same reasoning as apk-behind-fleet.sh's two cases): a
  # `gh` on PATH that exits 127, a release whose identity document is a local file:// URL, and the same
  # IN STEP verdict - then a document listed with no URL (a draft) must be NOT MEASURED.
  mkdir -p "$ST/ghbin"
  printf '#!/bin/sh\necho "GH-CALLED" >&2\nexit 127\n' > "$ST/ghbin/gh"; chmod +x "$ST/ghbin/gh"
  printf 'fam-instep-v1.0.0\n' > "$ST/tags.txt"
  printf '[{"tag_name":"fam-instep-v1.0.0","draft":false,"assets":[{"name":"build-identity-mac.json","id":21,"browser_download_url":"file://%s/assets/fam-instep.build-identity-mac.json"}]}]' "$ST" > "$ST/rel.json"
  out=$(PATH="$ST/ghbin:$PATH" bash "$0" --sites "$ST/s1.tsv" --dir "$ST/run-off" --releases "$ST/rel.json" --tags "$ST/tags.txt" 2>&1); rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q "IN STEP" && ! printf '%s' "$out" | grep -q "GH-CALLED"; then
    PASSED=$((PASSED+1)); echo "selftest ok: --releases/--tags reach the verdict with no gh on the path, and gh is never called"
  else
    FAILED=$((FAILED+1)); echo "selftest FAIL: the offline inputs did not reach IN STEP without gh (exit $rc)"; printf '%s\n' "$out" | tail -5 | sed 's/^/    /'
  fi
  printf '[{"tag_name":"fam-instep-v1.0.0","draft":true,"assets":[{"name":"build-identity-mac.json","id":21,"browser_download_url":""}]}]' > "$ST/rel-draft.json"
  out=$(PATH="$ST/ghbin:$PATH" bash "$0" --sites "$ST/s1.tsv" --dir "$ST/run-off2" --releases "$ST/rel-draft.json" --tags "$ST/tags.txt" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q "which is a draft"; then
    PASSED=$((PASSED+1)); echo "selftest ok: a document listed with no browser URL is NOT MEASURED as a draft, not a pass"
  else
    FAILED=$((FAILED+1)); echo "selftest FAIL: a draft document was not reported as NOT MEASURED (exit $rc)"; printf '%s\n' "$out" | tail -5 | sed 's/^/    /'
  fi

  # THE FIXTURE USES THE NAMES THE RELEASES ACTUALLY CARRY, because a fixture that agrees with the matcher by
  # construction is not a test - which is exactly how this survived: the gate and its fixture were written by
  # the same hand with the same assumption. Measured 2026-12-28 on the live releases: alhayat-room publishes
  # Al-Hayat.Room-1.5.322.build-identity-linux.json, eon publishes EON-1.12.38.build-identity-linux.json, and
  # lucid publishes build-identity-win.json. All three must be found through the path that reads real names.
  for nm in "Al-Hayat.Room-1.5.322.build-identity-linux.json" "EON-1.12.38.build-identity-linux.json" "build-identity-win.json"; do
    printf '{"product":"x","container":"%s","build":"vAAAA","version":"1.0.0","source_commit":"abc1234"}' \
      "$(container_of "$nm")" > "$ST/assets/$nm"
    printf 'fam-instep-v1.0.0\n' > "$ST/tags-real.txt"
    printf '[{"tag_name":"fam-instep-v1.0.0","draft":false,"assets":[{"name":"%s","id":31,"browser_download_url":"file://%s/assets/%s"}]}]' "$nm" "$ST" "$nm" > "$ST/rel-real.json"
    rm -rf "$ST/run-real"
    out=$(PATH="$ST/ghbin:$PATH" bash "$0" --sites "$ST/s1.tsv" --dir "$ST/run-real" --releases "$ST/rel-real.json" --tags "$ST/tags-real.txt" 2>&1); rc=$?
    if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q "IN STEP"; then
      PASSED=$((PASSED+1)); echo "selftest ok: a document named the way the release really names it is found ($nm)"
    else
      FAILED=$((FAILED+1)); echo "selftest FAIL: a real-named document was not found ($nm, exit $rc)"; printf '%s\n' "$out" | tail -4 | sed 's/^/    /'
    fi
  done
  # The container is one platform under two names, and it is named one way in the report.
  # empty-read-ok: a self-test fixture comparing a helper with the literal it was written to expect, so an empty answer fails the case and the case says which name failed
  if [ "$(container_of 'build-identity-win.json')" = windows ] && [ "$(container_of 'EON-1.12.38.build-identity-windows.json')" = windows ] && [ "$(container_of 'Al-Hayat.Room-1.5.322.build-identity-linux.json')" = linux ]; then
    PASSED=$((PASSED+1)); echo "selftest ok: win and windows are one container name, and a prefixed linux name is linux"
  else
    FAILED=$((FAILED+1)); echo "selftest FAIL: the container names were not normalised"
  fi
  # A release that genuinely carries no document is still the finding, with a release shaped like the real ones.
  printf '[{"tag_name":"fam-instep-v1.0.0","draft":false,"assets":[{"name":"Al-Hayat.Room-1.5.322-x64.exe","id":32,"browser_download_url":"file://%s/assets/Al-Hayat.Room-1.5.322-x64.exe"}]}]' "$ST" > "$ST/rel-nodoc.json"
  rm -rf "$ST/run-nodoc"
  out=$(PATH="$ST/ghbin:$PATH" bash "$0" --sites "$ST/s1.tsv" --dir "$ST/run-nodoc" --releases "$ST/rel-nodoc.json" --tags "$ST/tags-real.txt" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q "publishes no build-identity"; then
    PASSED=$((PASSED+1)); echo "selftest ok: a release carrying only installers is still the finding, naming the reason"
  else
    FAILED=$((FAILED+1)); echo "selftest FAIL: a release with no document was not the finding (exit $rc)"; printf '%s\n' "$out" | tail -4 | sed 's/^/    /'
  fi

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

BEHIND=0; BEHIND_NAMES=""; HELD=0; HELD_NAMES=""; NOTMEASURED=0; NOTAPPLICABLE=0; CHECKED=0; MATCHED=0; FAMILIES_BEHIND=
if [ -z "$ASSET_DIR" ]; then
  # THE LIMIT WAS 300 AND THE REPOSITORY HAS 1766 PUBLISHED RELEASES (measured 2026-12-23). A family whose
  # newest release was older than the 300th newest was therefore reported as "no published <family>-v* release
  # exists" - a confident statement about a release that was published and simply below the cut. Measured the
  # same night: eon-mac-v1.11.8 is published (2026-12-06) and the gate called the family's releases absent.
  # The list is read whole now, and a list that fills its own limit says so rather than answering from it.
  REL_LIMIT=5000
  if [ -n "$TAGS_FILE" ]; then
    # ONE TAG PER LINE, IN FILE ORDER. The caller's file is the whole list; it is not a page of one, so the
    # limit warning below belongs to the gh read and not to this branch.
    # A TAGS FILE MAY BE EITHER SHAPE: `git ls-remote --tags` lines (refs/tags/x, plus the x^{} deref line)
    # or plain tag names. Normalised here so the caller does not have to know which the script wants.
    # `git ls-remote --tags` lines are "<sha>\trefs/tags/x" (and a second "<sha>\trefs/tags/x^{}" line for an
    # annotated tag), so the tag is the LAST field, not the first.
    RELEASES=$(grep -v '^[[:space:]]*$' "$TAGS_FILE" | awk '{print $NF}' | sed -e 's#^refs/tags/##' -e 's#\^{}$##' | awk 'NF && !seen[$1]++ {print "- " $1}')
    [ -n "$RELEASES" ] || { echo "COULD-NOT-RUN: --tags $TAGS_FILE holds no tag, so no desktop release could be found"; exit 3; }
  else
  RELEASES=$(gh release list --repo "$REPO" --limit $REL_LIMIT --json tagName,isDraft,publishedAt --jq '.[] | select(.isDraft==false) | "\(.publishedAt) \(.tagName)"' 2>/dev/null || true)
  [ -n "$RELEASES" ] || { echo "COULD-NOT-RUN: no published releases could be read from $REPO, so no desktop release could be found"; exit 3; }
  REL_READ=$(printf '%s\n' "$RELEASES" | grep -c . || true)
  if [ "$REL_READ" -ge "$REL_LIMIT" ]; then
    echo "COULD-NOT-RUN: the release list filled its own limit ($REL_LIMIT, $REL_READ read), so a family this run does not find may be below that line rather than unpublished - nothing below is evidence that such a family has no release"
  fi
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
    if [ -n "$RELEASES_FILE" ]; then
      # NAME AND URL TOGETHER, so the download below needs no second lookup and no token.
      # A READ THAT FAILED IS NOT A FILE THAT IS EMPTY. `|| true` here would turn a reader that could not run
      # into "this release publishes no asset", which is a verdict about the product drawn from a broken tool.
      if ! names=$(node "$HERE/release-asset.mjs" --releases "$RELEASES_FILE" --tag "$tag" --assets); then
        echo "COULD-NOT-RUN  $label ($tag): --releases $RELEASES_FILE could not be read for that tag, so nothing about its documents is known [owner: $owner]"
        NOTMEASURED=$((NOTMEASURED+1)); continue
      fi
      if [ -z "$names" ]; then
        echo "NOT MEASURED  $label ($tag): --releases $RELEASES_FILE carries no release with that tag, or the release it carries publishes no asset - a file holds one page unless the caller fetched more, and a DRAFT is not in a public page at all [owner: $owner]"
        NOTMEASURED=$((NOTMEASURED+1)); continue
      fi
    else
      names=$(gh release view "$tag" --repo "$REPO" --json assets --jq '.assets[].name' 2>/dev/null || true)
    fi
    docs=""
    for n in $(printf '%s\n' "$names" | cut -f1); do
      # A NAME THAT CONTAINS THE DOCUMENT, NOT ONE THAT STARTS WITH IT. Measured 2026-12-28 on the live
      # releases: lucid, prism and cortex publish build-identity-win.json, while alhayat-room publishes
      # Al-Hayat.Room-1.5.322.build-identity-linux.json and eon publishes EON-1.12.38.build-identity-linux.json.
      # This matched only the first shape, so two products were reported "publishes no build-identity document"
      # while carrying two each, and the finding landed on their owners as if the releases were at fault
      # (run 52241454411, step 5; the same run's step 4 read the room's document happily with a wider glob).
      case "$n" in *build-identity*.json) docs="$docs $n" ;; esac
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
      if [ -n "$RELEASES_FILE" ]; then
        url=$(printf '%s\n' "$names" | awk -F'\t' -v n="$doc" '$1==n{print $2}' | head -1)
        if [ -z "$url" ]; then
          echo "NOT MEASURED  $label ($tag): $doc is listed with no browser URL, which is a draft - a draft's bytes are readable only through the API, so the offline inputs cannot fetch them [owner: $owner]"
          NOTMEASURED=$((NOTMEASURED+1)); FAM_VERDICT=skip; break
        fi
        # THE DOCUMENT LANDS WHERE THE GH BRANCH PUTS IT ($DIR/<doc>): the read below opens $DIR/$doc, and a
        # download written to a different name is a file the check then cannot find.
        curl -fsSL -m 120 "$url" -o "$DIR/$doc" >/dev/null 2>&1 && [ -s "$DIR/$doc" ] || { echo "NOT MEASURED  $label ($tag): $doc could not be downloaded from $url [owner: $owner]"; NOTMEASURED=$((NOTMEASURED+1)); FAM_VERDICT=skip; break; }
      else
        gh release download "$tag" --repo "$REPO" --pattern "$doc" --dir "$DIR" --clobber >/dev/null 2>&1 || { echo "NOT MEASURED  $label ($tag): $doc could not be downloaded [owner: $owner]"; NOTMEASURED=$((NOTMEASURED+1)); FAM_VERDICT=skip; break; }
      fi
      f="$DIR/$doc"
    fi
    echo "== $label ($tag, $name - container $(container_of "$name"))"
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
