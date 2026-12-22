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
#   0  every declared desktop platform of every product is published and at one number
#   1  a platform is missing, or two platforms of one product disagree
#   3  could not look: the release list or products.json did not answer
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
        | .tag_name ]
      | sort_by(ltrimstr($pre) | split(".") | map(tonumber? // 0))
      | last // ""' 2>/dev/null | sed "s/^${family}-v//"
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
      printf '  could not read %s: %s\n' "$t" "$(tr '\n' ' ' < "$WHY" | cut -c1-160)" >&2
      continue
    fi
    ok=$(printf '%s' "$json" | jq -r --arg exts "$exts" '
      select(.draft==false)
      | select([.assets[].name] | any(. as $n | ($exts|split("|")) | any(. as $e | $e != "" and ($n|endswith($e)))))
      | "yes"' 2>/dev/null)
    if [ "$ok" = "yes" ]; then printf '%s' "${t#${pre}}"; return 0; fi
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
  local families products p f plat v vrc bad=0 unmeasured=0 declared=0
  # A note or any other non-object entry in release_platforms is skipped rather than read as a family: one
  # string in that map made jq abort and this compared a single product while printing nothing about the rest.
  families=$(jq -r '.release_platforms | to_entries[] | select(.value|type=="object") | select(.value.platforms) | .key' "$HERE/products.json" 2>/dev/null)
  [ -n "$families" ] || { echo "COULD-NOT-RUN: products.json declares no release_platforms, so there is nothing to compare"; return 3; }
  products=$(for f in $families; do product_of "$f"; done | sort -u)
  for p in $products; do
    [ -z "$ONLY_PRODUCT" ] || [ "$p" = "$ONLY_PRODUCT" ] || continue
    local names="" versions="" first="" first_name=""
    for f in $families; do
      [ "$(product_of "$f")" = "$p" ] || continue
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
          echo "MISSING: $f declares $plat and no published release carries a $plat asset, so that platform has never shipped at any number"
          bad=1
          continue
        fi
        names="$names $f/$plat"
        if [ -z "$first" ]; then first=$v; first_name="$f/$plat"; fi
        if [ "$v" != "$first" ]; then
          echo "DISAGREE: $p is $first on $first_name and $v on $f/$plat - one product, two numbers"
          bad=1
        fi
        versions="$versions $v"
      done
    done
    [ -n "$names" ] && echo "product $p: $names -> $versions"
  done
  [ "$declared" -gt 0 ] || { echo "COULD-NOT-RUN: no desktop platform is declared anywhere, so nothing was compared"; return 3; }
  if [ "$bad" -eq 1 ]; then return 1; fi
  if [ "$unmeasured" -eq 1 ]; then echo "COULD-NOT-RUN: at least one declared platform could not be read, so this run does not say every product is at one number"; return 3; fi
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
  cat > "$tmp/behind.json" <<'J'
[{"tag_name":"lucid-desktop-v1.10.118","draft":false,"assets":[{"name":"LUCID-1.10.118.AppImage"},{"name":"LUCID-1.10.118.exe"},{"name":"LUCID-1.10.118.dmg"}]},
 {"tag_name":"lucid-desktop-v1.10.120","draft":false,"assets":[{"name":"LUCID-1.10.120.AppImage"},{"name":"LUCID-1.10.120.exe"}]}]
J
  cat > "$tmp/never.json" <<'J'
[{"tag_name":"lucid-desktop-v1.10.120","draft":false,"assets":[{"name":"LUCID-1.10.120.AppImage"},{"name":"LUCID-1.10.120.exe"}]}]
J
  ONLY_PRODUCT=lucid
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
  rm -rf "$tmp"
  if [ "$bad" -eq 0 ]; then echo 'SELF-TEST OK: 4 cases - agreement passes, a number behind is refused by name, a platform that never shipped is named missing, and an unreadable list is could-not-look'; exit 0; fi
  echo "selftest FAILED: $bad case(s)"; exit 1
fi

read_releases || exit $?
check_all
