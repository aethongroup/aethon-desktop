#!/usr/bin/env bash
# amend-release-body.sh - correct ONE sentence in a published release body, and record the correction in the body.
#
# WHY A SCRIPT AND NOT A HAND EDIT. A release body is evidence: its provenance is what a person reads before they
# trust the bytes. Two bodies measured on 2026-12-28 contradict a fact their own release carries - lucid-desktop-
# v1.10.161 says "built at commit dcfcaf2d" while its build-identity documents say source_commit b1397ef8, and
# eon-web-v1.12.37 names a commit without naming the repository that owns it while its sibling writes the same
# sentence with "in aethongroup/eon". A hand edit is an edit nobody can review and nothing can check, so this
# replaces an exact string that must appear exactly once, appends a line saying what changed and why, and then reads
# the release back and refuses to report success unless the API returned the body it wrote.
#
# NOT A REPAIR TOOL. It cannot add a commit to a body that names none, and it will not touch a sentence it was not
# given. A release with no single true commit - two legs cut from two different commits under one tag - is not
# correctable this way and must be recorded as an exception instead.
#
# usage: amend-release-body.sh --tag <tag> --was '<exact text>' --now '<exact text>' --why '<one sentence>'
#                               [--repo owner/name] [--dry-run]
# env:   GH_TOKEN (required to write; a dry run needs none), GITHUB_REPOSITORY
# exit:  0 amended and read back (or already amended), 2 usage, 3 could-not-run, 4 the sentence is not there once
set -uo pipefail
API=${GITHUB_API_URL:-https://api.github.com}
TAG=''; WAS=''; NOW=''; WHY=''; REPO=${GITHUB_REPOSITORY:-}; DRY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG=${2:-}; shift 2 ;;
    --was) WAS=${2:-}; shift 2 ;;
    --now) NOW=${2:-}; shift 2 ;;
    --why) WHY=${2:-}; shift 2 ;;
    --repo) REPO=${2:-}; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    -h|--help) sed -n '2,22p' "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
if [ -z "$TAG" ] || [ -z "$WAS" ] || [ -z "$NOW" ] || [ -z "$WHY" ]; then
  echo "usage: amend-release-body.sh --tag <tag> --was '<exact text>' --now '<exact text>' --why '<one sentence>'" >&2; exit 2
fi
[ -n "$REPO" ] || { echo "COULD-NOT-RUN: no repository - set GITHUB_REPOSITORY or pass --repo owner/name" >&2; exit 3; }
[ "$WAS" = "$NOW" ] && { echo "refused: --was and --now are the same text, so this would edit nothing" >&2; exit 4; }
case "$WAS$NOW$WHY" in
  *$'\n'*) echo "refused: a sentence that spans lines is not a sentence this tool can place exactly once" >&2; exit 4 ;;
esac
AUTH=()
[ -n "${GH_TOKEN:-}" ] && AUTH=(-H "Authorization: Bearer $GH_TOKEN")
api() { # api <method> <path> [payload-file]
  local m=$1 p=$2 pl=${3:-}
  if [ -n "$pl" ]; then
    curl -sS "${AUTH[@]+"${AUTH[@]}"}" -X "$m" -H 'Accept: application/vnd.github+json' \
      -H 'X-GitHub-Api-Version: 2022-11-28' --data-binary @"$pl" "$API/$p"
  else
    curl -sS "${AUTH[@]+"${AUTH[@]}"}" -X "$m" -H 'Accept: application/vnd.github+json' \
      -H 'X-GitHub-Api-Version: 2022-11-28' "$API/$p"
  fi
}
tmp=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir" >&2; exit 3; }
trap 'rm -rf "$tmp"' EXIT
rel=$(api GET "repos/$REPO/releases/tags/$TAG")
id=$(printf '%s' "$rel" | jq -r '.id // empty' 2>/dev/null)
[ -n "$id" ] || { echo "COULD-NOT-RUN: no release answered for $TAG ($(printf '%s' "$rel" | jq -r '.message // "no message"' 2>/dev/null || echo 'unreadable answer'))" >&2; exit 3; }
printf '%s' "$rel" | jq -r '.body // ""' > "$tmp/body.txt"
body=$(cat "$tmp/body.txt")
n=$(printf '%s' "$body" | grep -oF -- "$WAS" | wc -l | tr -d ' ')
if [ "$n" = "0" ]; then
  m=$(printf '%s' "$body" | grep -oF -- "$NOW" | wc -l | tr -d ' ')
  if [ "$m" -ge 1 ]; then echo "already amended: $TAG already reads the corrected sentence, so nothing was written"; exit 0; fi
  echo "refused: the text --was names does not appear in $TAG's body, so the sentence to correct is not the one given. Read the body first and give this tool the text that is there." >&2
  exit 4
fi
[ "$n" = "1" ] || { echo "refused: the text --was names appears $n times in $TAG's body, so replacing it would edit more than one sentence" >&2; exit 4; }
WAS="$WAS" NOW="$NOW" awk '{
  out=""; rest=$0
  while ((i = index(rest, ENVIRON["WAS"])) > 0) { out = out substr(rest, 1, i - 1) ENVIRON["NOW"]; rest = substr(rest, i + length(ENVIRON["WAS"])) }
  print out rest
}' "$tmp/body.txt" > "$tmp/new.txt"
iso=$(date -u +%Y-%m-%dT%H:%M:%SZ)
printf '\n\nEdited %s: %s\n' "$iso" "$WHY" >> "$tmp/new.txt"
if [ "$DRY" = "1" ]; then
  echo "DRY RUN: $TAG (release $id) - one sentence would change, and this line would be added:"
  echo "  was: $WAS"
  echo "  now: $NOW"
  echo "  added: Edited $iso: $WHY"
  echo "  the corrected sentence as it would read:"
  grep -F -- "$NOW" "$tmp/new.txt" | sed 's/^/    /'
  exit 0
fi
[ -n "${GH_TOKEN:-}" ] || { echo "COULD-NOT-RUN: no GH_TOKEN, so the read above happened and the edit cannot be written" >&2; exit 3; }
jq -n --rawfile b "$tmp/new.txt" '{body: $b}' > "$tmp/payload.json"
resp=$(api PATCH "repos/$REPO/releases/$id" "$tmp/payload.json")
printf '%s' "$resp" | jq -e '.id' >/dev/null 2>&1 || { echo "COULD-NOT-RUN: the edit was refused by the API: $(printf '%s' "$resp" | jq -r '.message // "no message"' 2>/dev/null)" >&2; exit 3; }
after=$(api GET "repos/$REPO/releases/$id")
printf '%s' "$after" | jq -r '.body // ""' > "$tmp/after.txt"
want=$(cat "$tmp/new.txt"); got=$(cat "$tmp/after.txt")
if [ "$want" != "$got" ]; then
  echo "FAIL: the API returned a body that is not the one written, so this edit is NOT confirmed. Nothing here says the correction landed as intended."
  diff <(printf '%s\n' "$want") <(printf '%s\n' "$got") | head -20
  exit 1
fi
printf '%s' "$got" | grep -oF -- "$WAS" | grep -q . && { echo "FAIL: the old sentence is still in the body after the write" >&2; exit 1; }
[ "$(printf '%s' "$got" | grep -oF -- "$NOW" | wc -l | tr -d ' ')" = "1" ] || { echo "FAIL: the corrected sentence does not appear exactly once in the body after the write" >&2; exit 1; }
echo "amended and read back: $TAG (release $id), $(printf '%s' "$got" | wc -c | tr -d ' ') bytes"
echo "  was: $WAS"
echo "  now: $NOW"
echo "  recorded in the body: Edited $iso: $WHY"
exit 0
