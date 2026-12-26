#!/usr/bin/env bash
# deploy-version-has-release.sh - a site may not serve a version no build exists for.
#
# Why: on 11 Dec a docs push from another lane triggered lucid-web-deploy against a tree whose
# version.json already said 1.10.15, while the desktop build for 1.10.15 had not been cut. The deploy was
# still pending, so a person cancelled it - and "whoever pushes next needs to know" is a rule that lives in
# a message instead of in the deploy. This puts it in the deploy: the site's version must have a release
# behind it before anything is served, so a stray push cannot put a visitor ahead of a build that exists.
#
# It is the same assertion the publish boundary already makes, pointed one step earlier.
#
#   bash tools/release/deploy-version-has-release.sh <tree> [--repo owner/name] [--tag-prefix lucid-desktop-v]
#
# The release must be published, not merely present. The ship order puts the publish before the site deploy,
# so a published release is exactly what the deploy should find. A draft is refused in its own words: a draft
# is a build nobody can download, so every link on the page would 404 for the person who tapped it. What it
# will not accept is no release at all, which is a third sentence, distinct from the draft refusal.
#
# Endings, from tools/gate/codes.json:
#   0  a published release exists for the version the tree would serve, and the log names it as published
#   1  MEASURED, and the answer is no: the version the tree would serve is absent from the releases, or
#      exists only as a draft. Both are facts about the release list this script read, so they are a
#      verdict and not a gap - a caller that gates on this may refuse with its own words.
#   3  nothing was measured: the release list could not be read, it did not come back as JSON, or the tree
#      does not say which version it would serve. A caller that gates on this must not read it as a
#      missing release; a rate limit or a bad token says nothing about whether a build exists.
#
# This split used to be one ending (3) for all four states, which made a gate unable to tell "no build
# exists" from "I could not look". Measured 2026-12-24 on the IDENT 2.2.90 cut: the web deploy needed to
# refuse a version nobody could install, and the only code it got back was the one that means unmeasured.
set -uo pipefail
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq on this machine, so nothing was proved here"; exit 3; }
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
. "$HERE/../gate/verdict.sh" 2>/dev/null || true

die3() { echo "COULD NOT MEASURE: $*"; exit 3; }
die1() { echo "NO BUILD CARRIES IT: $*"; exit 1; }

# --self-test is a tree argument on the way in and a dispatch at the bottom, because the functions it needs
# are defined further down: reading it as a tree is what the first run did, and it reported could-not-measure
# about a directory called "--self-test".
TREE=${1:-}
shift || true
REPO=${REPO:-aethongroup/aethon-desktop}
PREFIX=lucid-desktop-v
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO=$2; shift 2 ;;
    --tag-prefix) PREFIX=$2; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

version_of() {  # version_of <tree>: the version.json the deploy would serve, or empty
  [ -r "$1/version.json" ] || return 0
  jq -r '.version // empty' "$1/version.json" 2>/dev/null | head -1
}

# judge_state <state> <version> <tag>; the three answers, in one place so the fixture path and the live path
# cannot drift apart. A draft is refused because a draft is not downloadable: the site must never serve ahead
# of a build a person can actually fetch.
judge_state() {
  case "$1" in
    published) echo "the tree would serve $2, and $3 is published"; return 0 ;;
    draft) die1 "the tree says $2 and $3 exists as a draft and is not published, so its download links would 404 for anyone who tapped them - publish the complete release, then deploy" ;;
    *) die1 "the tree says $2 and no release exists for it ($3), so nothing is deployed. The site must never serve a version ahead of a build that exists: cut the payload, build it, publish it, then deploy." ;;
  esac
}

self_test() {
  local d fails=0 rc out
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  mkdir -p "$d/tree" "$d/fixtures"
  printf '{"product":"lucid","version":"1.10.15","build":"vd1af17a"}\n' > "$d/tree/version.json"
  # A release list with the tag in it, and one without: the lookup is a directory of tag names, so the
  # self-test exercises the same code path the workflow does without touching the network.
  # One line per release, "tag state": printf with two arguments and one %s repeats the format, which wrote
  # two lines and made the draft fixture read as a published tag with no state beside it.
  printf '%s %s\n' lucid-desktop-v1.10.15 published > "$d/fixtures/has"
  printf '%s %s\n' lucid-desktop-v1.10.15 draft > "$d/fixtures/draft"
  printf '%s %s\n' lucid-desktop-v1.10.14 published > "$d/fixtures/lacks"
  # A list where the only thing published for this version is a payload. This is the shape that shipped
  # 1.10.168: the payload was published, the desktop release was not, and the site went out anyway.
  printf '%s %s\n' lucide-payload-v1.10.15-vd1af17a published > "$d/fixtures/payloadonly"

  out=$(RELEASES_FILE="$d/fixtures/has" check "$d/tree"); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a version with a release behind it was refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '1.10.15' || { echo "self-test FAILED: the pass does not name the version"; fails=$((fails+1)); }

  out=$(RELEASES_FILE="$d/fixtures/draft" check "$d/tree"); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a version whose release is only a draft was not stopped with the measured verdict (rc=$rc, expected 1 - a draft is a fact about the release list, not a gap in reading it)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'exists as a draft and is not published' || { echo "self-test FAILED: the draft refusal does not say it is a draft, which is a different sentence from no release"; fails=$((fails+1)); }

  out=$(RELEASES_FILE="$d/fixtures/lacks" check "$d/tree"); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a version with no release behind it was not stopped with the measured verdict (rc=$rc, expected 1)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'the tree says 1.10.15' || { echo "self-test FAILED: the refusal does not name the tree's version"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'lucid-desktop-v1.10.15' || { echo "self-test FAILED: the refusal does not name the release it looked for"; fails=$((fails+1)); }

  out=$(RELEASES_FILE="$d/fixtures/payloadonly" check "$d/tree"); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a published payload was accepted in place of the desktop release (rc=$rc, expected 1) - the payload is a record of the site build, not the build a person installs"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'lucid-desktop-v1.10.15' || { echo "self-test FAILED: refusing a payload-only list does not name the desktop release it looked for"; fails=$((fails+1)); }

  out=$(RELEASES_FILE="$d/fixtures/nonexistent" check "$d/tree"); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: an unreadable release list was not stopped (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'could not be read' || { echo "self-test FAILED: an unreadable release list does not say so"; fails=$((fails+1)); }

  mkdir -p "$d/noversion"; printf '{}\n' > "$d/noversion/version.json"
  out=$(RELEASES_FILE="$d/fixtures/has" check "$d/noversion"); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: a tree that does not say its version was not stopped (rc=$rc)"; fails=$((fails+1)); }

  rm -rf "$d"
  if [ $fails -ne 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: a published release passes and names it; a draft is refused as a draft with the measured verdict (1), naming the 404 its links would give; a version with no release is stopped naming both, also 1; a published payload is refused in place of the desktop release, also 1, naming the desktop tag; an unreadable release list is could-not-measure (3); a tree that does not say its version is stopped (3)"
  return 0
}

check() {  # check <tree>; 0 or 3
  local tree=$1 v tag
  v=$(version_of "$tree")
  [ -n "$v" ] || die3 "the tree does not say which version it would serve (no version.json, or no .version in it), so whether a build exists for it cannot be asked"
  tag="$PREFIX$v"
  if [ -n "${RELEASES_FILE:-}" ]; then
    [ -r "$RELEASES_FILE" ] || die3 "the release list could not be read ($RELEASES_FILE), so whether $tag exists was not measured - nothing is deployed on a guess"
    STATE=$(awk -v t="$tag" '$1 == t { print ($2 == "draft" ? "draft" : "published"); found = 1 } END { if (!found) print "absent" }' "$RELEASES_FILE" | head -1)
    judge_state "$STATE" "$v" "$tag"
  else
    command -v gh >/dev/null 2>&1 || die3 "no gh here, so whether $tag exists could not be asked - nothing is deployed on a guess"
    # The release LIST, not the by-tag endpoint: a draft is a release that exists, and the ship order puts
    # the site's version up after the draft exists and before the publish. The by-tag endpoint answers 404
    # for a draft (checked against lucid-desktop-v1.10.15 while it was a draft), so using it deadlocked the
    # very order this gate exists to protect - the site refused a version whose draft was sitting there.
    if ! gh api "repos/$REPO/releases?per_page=100" --paginate > /tmp/.dvr.json 2>/tmp/.dvr.err; then
      die3 "the release list could not be read ($(tail -1 /tmp/.dvr.err 2>/dev/null)), so whether $tag exists was not measured - nothing is deployed on a guess"
    fi
    bash "$(dirname "$0")/jqbody.sh" --file /tmp/.dvr.json . >/dev/null 2>&1 || die3 "the release list did not come back as JSON, so whether $tag exists was not measured - nothing is deployed on a guess"
    # Three states, three answers. A draft is not a downloadable build: if the site served 1.10.15 while its
    # release was a draft, every download link on the page would 404 for the person who tapped it, which is
    # the failure this gate exists to prevent. So a draft is refused and named as what it is, which is a
    # different sentence from "no release exists" and tells the reader what to do next.
    STATE=$(jq -r --arg t "$tag" '([.[] | select(.tag_name == $t)] | if length == 0 then "absent" elif (.[0].draft) then "draft" else "published" end)' /tmp/.dvr.json)
    # THE PAYLOAD IS NOT A PASS HERE, and it used to be. When the desktop release was absent this branch
    # accepted a published payload whose record named the version, on the reasoning that the site is deployed
    # from the payload. That reasoning only held while the payload was packed AFTER the site had shipped the
    # version, which is the circle the ordering removed: the payload's own name carries the site build it was
    # packed against, so a version whose site had not shipped could not have a payload and a site whose payload
    # did not exist could not ship. The chain is now cut -> payload -> desktop release -> site deploy, so the
    # desktop release is the artifact that has to exist, for every product, and the payload is a record of the
    # site build - a record does not decide whether a deploy may run. 26 Dec 2026: this branch let
    # lucid-web-deploy publish 1.10.168 while lucid-desktop-v1.10.168 did not exist, which is the exact hole
    # the workflow edit above it was meant to close; the edit took the fallback out of the workflow and left
    # this one in the script it calls.
    judge_state "$STATE" "$v" "$tag"
  fi
  return 0
}

if [ "$TREE" = "--self-test" ]; then self_test; exit $?; fi
[ -n "$TREE" ] || { echo "usage: deploy-version-has-release.sh <tree> [--repo owner/name] [--tag-prefix P] | --self-test" >&2; exit 2; }
check "$TREE"
