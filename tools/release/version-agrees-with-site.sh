#!/usr/bin/env bash
# version-agrees-with-site.sh - the number in the tree, the number the site serves, and the number
# the newest published release carries are three different facts, and a cut is only honest when the
# first two are equal and the third is behind.
#
# Measured 2026-12-25: nur-version.txt said 1.0.20, the site served 1.0.20, and the newest published
# release was nur-desktop-v1.0.16 - so a dispatch failed on "the dispatch asks for 1.0.21 and
# nur-version.txt says 1.0.20", which named two numbers and neither of them was the one that mattered.
# The gap was four versions wide and nobody could see it. This prints all three, every time, and
# refuses the two shapes that are always wrong:
#
#   the tree is not the site   - a cut would publish a number the site does not advertise, or the
#                                site advertises a number no build carries (the same defect as a page
#                                carrying the id of the page it used to be)
#   the number is spent       - the newest published release already carries it, so the cut would
#                                either collide with it or republish identical bytes under a new stamp
#
# What it deliberately does NOT refuse: the tree being AHEAD of the newest published release. That is
# the gap this exists to show, and the cut that closes it is the fix. It says so, with both numbers.
#
# A GUARD THAT CANNOT LOOK MUST NOT PASS. If the site or the release list cannot be read, this exits 3
# and names the route it could not read; it never reports agreement it did not measure.
#
# Usage:
#   version-agrees-with-site.sh --file-version 1.0.20 --site https://nur-bpc.pages.dev \
#                              --tag-prefix nur-desktop-v [--allow-republished]
#   version-agrees-with-site.sh --self-test
set -u

fail() { echo "FAIL: $*"; exit 1; }
cannot() { echo "COULD-NOT-RUN: $*"; exit 3; }

judge() { # file site published allow_republished
  local file="$1" site="$2" pub="$3" allow="${4:-0}"
  echo "tree: $file | site: $site | newest published: ${pub:-none}"
  if [ -z "$pub" ]; then
    echo "PASS: nothing is published under this prefix yet, so $file is the first number this line carries"
    return 0
  fi
  if [ "$file" != "$site" ]; then
    echo "FAIL: the tree says $file and the site serves $site. A cut from this tree would publish a number the site does not advertise, or leave the site advertising a number no build carries - move one of them until they agree."
    return 1
  fi
  if [ "$file" = "$pub" ] && [ "$allow" != "1" ]; then
    echo "FAIL: $file is already published. A cut now would collide with that release or republish identical bytes under a new stamp; take the next number in the tree's own file first."
    return 1
  fi
  if [ "$file" = "$pub" ]; then
    echo "PASS: $file is already published and this run was told to allow that"
    return 0
  fi
  echo "PASS: the tree and the site agree on $file, and the newest published release is $pub - this cut closes a gap of $(( $(echo "$file" | awk -F. '{print $3+0}') - $(echo "$pub" | awk -F. '{print $3+0}') )) patch version(s) rather than opening one"
  return 0
}

if [ "${1:-}" = "--self-test" ]; then
  rc=0
  judge 1.0.20 1.0.20 1.0.16 >/tmp/vaws-t1 2>&1 || rc=1; grep -q '^PASS' /tmp/vaws-t1 && echo "PASS self-test: a tree that matches its site and is ahead of the release passes, naming both" || { echo "FAIL self-test: case 1"; rc=1; }
  judge 1.0.20 1.0.21 1.0.16 >/tmp/vaws-t2 2>&1 && { echo "FAIL self-test: a tree behind its site must be refused"; rc=1; } || grep -q '^FAIL: the tree says 1.0.20 and the site serves 1.0.21' /tmp/vaws-t2 && echo "PASS self-test: a tree behind the site is refused, naming both numbers" || { echo "FAIL self-test: case 2 wording"; rc=1; }
  judge 1.0.20 1.0.20 1.0.20 >/tmp/vaws-t3 2>&1 && { echo "FAIL self-test: a spent number must be refused"; rc=1; } || grep -q '^FAIL: 1.0.20 is already published' /tmp/vaws-t3 && echo "PASS self-test: a number that is already published is refused" || { echo "FAIL self-test: case 3 wording"; rc=1; }
  judge 1.0.20 1.0.20 1.0.20 1 >/tmp/vaws-t4 2>&1 && echo "PASS self-test: the same number is allowed when the run says it is republishing" || { echo "FAIL self-test: case 4"; rc=1; }
  judge 1.0.0 1.0.0 "" >/tmp/vaws-t5 2>&1 && grep -q 'nothing is published under this prefix' /tmp/vaws-t5 && echo "PASS self-test: the first release of a line passes without a published number" || { echo "FAIL self-test: case 5"; rc=1; }
  exit $rc
fi

FILE_VERSION=""; SITE=""; PREFIX=""; ALLOW=0
while [ $# -gt 0 ]; do
  case "$1" in
    --file-version) FILE_VERSION="${2:-}"; shift 2 ;;
    --site) SITE="${2:-}"; shift 2 ;;
    --tag-prefix) PREFIX="${2:-}"; shift 2 ;;
    --allow-republished) ALLOW=1; shift ;;
    *) fail "unknown argument: $1" ;;
  esac
done
[ -n "$FILE_VERSION" ] || fail "--file-version is empty, so there is nothing to compare"
[ -n "$SITE" ] || fail "--site is empty, so the site's number was never read"
[ -n "$PREFIX" ] || fail "--tag-prefix is empty, so no release could be looked up"

# A TOOL THIS GUARD NEEDS, ASSERTED BEFORE IT IS USED. Both of these were called without a check, and the
# failure each would have produced on a runner that lacks it is the voice of a different problem: no curl
# would have read as "the site's version.json could not be fetched", and no gh as "the release list could not
# be read" - two sentences about a network, when the truth is a tool that is not there. tools/ci/
# lint-tool-absence.py names both lines, and it is right to.
command -v curl >/dev/null 2>&1 || cannot "curl is not on this runner, so the site's version.json could not be fetched - the guard did not look, so it does not agree"
command -v gh >/dev/null 2>&1 || cannot "gh is not on this runner, so the release list could not be read - the guard did not look, so it does not agree"

SITE_JSON=$(curl -sS -m 20 "$SITE/version.json" 2>/dev/null) || cannot "the site's version.json could not be fetched from $SITE - the guard did not look, so it does not agree"
SITE_VERSION=$(printf '%s' "$SITE_JSON" | sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -1)
[ -n "$SITE_VERSION" ] || cannot "$SITE/version.json answered without a version field, so the site's number is unknown"

TAGS=$(gh api "repos/${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}/releases?per_page=100" --jq '.[] | select(.draft==false) | .tag_name' 2>/dev/null) || cannot "the release list could not be read from the API - the guard did not look, so it does not agree"
NEWEST=$(printf '%s\n' "$TAGS" | sed -n "s/^${PREFIX}//p" | sort -V | tail -1)

judge "$FILE_VERSION" "$SITE_VERSION" "$NEWEST" "$ALLOW"
