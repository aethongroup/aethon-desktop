#!/usr/bin/env bash
# A product's mac build and its desktop build are one product, and nothing compared their numbers.
#
# platform-freshness.sh measures TIME: a platform more than N hours behind its product's newest release is
# red. That catches a leg that stopped publishing. It does not catch a leg that never started, and it lets a
# 2.2.43 sit beside a 2.2.46 for a day before saying anything. This compares the NUMBER instead: for every
# product that declares more than one desktop family, the newest published version of each must be the same,
# and a declared platform with no published release at all is named MISSING rather than quietly passing.
#
# The declaration is tools/release/products.json's release_platforms: the fleet already says there which
# platforms each tag family carries and which asset extension belongs to each, so this reads it rather than
# carrying a second list that would drift.
#
#   bash tools/release/platform-version-parity.sh [--releases FILE] [--repo owner/name] [--selftest]
#
#   0  every declared desktop platform of every product is published and at one number - or the only rows that
#      are two numbers apart are rows whose lagging side is a platform DECLARED BLOCKED (see below)
#   1  a platform is missing, or two platforms of one product disagree, or a block declaration has gone stale
#   3  could not look: the release list, products.json or the declaration file did not answer
#
# BLOCKED IS NOT A DISAGREEMENT, AND NOT AN EXEMPTION. Measured 2026-12-24 00:13Z, run 51470914668: four
# products were named as drift - cortex, forge, ident and lucid - and in all four the lagging side was mac,
# which has not been able to build since 22 December because of the GitHub Actions billing wall. Nothing in
# that run could be cleared by anyone working on those products, and a gate that reports a blocked runner as
# a drift is noise, and noise is what hides the one real drift when it comes.
# The declaration lives in tools/release/blocked-platforms.json: one entry per blocked platform with a reason
# and a since date, refused if either is missing. It EXPIRES BY EVIDENCE, not by anyone remembering: the
# moment that platform publishes a release dated after its since, the gate prints STALE DECLARATION and the
# row goes back to being a disagreement. A blocked row still prints both numbers, because a row that prints
# only the word blocked is a row nobody comes back to.
#
# WHAT A PUBLISHED MAC ROW PROVES, AND WHAT IT DOES NOT. The mac entry was removed on 2026-12-27: the dmgs
# on the release list are real electron-builder builds made on a macos runner (desktop-release.yml 1652 on
# macos-15-intel, electron-builder at 1953), published every day since 2026-12-22 across lucid, alhayat-room
# and orion. So mac is a platform that publishes. What the chain proves about it is narrower than the word
# "verified" suggests: the dmg is a valid mountable image, attached and detached with hdiutil, and nothing
# launches the app inside it. A mac row here therefore means "published, image mounts, app not launched",
# and that is the sentence to use - never "mac verified", and never nothing at all.
set -uo pipefail
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq on this machine, so nothing was proved here"; exit 3; }
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
RELEASES=""
RELEASES_JSON=""
TAGS=""
ONLY_PRODUCT=""
SELFTEST=no
while [ "$#" -gt 0 ]; do
  case "$1" in
    --releases) RELEASES=${2:-}; shift 2 ;;
    --repo) REPO=${2:-}; shift 2 ;;
    --product) ONLY_PRODUCT=${2:-}; shift 2 ;;
    --selftest) SELFTEST=yes; shift ;;
    *) echo "COULD-NOT-RUN: unknown argument $1"; exit 3 ;;
  esac
done

# The platforms that make one product's desktop release, as opposed to an android or a web family whose
# numbering is deliberately its own (a versionCode is not a versionName and never will be).
DESKTOP_PLATFORMS='windows linux linux-deb mac'

# RETIRED FAMILIES - A DECISION, NOT A GAP. A family is retired when the product stopped shipping from it and
# moved to another tag family; its platforms are then not expected to move, and comparing them with the live
# family would report a disagreement that is really a history. prism and prism-mac are the families PRISM used
# before prism-desktop-v: their last releases are 1.0.61 and 1.0.68 and every cut since is prism-desktop-v.
# Named once per family on every run, counted as neither a pass nor a failure, and retired here only with a
# date and a reason - a family that disappears from the output without a sentence is a decision nobody can
# tell from an oversight.
RETIRED="prism prism-mac"

# THE BLOCKED DECLARATION, read once and validated. A file that cannot be read or parsed is a could-not-run
# rather than an empty list: an unreadable declaration would silently turn every blocked row back into a
# drift, and a missing file is a different fact from a file that says nothing is blocked.
BLOCKED_FILE=${BLOCKED_FILE:-$HERE/blocked-platforms.json}
BLOCKED_JSON=""
load_blocked() {
  [ -r "$BLOCKED_FILE" ] || { BLOCKED_JSON='{"blocked":[]}'; return 0; }
  BLOCKED_JSON=$(cat "$BLOCKED_FILE")
  printf '%s' "$BLOCKED_JSON" | jq -e '.blocked | type=="array"' >/dev/null 2>&1 || {
    echo "COULD-NOT-RUN: $BLOCKED_FILE is not the shape this gate reads (a blocked array), so which platforms are blocked was not measured"; return 3; }
  local bad
  bad=$(printf '%s' "$BLOCKED_JSON" | jq -r '[.blocked[] | select((.platform//"")=="" or (.reason//"")=="" or (.since//"")=="") ] | length')
  if [ "${bad:-0}" != "0" ]; then
    echo "COULD-NOT-RUN: $BLOCKED_FILE has $bad entry(s) with no platform, reason or since date. A decision without a reason is a silence, and this gate will not read one as a decision."
    return 3
  fi
  return 0
}

# THE HELD DECLARATION IS THE SAME FILE THE TIME GATE READS, AND UNTIL NOW THIS GATE DID NOT READ IT.
# tools/release/parity-held-reasons.json declares the macOS runner wall - a bare `mac` and `mac-intel` entry
# since 2026-12-23T03:29:17Z naming the runs that were refused a runner - and tools/release/version-parity.mjs
# has honoured it since 2026-12-24. This gate, which measures the NUMBER rather than the time, kept its own
# separate (and empty) table, so every hour it named cortex, forge, ident and prism as drift and every one of
# those four was the mac leg sitting on the number it last managed to build at. Measured 2026-12-28 on run
# 52226659521: five products red, five mac legs, one recorded outage. A gate that reds hourly on a known hole
# with a recorded reason teaches everyone to ignore the row, which is worse than not having the row.
#
# So: one fact, one file. A held row prints HELD with the reason and its source, and the run passes on it. The
# declaration explains a row published AT OR BEFORE its `since` and nothing later - a mac release published
# after it ends the declaration and the row is a disagreement again, so this cannot become an exemption.
# Two macOS families of ONE product at two numbers are never held: the runner hole explains a mac row lagging
# the other platforms, never two mac rows disagreeing with each other.
HELD_FILE=${HELD_FILE:-$HERE/parity-held-reasons.json}
HELD_JSON=""
load_held() {
  [ -r "$HELD_FILE" ] || { HELD_JSON='{"held":{}}'; return 0; }
  HELD_JSON=$(cat "$HELD_FILE")
  printf '%s' "$HELD_JSON" | jq -e '.held | type=="object"' >/dev/null 2>&1 || {
    echo "COULD-NOT-RUN: $HELD_FILE is not a held declaration (.held is not an object), so every row here would be read as a drift"; return 3; }
  local n
  n=$(printf '%s' "$HELD_JSON" | jq -r '[.held | to_entries[] | select(.key|startswith("_")|not) | select(((.value.reason // "")|length) == 0)] | length' 2>/dev/null)
  if [ "${n:-1}" != "0" ]; then
    echo "COULD-NOT-RUN: $HELD_FILE has ${n:-?} held entr(ies) with no reason, and a declaration with no reason is a silence wearing a reason's clothes"; return 3
  fi
  # AN EXPIRY THAT CANNOT BE READ IS NOT AN EXPIRY. A date in the wrong shape would compare as a string and
  # could stand for ever, which is the state this field exists to end, so a bad one stops the run instead.
  local b
  b=$(printf '%s' "$HELD_JSON" | jq -r '[.held | to_entries[] | select(.key|startswith("_")|not) | select(((.value.expires // "")|length) > 0) | select((.value.expires | test("^[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]Z$")) | not)] | length' 2>/dev/null)
  if [ "${b:-1}" != "0" ]; then
    echo "COULD-NOT-RUN: $HELD_FILE has ${b:-?} held entr(ies) whose expires is not an ISO UTC timestamp, so a date that cannot be read would stand for ever"; return 3
  fi
  return 0
}
held_now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
# A DECLARATION WITHOUT A DATE IS A PERMANENT EXEMPTION, AND THAT IS WHAT THIS FILE BECAME. Measured
# 2026-12-30: the seven product-scoped mac entries had stood since 2026-12-27T07:00:52Z, each saying in its own
# words that it was not an exemption and that its lane must answer, and three days later none had. An entry now
# carries `expires`; at or after that moment it explains nothing, and the row it was covering is a disagreement
# again. The date is read here and nowhere else, so a declaration cannot outrank live state by being old.
held_entry() { # <product> <platform> [now] -> "since<TAB>reason<TAB>source"; empty when absent or expired
  printf '%s' "$HELD_JSON" | jq -r --arg p "$1" --arg os "$2" --arg now "${3:-$(held_now)}" '
    (.held[$p + ":" + $os] // .held[$os] // null) as $e
    | if $e == null then ""
      elif (($e.expires // "") | length) > 0 and ($e.expires <= $now) then ""
      else "\($e.since // "no since date")\t\($e.reason)\t\($e.source // "no source recorded")" end' 2>/dev/null | head -1
}
held_expired_entry() { # <product> <platform> [now] -> "expires<TAB>reason" when the date has passed, else empty
  printf '%s' "$HELD_JSON" | jq -r --arg p "$1" --arg os "$2" --arg now "${3:-$(held_now)}" '
    (.held[$p + ":" + $os] // .held[$os] // null) as $e
    | if $e == null then ""
      elif (($e.expires // "") | length) > 0 and ($e.expires <= $now) then "\($e.expires)\t\($e.reason)"
      else "" end' 2>/dev/null | head -1
}
is_mac_platform() { case "$1" in mac|mac-intel|macos|mac-arm64) return 0 ;; *) return 1 ;; esac; }
# A HELD MAC ROW EXPLAINS A MAC LEG AGAINST THE OTHER PLATFORMS, NOT TWO MAC LEGS AGAINST EACH OTHER.
mac_pair_disagrees() { is_mac_platform "$1" && is_mac_platform "$2"; }

blocked_entry() { # <platform> -> the declaration for it, or empty
  printf '%s' "$BLOCKED_JSON" | jq -r --arg p "$1" '.blocked[] | select(.platform==$p) | "\(.since)\t\(.reason)\t\(.evidence // "no evidence recorded")"' 2>/dev/null | head -1
}

# A FAMILY IS NOT ALWAYS IN THIS REPOSITORY. redline-desktop publishes its desktop releases into
# aethongroup/redline-downloads, where the tag is the plain v<version> rather than redline-desktop-v<version> -
# products.json's own note says so and says a reader must pass --repo. Read against this repository it looked
# UNWATCHED, which is a declaration disagreeing with a tag prefix only because the tags were never here. The two
# fields are read per family: "repo" names the repository, "tag_prefix" the tag shape inside it. Absent, the
# family is read from --repo with <family>-v, which is every other family.
repo_of() { # <family> -> the repository its releases are published in
  local r
  r=$(jq -r --arg f "$1" '.release_platforms[$f].repo // empty' "$HERE/products.json" 2>/dev/null)
  printf '%s\n' "${r:-$REPO}"
}

prefix_of() { # <family> -> the tag prefix inside that repository
  local pre
  pre=$(jq -r --arg f "$1" '.release_platforms[$f].tag_prefix // empty' "$HERE/products.json" 2>/dev/null)
  printf '%s\n' "${pre:-$1-v}"
}

# The tag list of a repository that is not --repo, read once per run and kept, because ls-remote on a second
# repository is a network call per family otherwise.
TAGLIST_DIR=""
tags_of() { # <repo> -> its tags, one per line
  local repo=$1 f
  [ "$repo" = "$REPO" ] && { printf '%s\n' "$TAGS"; return 0; }
  [ -n "$TAGLIST_DIR" ] || TAGLIST_DIR=$(mktemp -d)
  f="$TAGLIST_DIR/$(printf '%s' "$repo" | tr '/.' '__')"
  [ -r "$f" ] || timeout -k 10 120 git ls-remote --tags --refs "https://github.com/$repo" 2>/dev/null | sed 's|.*refs/tags/||' > "$f"
  cat "$f"
}

# family_version runs inside $( ), so a global it sets is lost. The published date of the release it returns
# is written to this file instead: the blocked declaration is judged against that date, so it has to survive
# the subshell.
FV_META=$(mktemp)
trap 'rm -f "$FV_META" "$FV_META.tmp"' EXIT

read_releases() { # sets RELEASES_JSON (fixture mode) or TAGS (live mode)
  if [ -n "$RELEASES" ]; then
    [ -r "$RELEASES" ] || { echo "COULD-NOT-RUN: the release list $RELEASES cannot be read"; return 3; }
    RELEASES_JSON=$(cat "$RELEASES")
    printf '%s' "$RELEASES_JSON" | jq -e 'type=="array"' >/dev/null 2>&1 || {
      echo "COULD-NOT-RUN: the release list did not come back as JSON, so nothing was compared"; return 3; }
    return 0
  fi
  # THE TAG LIST, NOT A WINDOW OF RELEASES. The first version of this read the newest hundred releases and
  # reported seven desktop families as never having shipped any platform, because this repository's newest
  # hundred are dominated by payload, web and android tags and whole desktop families fell outside it. A
  # window that does not contain the thing is not a measurement of the thing, and widening the window is the
  # same defect with a later failure. ls-remote costs no API budget and sees every tag; the release itself is
  # then read by tag, a few calls per family instead of a hundred releases that are mostly not wanted.
  command -v git >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no git here, so the tag list cannot be read"; return 3; }
  TAGS=$(timeout -k 10 120 git ls-remote --tags --refs "https://github.com/$REPO" 2>/dev/null | sed 's|.*refs/tags/||') || {
    echo "COULD-NOT-RUN: the tag list could not be read from $REPO"; return 3; }
  [ -n "$TAGS" ] || { echo "COULD-NOT-RUN: $REPO answered no tags, so nothing was compared"; return 3; }
  command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh here, so a release cannot be read by tag"; return 3; }
}

# family_version <family> <platform> : the newest published version of that family that carries that
# platform's asset, or empty when the platform has never shipped in that family.
family_version() {
  local family=$1 platform=$2 exts v tags t json ok
  exts=$(jq -r --arg f "$family" --arg p "$platform" \
    '.release_platforms[$f].assets[$p] // [] | .[]' "$HERE/products.json" 2>/dev/null | tr '\n' '|')
  [ -n "$exts" ] || return 0
  if [ -n "${RELEASES_JSON:-}" ]; then
    printf '%s' "$RELEASES_JSON" | jq -r --arg pre "${family}-v" --arg exts "$exts" '
      [ .[] | select(.draft==false)
        | select(.tag_name|startswith($pre))
        # . as $n binds the asset name; without the inner binding the endswith ran against the name itself
        # and every platform looked absent.
        | select([.assets[].name] | any(. as $n | ($exts|split("|")) | any(. as $e | $e != "" and ($n|endswith($e)))))
        | "\(.tag_name)\t\(.published_at // "")" ]
      | sort_by(ltrimstr($pre) | split(".") | map(tonumber? // 0))
      | last // ""' 2>/dev/null > "$FV_META.tmp"
    local rec; rec=$(cat "$FV_META.tmp" 2>/dev/null)
    printf '%s' "${rec%%$'\t'*}" | sed "s/^${family}-v//"
    printf '%s' "${rec#*$'\t'}" > "$FV_META"
    return 0
  fi
  local repo pre
  repo=$(repo_of "$family"); pre=$(prefix_of "$family")
  tags=$(tags_of "$repo" | grep -E "^${pre}[0-9]" | sort -Vr | head -4)
  if [ -z "$tags" ]; then printf 'UNWATCHED'; return 0; fi
  # A READ THAT FAILED IS NOT A PLATFORM THAT NEVER SHIPPED. Measured 2026-12-22, run 51172048846: every
  # release read for one family failed, family_version printed an empty version, and check_all called that
  # "MISSING: declares <platform> and no published release carries it" and exited 1 - a refusal dressed as a
  # finding, in a gate whose own words for it are could-not-run. The count of failed reads is kept now, and a
  # family none of whose reads answered returns 3 so check_all can say nothing was measured. 
  local tried=0 failed=0
  local WHY; WHY="$(mktemp)"
  for t in $tags; do
    tried=$((tried+1))
    # The reason a read failed is kept, not thrown away: a tag endpoint that 404s (no such tag) and one that
    # times out or answers 401 are different findings, and this gate exists to tell them apart. Kept in a file
    # because this runs in a loop and a variable would be overwritten by the next tag.
    if ! json=$(timeout -k 10 45 gh api "repos/$repo/releases/tags/$t" 2>"$WHY"); then
      failed=$((failed+1))
      # A 404 HERE IS USUALLY A DRAFT, AND IT IS NAMED RATHER THAN NOISED ABOUT. A draft's tag has no ref, so
      # releases/tags/<tag> answers 404 for a release that exists and was never published - lucid-desktop-v1.10.142
      # is one, left as a record on 2026-12-23. The read still happens (it is how a published tag is resolved),
      # and the line says which release could not be read and why that is expected, so a reader is not sent
      # looking for a missing release that is sitting right there as a draft.
      if grep -qi 'not found' "$WHY" 2>/dev/null; then
        printf '  skipped %s: no such tag ref (a draft has none), so this release is not published and not counted\n' "$t" >&2
      else
        printf '  could not read %s: %s\n' "$t" "$(tr '\n' ' ' < "$WHY" | cut -c1-160)" >&2
      fi
      continue
    fi
    ok=$(printf '%s' "$json" | jq -r --arg exts "$exts" '
      select(.draft==false)
      | select([.assets[].name] | any(. as $n | ($exts|split("|")) | any(. as $e | $e != "" and ($n|endswith($e)))))
      | "yes"' 2>/dev/null)
    if [ "$ok" = "yes" ]; then
      printf '%s' "$(printf '%s' "$json" | jq -r '.published_at // ""')" > "$FV_META"
      printf '%s' "${t#${pre}}"; return 0
    fi
  done
  if [ "$tried" -gt 0 ] && [ "$failed" -eq "$tried" ]; then return 3; fi
  printf ''
}

product_of() { # the product a family belongs to: the tag family minus its platform word
  local f=$1
  # A newline, not a bare printf: without it every product ran together on one line and sort -u saw one
  # name, so the loop below compared nothing while reporting nothing.
  for suffix in -full-android -android-store -android -desktop -mac -web; do
    case "$f" in *"$suffix") printf '%s\n' "${f%"$suffix"}"; return 0 ;; esac
  done
  printf '%s\n' "$f"
}

check_all() {
  local families products p f plat v vrc bad=0 unmeasured=0 declared=0 blocked=0 held=0
  # A note or any other non-object entry in release_platforms is skipped rather than read as a family: one
  # string in that map made jq abort and this compared a single product while printing nothing about the rest.
  families=$(jq -r '.release_platforms | to_entries[] | select(.value|type=="object") | select(.value.platforms) | .key' "$HERE/products.json" 2>/dev/null)
  [ -n "$families" ] || { echo "COULD-NOT-RUN: products.json declares no release_platforms, so there is nothing to compare"; return 3; }
  products=$(for f in $families; do product_of "$f"; done | sort -u)
  for p in $products; do
    [ -z "$ONLY_PRODUCT" ] || [ "$p" = "$ONLY_PRODUCT" ] || continue
    local names="" versions="" first="" first_name=""
    for f in $families; do
      # A FAMILY WHOSE PRODUCT CANNOT BE READ IS NOT "NOT THIS PRODUCT". The comparison below treats an empty
      # answer as a family that belongs to someone else and skips it, so a read that failed would quietly drop a
      # family out of the parity check - the missing answer that reads as agreement.
      _pf=$(product_of "$f")
      [ -n "$_pf" ] || { echo "FAIL: the product of family $f could not be read, so its platforms were not compared with anything"; exit 1; }
      [ "$_pf" = "$p" ] || continue
      case " $RETIRED " in
        *" $f "*) echo "RETIRED: $f is a retired tag family, so its platforms are not expected to move (see RETIRED in this file)"; continue ;;
      esac
      for plat in $(jq -r --arg f "$f" '.release_platforms[$f].platforms // [] | .[]' "$HERE/products.json"); do
        case " $DESKTOP_PLATFORMS " in *" $plat "*) ;; *) continue ;; esac
        declared=$((declared+1))
        v=$(family_version "$f" "$plat"); vrc=$?
        if [ "$vrc" -eq 3 ]; then
          echo "COULD-NOT-RUN: $f/$plat could not be read this run - every release read for it failed - so whether it is at its product's number was not measured"
          unmeasured=1
          continue
        fi
        if [ "$v" = "UNWATCHED" ]; then
          # A DECLARATION THAT NAMES NOTHING IS NOT A PLATFORM THAT SHIPPED NOTHING. products.json still keys
          # some families by a tag prefix the fleet stopped using (prism's note says its tag is prism-v<version>
          # while every release is prism-desktop-v...), and calling that a missing platform is the false red
          # this check was held back for. It is named, once per family, and it does not fail the run.
          echo "UNWATCHED: $f declares $plat but no tag $f-v* exists, so nothing can be measured for that family - the declaration and the tag prefix disagree"
          continue
        fi
        if [ -z "$v" ]; then
          # A BLOCKED PLATFORM THAT HAS NEVER SHIPPED IS BLOCKED, NOT MISSING. Measured 2026-12-24 11:27Z:
          # lucid-desktop declares mac and no published release has ever carried a mac asset, so this branch
          # said MISSING and failed - while blocked-platforms.json has declared mac blocked since 2026-12-22
          # with a reason. The blocked check below only ran for platforms that HAD a number to compare, so the
          # one case where the block explains everything was the one case it never reached. A declaration with
          # a reason is read as a decision here too, and the row still prints what is missing.
          local bent
          # A PLATFORM THE DECLARATION NAMES NEVER SHIPPED AT ALL, WHICH IS ITS OWN SENTENCE. lucid's mac has no
          # release carrying a dmg at any number, so it is not "behind" - it is missing, and the reason it is
          # missing is the one the declaration holds. Both facts print.
          local heldn
          local hx1
          hx1=$(held_expired_entry "$p" "$plat")
          if [ -n "$hx1" ]; then
            echo "EXPIRED: $plat's declaration ended at ${hx1%%$'\t'*} - ${hx1#*$'\t'}. It explains nothing from that moment, so this row is a disagreement again."
            echo "MISSING: $f declares $plat and no published release carries a $plat asset, so that platform has never shipped at any number"
            bad=1
            continue
          fi
          heldn=$(held_entry "$p" "$plat")
          if [ -n "$heldn" ]; then
            local hns=${heldn%%$'\t'*}; local hnr=${heldn#*$'\t'}; local hnreason=${hnr%%$'\t'*}; local hnsource=${hnr#*$'\t'}
            echo "HELD: $f declares $plat and no published release carries a $plat asset, so that platform has never shipped at any number; $plat is declared since $hns - $hnreason ($hnsource)"
            held=$((held+1))
            continue
          fi
          bent=$(blocked_entry "$plat")
          if [ -n "$bent" ]; then
            echo "BLOCKED: $f declares $plat and no published release carries a $plat asset; $plat is declared blocked since ${bent%%$'\t'*} - ${bent#*$'\t'}"
            continue
          fi
          echo "MISSING: $f declares $plat and no published release carries a $plat asset, so that platform has never shipped at any number"
          bad=1
          continue
        fi
        pub=$(cat "$FV_META" 2>/dev/null)
        names="$names $f/$plat"
        if [ -z "$first" ]; then first=$v; first_name="$f/$plat"; first_pub=$pub; fi
        if [ "$v" != "$first" ]; then
          # WHICH SIDE IS BEHIND decides whether this is a drift or a block: a product is only drifting if both
          # sides could have built. The lagging side is the lower version, compared with sort -V so 1.10.9 and
          # 1.10.10 order correctly.
          _lower=$(printf '%s\n%s\n' "$first" "$v" | sort -V | head -1)
          if [ "$_lower" = "$v" ]; then
            lag_ver=$v; lag_name="$f/$plat"; lag_pub=$pub; lead_ver=$first; lead_name=$first_name
          else
            lag_ver=$first; lag_name=$first_name; lag_pub=$first_pub; lead_ver=$v; lead_name="$f/$plat"
          fi
          lag_plat=${lag_name##*/}; lead_plat=${lead_name##*/}
          if mac_pair_disagrees "$lag_plat" "$lead_plat"; then
            echo "DISAGREE: $p is $lag_ver on $lag_name and $lead_ver on $lead_name - two macOS families of one product are at two numbers, and the runner hole explains a mac leg lagging the other platforms, never two mac legs disagreeing with each other"
            bad=1
            versions="$versions $v"
            continue
          fi
          local hx2
          hx2=$(held_expired_entry "$p" "$lag_plat")
          if [ -n "$hx2" ]; then
            echo "EXPIRED: $lag_plat's declaration ended at ${hx2%%$'\t'*} - ${hx2#*$'\t'}. A declaration that outlives its date is a permanent exemption, so this row is a disagreement again."
            echo "DISAGREE: $p is $lag_ver on $lag_name and $lead_ver on $lead_name - one product, two numbers"
            bad=1
            versions="$versions $v"
            continue
          fi
          heldn=$(held_entry "$p" "$lag_plat")
          if [ -n "$heldn" ]; then
            local hsince=${heldn%%$'\t'*}; local hrest=${heldn#*$'\t'}; local hreason=${hrest%%$'\t'*}; local hsource=${hrest#*$'\t'}
            if [ -n "$lag_pub" ] && [ "${lag_pub%%T*}" \> "${hsince%%T*}" ]; then
              echo "STALE HELD DECLARATION: $lag_plat is declared held since $hsince, but $lag_name published on ${lag_pub%%T*} - after the declaration - so the declaration has expired and this row is a disagreement again. Remove or re-measure the $lag_plat entry in tools/release/parity-held-reasons.json."
              echo "DISAGREE: $p is $lag_ver on $lag_name and $lead_ver on $lead_name - one product, two numbers"
              bad=1
            else
              echo "HELD: $lag_plat $lag_ver against $lead_plat $lead_ver - $p's platforms are two numbers apart, and $lag_plat is behind on a declared hole since $hsince: $hreason ($hsource). Not a drift while the declaration stands; a $lag_plat release published after $hsince ends it, and the row prints both numbers so the gap stays visible."
              held=$((held+1))
            fi
            versions="$versions $v"
            continue
          fi
          decl=$(blocked_entry "$lag_plat")
          if [ -n "$decl" ]; then
            since=${decl%%$'\t'*}; rest=${decl#*$'\t'}; reason=${rest%%$'\t'*}; evidence=${rest#*$'\t'}
            # STRICTLY AFTER THE SINCE DATE, AND THAT IS AN ASSUMPTION WORTH SEEING. A release published ON
            # the since date counts as blocked, not as the block having ended. That is right for this one:
            # the wall started on 2026-12-22 and forge-mac's last release is dated 2026-12-22, so a >= here
            # would have called the block stale on the day it was declared. It will be wrong for a block
            # declared mid-day whose platform then publishes that same afternoon - that release would be
            # read as blocked for up to a day. If a block is ever declared part-way through a day, this
            # comparison is the line to change, and the fix is a timestamp rather than a date.
            if [ -n "$lag_pub" ] && [ "${lag_pub%%T*}" \> "$since" ]; then
              echo "STALE DECLARATION: $lag_plat is declared blocked since $since, but $lag_name published on ${lag_pub%%T*} - after the block was declared - so the block has expired and this row is a disagreement again. Remove the $lag_plat entry from tools/release/blocked-platforms.json."
              echo "DISAGREE: $p is $lag_ver on $lag_name and $lead_ver on $lead_name - one product, two numbers"
              bad=1
            else
              echo "BLOCKED: $lag_plat $lag_ver against $lead_plat $lead_ver - $p's platforms are two numbers apart, and $lag_plat is declared blocked since $since: $reason ($evidence). This row is not a drift while the block stands; the gap is shown so a reader can see how wide it is."
              blocked=$((blocked+1))
            fi
          else
            echo "DISAGREE: $p is $first on $first_name and $v on $f/$plat - one product, two numbers"
            bad=1
          fi
        fi
        versions="$versions $v"
      done
    done
    [ -n "$names" ] && echo "product $p: $names -> $versions"
  done
  [ "$declared" -gt 0 ] || { echo "COULD-NOT-RUN: no desktop platform is declared anywhere, so nothing was compared"; return 3; }
  if [ "$bad" -eq 1 ]; then return 1; fi
  if [ "$unmeasured" -eq 1 ]; then echo "COULD-NOT-RUN: at least one declared platform could not be read, so this run does not say every product is at one number"; return 3; fi
  if [ "$held" -gt 0 ] || [ "$blocked" -gt 0 ]; then
    echo "PASS with $held HELD row(s) and $blocked BLOCKED row(s): every declared desktop platform is published or declared, and the only products two numbers apart are the ones whose lagging side carries a declaration - each row above prints both numbers, the declaration's since date, its reason and its source, so nothing here is a drift being excused."
    return 0
  fi
  echo "PASS: every declared desktop platform is published and each product is at one number"; return 0
}

if [ "$SELFTEST" = yes ]; then
  tmp=$(mktemp -d); bad=0
  # The fixtures mirror the real declaration: lucid-desktop is ONE family carrying mac, windows and linux, so
  # a platform that stops shipping shows up as a family whose newest release lacks that asset - which is
  # exactly how LUCID's Windows leg disappeared for six releases.
  cat > "$tmp/agree.json" <<'J'
[{"tag_name":"lucid-desktop-v1.10.120","draft":false,"assets":[{"name":"LUCID-1.10.120.AppImage"},{"name":"LUCID-1.10.120.exe"},{"name":"LUCID-1.10.120.dmg"}]}]
J
  # published_at is on these two because the blocked declaration is judged against the date the lagging side
  # last published: 1.10.118 is the newest release that carries a dmg, so that date is the mac side's.
  cat > "$tmp/behind.json" <<'J'
[{"tag_name":"lucid-desktop-v1.10.118","draft":false,"published_at":"2026-12-20T10:00:00Z","assets":[{"name":"LUCID-1.10.118.AppImage"},{"name":"LUCID-1.10.118.exe"},{"name":"LUCID-1.10.118.dmg"}]},
 {"tag_name":"lucid-desktop-v1.10.120","draft":false,"published_at":"2026-12-23T10:00:00Z","assets":[{"name":"LUCID-1.10.120.AppImage"},{"name":"LUCID-1.10.120.exe"}]}]
J
  cat > "$tmp/never.json" <<'J'
[{"tag_name":"lucid-desktop-v1.10.120","draft":false,"assets":[{"name":"LUCID-1.10.120.AppImage"},{"name":"LUCID-1.10.120.exe"}]}]
J
  ONLY_PRODUCT=lucid
  # No declaration for the first cases: they are about what the gate says when nothing is blocked.
  printf '{"blocked":[]}' > "$tmp/none.json"
  printf '{"blocked":[{"platform":"mac","reason":"fixture: mac cannot build","since":"2026-12-22","evidence":"fixture"}]}' > "$tmp/blocked.json"
  printf '{"blocked":[{"platform":"mac","reason":"fixture: mac cannot build","since":"2026-12-01","evidence":"fixture"}]}' > "$tmp/blocked-stale.json"
  printf '{"blocked":[{"platform":"mac","since":"2026-12-22"}]}' > "$tmp/blocked-noreason.json"
  # THE HELD DECLARATION, which is the same file the time gate reads. The mac fixture published 2026-12-20, so
  # a declaration since 2026-12-23 explains it and one since 2026-12-01 does not.
  printf '{"held":{"mac":{"since":"2026-12-23T03:29:17Z","reason":"fixture: no macOS runner was granted","source":"fixture: probe run 52204625364"}}}' > "$tmp/held.json"
  printf '{"held":{"mac":{"since":"2026-12-01T00:00:00Z","reason":"fixture: an old declaration","source":"fixture"}}}' > "$tmp/held-stale.json"
  printf '{"held":{"mac":{"since":"2026-12-23T03:29:17Z"}}}' > "$tmp/held-noreason.json"
  printf '{"held":{"lucid:mac":{"since":"2026-12-23T03:29:17Z","reason":"fixture: product-scoped","source":"fixture"}}}' > "$tmp/held-scoped.json"
  BLOCKED_FILE="$tmp/none.json"; load_blocked || exit 3
  case_run() { # name wanted file
    # read_releases FIRST: check_all compares against $RELEASES_JSON, and the self-test used to call it
    # without loading the fixture, so every family read as having no release at all.
    local name=$1 want=$2 file=$3 got
    RELEASES="$file"
    if read_releases; then check_all >/tmp/pvp.out 2>&1; got=$?; else got=3; fi
    if [ "$got" != "$want" ]; then echo "FAIL $name -> exit $got, wanted $want: $(tail -1 /tmp/pvp.out)"; bad=$((bad+1));
    else echo "ok   $name"; fi
  }
  case_run 'two platforms at one number pass' 0 "$tmp/agree.json"
  case_run 'a mac one number behind is refused' 1 "$tmp/behind.json"
  grep -q 'DISAGREE' /tmp/pvp.out || { echo "FAIL the disagreement is not named"; bad=$((bad+1)); }
  case_run 'a platform that never shipped is named missing, not passed' 1 "$tmp/never.json"
  grep -q 'MISSING: lucid-desktop' /tmp/pvp.out || { echo "FAIL the missing platform is not named"; bad=$((bad+1)); }
  echo 'not json' > "$tmp/junk.json"
  case_run 'an unreadable list is could-not-look' 3 "$tmp/junk.json"

  # THE BLOCKED DECLARATION, THREE WAYS. A block in force makes the row BLOCKED and the run passes with the
  # row printed; a block older than the lagging side's own release is STALE and the row is a disagreement
  # again; a declaration with no reason is refused rather than read as a decision.
  BLOCKED_FILE="$tmp/blocked.json"; load_blocked || exit 3
  case_run 'a declared-blocked mac row passes' 0 "$tmp/behind.json"
  grep -q '^BLOCKED: mac 1.10.118 against' /tmp/pvp.out || { echo "FAIL the blocked row does not print both numbers"; bad=$((bad+1)); }
  grep -q 'since 2026-12-22' /tmp/pvp.out || { echo "FAIL the blocked row does not print the since date"; bad=$((bad+1)); }
  # Two rows, not one: mac is compared against windows and against linux, and each comparison is its own row.
  grep -q 'PASS with 0 HELD row(s) and 2 BLOCKED row(s)' /tmp/pvp.out || { echo "FAIL the pass does not count the blocked rows"; bad=$((bad+1)); }
  BLOCKED_FILE="$tmp/blocked-stale.json"; load_blocked || exit 3
  case_run 'a declaration older than the lagging side is stale and the row is a disagreement' 1 "$tmp/behind.json"
  grep -q 'STALE DECLARATION' /tmp/pvp.out || { echo "FAIL the stale declaration is not named"; bad=$((bad+1)); }
  BLOCKED_FILE="$tmp/blocked-noreason.json"
  if load_blocked >/tmp/pvp.out 2>&1; then echo "FAIL a declaration with no reason was accepted"; bad=$((bad+1));
  else echo "ok   a declaration with no reason is refused"; fi
  # THE HELD DECLARATION, FOUR WAYS: it explains a mac row that lags, it stops explaining once the mac side
  # publishes after it, it is refused with no reason, and it never explains two macOS families of one product.
  HELD_FILE="$tmp/held.json"; load_held || exit 3
  case_run 'a mac row behind on a declared hole passes and prints the hole' 0 "$tmp/behind.json"
  grep -q '^HELD: mac 1.10.118 against' /tmp/pvp.out || { echo "FAIL the held row does not print both numbers"; bad=$((bad+1)); }
  grep -q 'no macOS runner was granted' /tmp/pvp.out || { echo "FAIL the held row does not print the reason"; bad=$((bad+1)); }
  grep -q 'probe run 52204625364' /tmp/pvp.out || { echo "FAIL the held row does not print the source"; bad=$((bad+1)); }
  HELD_FILE="$tmp/held-stale.json"; load_held || exit 3
  case_run 'a declaration older than the mac side is stale and the row is a disagreement' 1 "$tmp/behind.json"
  grep -q 'STALE HELD DECLARATION' /tmp/pvp.out || { echo "FAIL the stale held declaration is not named"; bad=$((bad+1)); }
  HELD_FILE="$tmp/held-noreason.json"
  if load_held >/tmp/pvp.out 2>&1; then echo "FAIL a held declaration with no reason was accepted"; bad=$((bad+1));
  else echo "ok   a held declaration with no reason is refused"; fi
  HELD_FILE="$tmp/held-scoped.json"; load_held || exit 3
  if [ -n "$(held_entry lucid mac)" ]; then echo "ok   a product-scoped held key is read"; else echo "FAIL a product-scoped held key was not read"; bad=$((bad+1)); fi
  if mac_pair_disagrees mac mac-intel && ! mac_pair_disagrees mac windows; then echo "ok   two macOS families are a pair the hole never explains"; else echo "FAIL the macOS pair rule is wrong"; bad=$((bad+1)); fi
  # A held declaration for another product's mac does not explain lucid's row.
  printf '{"held":{"forge:mac":{"since":"2026-12-23T03:29:17Z","reason":"fixture: forge only","source":"fixture"}}}' > "$tmp/held-other.json"
  BLOCKED_FILE="$tmp/none.json"; load_blocked || exit 3
  HELD_FILE="$tmp/held-other.json"; load_held || exit 3
  case_run 'a held declaration for another product does not explain this row' 1 "$tmp/behind.json"
  rm -rf "$tmp"
  if [ "$bad" -eq 0 ]; then echo 'SELF-TEST OK: 14 cases - agreement passes, a number behind is refused by name, a platform that never shipped is named missing, an unreadable list is could-not-look, a declared-blocked row passes with both numbers and its date, a stale declaration turns the row back into a disagreement, a declaration with no reason is refused, and the held declaration explains a mac row that lags, expires when the mac side publishes after it, is refused with no reason, is read product-scoped, and never explains two macOS families of one product'; exit 0; fi
  echo "selftest FAILED: $bad case(s)"; exit 1
fi

read_releases || exit $?
load_blocked || exit $?
load_held || exit $?
check_all
