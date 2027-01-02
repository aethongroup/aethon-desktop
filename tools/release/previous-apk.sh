#!/usr/bin/env bash
# The apk a person already has on their phone, for the app this cut is about.
#
# WHY THIS IS MEASURED AND NOT INFERRED FROM A TAG. An upgrade proof is about one app: the previous build has to be
# the same package, or installing it and then installing these bytes over it measures nothing. Tags do not carry that
# fact - FERRY publishes desktop releases under the same "ferry-" prefix, and a tag that names a product says nothing
# about what the apk inside installs as. So candidates are found by shape and then CONFIRMED by reading the package
# out of the apk itself, and the first one that matches wins.
#
# THE COST IS ONE DOWNLOAD IN THE NORMAL CASE. Releases are walked newest first and the first apk whose package
# matches is the answer; a product's newest apk release is almost always the previous build. The walk only continues
# past a mismatch, which is what a product family that publishes several apps under one prefix looks like.
#
# FOUR ENDINGS, NOT TWO, BECAUSE "FOUND NOTHING" AND "LOOKED NOWHERE" ARE DIFFERENT ANSWERS. Measured 2027-01-02, the
# first draft of this tool had one sentence for both: a family prefix derived from a tag with no "-v" in it matched
# every published tag away, and the tool answered "no published release carries an apk that installs as <package>" -
# an absence, about a walk that never looked at a single release. The same shape sat on the limit: one product
# published 116 apk releases in three weeks, so stopping at --limit is a state a real cut reaches, and reporting it as
# "there is none" is the lie this tree spends its sentences on. So:
#   0  a candidate's apk installs as this package; its path is on stdout and the tag is on stderr
#   2  usage
#   3  could not look: the listing was unreadable, or the family prefix matched nothing, or the walk stopped at the
#      limit - each with its own sentence, and none of them a statement about what exists
#   4  looked and found nothing: every candidate in the family was read and none installs as this package
#
# A REJECTED CANDIDATE IS NAMED WITH THE PACKAGE IT MEASURED, not just as rejected. "skipped lucid-android-v1.10.168:
# its apk installs as com.aethon.alhayat, not com.aethon.lucid" is a sentence a person can check; "skipped" is not.
#
# Usage: previous-apk.sh <PACKAGE> [--before TAG] [--out DIR] [--repo OWNER/NAME] [--limit N] [--family PREFIX]
set -uo pipefail
PKG=${1:-}; shift || true
BEFORE=""; OUT=""; REPO="${GITHUB_REPOSITORY:-}"; LIMIT=60; FAMILY=""; FAMILY_DERIVED=0
while [ $# -gt 0 ]; do
  case "$1" in
    --before) BEFORE="${2:?}"; shift 2 ;;
    --out) OUT="${2:?}"; shift 2 ;;
    --repo) REPO="${2:?}"; shift 2 ;;
    --limit) LIMIT="${2:?}"; shift 2 ;;
    --family) FAMILY="${2:?}"; shift 2 ;;
    *) echo "previous-apk: unknown argument $1" >&2; exit 2 ;;
  esac
done
[ -n "$PKG" ] || { echo "usage: previous-apk.sh <PACKAGE> [--before TAG] [--out DIR] [--repo OWNER/NAME] [--limit N] [--family PREFIX]" >&2; exit 2; }
[ -n "$REPO" ] || { echo "COULD-NOT-RUN: no repo, and GITHUB_REPOSITORY is unset"; exit 3; }
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gh is not on PATH, so the release list cannot be read"; exit 3; }
command -v aapt >/dev/null 2>&1 || command -v aapt2 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: neither aapt nor aapt2 is on PATH, so an apk's package cannot be read"; exit 3; }

# A DIRECTORY THIS TOOL MADE IS CLEANED ONLY WHEN IT HAS NOTHING TO HAND BACK. On success the path on stdout is the
# answer and the caller installs it, so a trap that swept unconditionally would delete the thing it just found.
ERRLOG=$(mktemp)
OURS=""
if [ -z "$OUT" ]; then OURS=$(mktemp -d); OUT="$OURS"; fi
mkdir -p "$OUT"
cleanup() {
  local rc=$?
  rm -f "$ERRLOG"
  [ "$rc" -eq 0 ] || [ -z "$OURS" ] || rm -rf "$OURS"
}
trap cleanup EXIT

read_pkg() {
  local apk="$1" dump
  dump=$( (aapt dump badging "$apk" 2>/dev/null || aapt2 dump badging "$apk" 2>/dev/null) ) || return 1
  printf '%s\n' "$dump" | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | head -1
}

# NARROWED BY FAMILY, DECIDED BY PACKAGE. The family prefix is a cheap prefilter and nothing more: one product in
# this fleet has published 116 apk releases in three weeks, so a walk over every release would spend its whole budget
# inside that product before reaching the one being cut. The package read out of the apk is still what decides - the
# prefix only says where to look. It defaults to the --before tag with its version and its android suffix removed, and
# what it derived is printed, because a prefix nobody can see is a filter nobody can question.
if [ -z "$FAMILY" ] && [ -n "$BEFORE" ]; then
  FAMILY="${BEFORE%%-v*}"
  FAMILY_DERIVED=1
  case "$FAMILY" in
    *-android-store) FAMILY="${FAMILY%-android-store}" ;;
    *-android)       FAMILY="${FAMILY%-android}" ;;
  esac
  if [ "$FAMILY" = "$BEFORE" ]; then
    echo "family: '${FAMILY}', derived from --before ${BEFORE} which carries no -v<version>, so the prefix is the whole tag - every candidate will be filtered out unless one is named exactly that" >&2
  else
    echo "family: '${FAMILY}', derived from --before ${BEFORE}" >&2
  fi
elif [ -n "$FAMILY" ]; then
  echo "family: '${FAMILY}', given on the command line" >&2
fi

# NEWEST FIRST, PUBLISHED ONLY. A draft is not what a person has on their phone.
LIST=$(gh api "repos/$REPO/releases?per_page=100" --paginate \
  --jq '.[] | select(.draft==false) | .tag_name' 2>"$ERRLOG") || {
  echo "COULD-NOT-RUN: the release list of $REPO could not be read, so there is no previous build to install: $(head -1 "$ERRLOG")"; exit 3; }

total=0
while IFS= read -r t; do [ -n "$t" ] && total=$((total+1)); done <<< "$LIST"

n=0; candidates=0; stopped_at_limit=0
while IFS= read -r t; do
  [ -n "$t" ] || continue
  [ "$t" = "$BEFORE" ] && continue
  if [ -n "$FAMILY" ]; then
    case "$t" in "$FAMILY"-*) : ;; *) continue ;; esac
  fi
  candidates=$((candidates+1))
  n=$((n+1)); [ "$n" -gt "$LIMIT" ] && { stopped_at_limit=1; break; }
  asset=$(gh api "repos/$REPO/releases/tags/$t" --jq '[.assets[] | select(.name | endswith(".apk"))][0].name' 2>/dev/null || true)
  case "$asset" in ""|null) echo "skipped $t: it carries no .apk asset" >&2; continue ;; esac
  d="$OUT/$t"; mkdir -p "$d"
  gh release download "$t" --repo "$REPO" --pattern "$asset" --dir "$d" >/dev/null 2>&1 || { echo "skipped $t: its $asset could not be downloaded" >&2; continue; }
  got=$(read_pkg "$d/$asset") || got=""
  if [ -z "$got" ]; then echo "skipped $t: its $asset could not be read as an apk, so its package was not measured" >&2; continue; fi
  if [ "$got" = "$PKG" ]; then
    echo "previous build: $t carries $asset, which installs as $PKG" >&2
    echo "$d/$asset"; exit 0
  fi
  echo "skipped $t: its apk installs as $got, not $PKG" >&2
done <<< "$LIST"

if [ "$candidates" -eq 0 ]; then
  echo "COULD-NOT-RUN: the family prefix '${FAMILY}' matched none of the ${total} published release tag(s) in $REPO, so no release was looked at. This is not a statement that no release carries an apk that installs as $PKG - nothing was read." >&2
  exit 3
fi
if [ "$stopped_at_limit" = "1" ]; then
  echo "COULD-NOT-RUN: stopped at $LIMIT candidate(s) without a match for $PKG (--limit $LIMIT; ${candidates} candidate(s) matched the prefix). A longer walk may find one - this is not a statement that there is none." >&2
  exit 3
fi
echo "looked and found nothing: every one of the ${candidates} candidate(s) under '${FAMILY}' was read, and none installs as $PKG" >&2
exit 4
