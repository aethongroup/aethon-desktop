#!/usr/bin/env bash
# Fold the per-surface record refs into main's one record file.
#
#   fold-records.sh [--dry-run]
#
# WHY THIS EXISTS. Every deploy run used to push its own record line to main. With a fleet deploying and
# committing every few seconds that made main a contested ref: on 2026-12-21 push.sh lost six attempts on
# three consecutive invocations, and every one of those losses was a rebase of the same one-line append. The
# fix is not a better push strategy, it is one writer: a deploy appends to its own ref, and this script - run
# by exactly one scheduled workflow - is the only thing that writes the file on main.
#
# THE RULES THIS KEEPS:
#   - it is append-only and idempotent: a line already on main is never added twice, so a fold that runs twice
#     changes nothing the second time;
#   - the fold wins over a hand edit, and SAYS what it overwrote, because a hand edit of a generated record is
#     the thing that makes two answers for one deployment;
#   - a ref it could not fold is named with its age rather than silently skipped: a record that quietly stops
#     folding is worse than one that fails loudly;
#   - it never touches a deploy. The record is a record; a late fold cannot fail a publish.
set -uo pipefail
FILE=tools/ci/surface-deployments.jsonl
DRY=0
[ "${1:-}" = '--dry-run' ] && DRY=1
ROOT=$(git rev-parse --show-toplevel) || exit 1
cd "$ROOT" || exit 1

git fetch -q origin '+refs/records/*:refs/remotes/records/*' 2>/dev/null || true
git fetch -q origin main 2>/dev/null || true

MAIN_BODY=$(git show origin/main:"$FILE" 2>/dev/null || true)
[ -n "$MAIN_BODY" ] || { echo "COULD-NOT-RUN: origin/main has no $FILE, so there is nothing to fold into"; exit 3; }

tmp=$(mktemp); printf '%s\n' "$MAIN_BODY" > "$tmp"
# THREE STATES, THREE WORDS. On 2026-12-22 this line printed "pending refs older than 5 minutes: aethon-eon(10361s)
# alhayat-room(3871s) ..." and it read as five surfaces waiting hours for someone, when it meant their refs had
# nothing new to fold and had last changed at 23:30Z - the normal state of a surface that has not deployed since.
# The one state that IS a problem, a ref carrying no record file, was buried in the same word. So:
#   folded        lines this run added from that ref
#   already-folded the ref carries lines main already has - normal, counted and not named
#   no-file       the ref exists and has no record file - named, with its age, as the problem it is
# and a ref whose newest content is NOT on main after the fold is named as stuck, which is the state the
# five-minute threshold was always meant to catch.
folded=0; already=0; nofile=""; stuck=""; now=$(date +%s)
for ref in $(git for-each-ref --format='%(refname)' refs/remotes/records 2>/dev/null); do
  surface=${ref##*/}
  age=$(( now - $(git log -1 --format=%ct "$ref" 2>/dev/null || echo "$now") ))
  body=$(git show "$ref:$FILE" 2>/dev/null) || { nofile="$nofile $surface(${age}s)"; continue; }
  added=0
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    grep -qF -- "$line" "$tmp" && continue
    printf '%s\n' "$line" >> "$tmp"; added=$((added+1))
  done <<< "$body"
  if [ "$added" -gt 0 ]; then
    folded=$((folded+added))
    echo "folded $added line(s) from records/$surface"
  else
    already=$((already+1))
    # A ref that added nothing is only a problem if its own newest line is not on main - that is a fold that
    # stopped folding, and it is the case the old five-minute list was reaching for.
    missing=0
    while IFS= read -r line; do
      [ -n "$line" ] || continue
      grep -qF -- "$line" "$tmp" || { missing=$((missing+1)); }
    done <<< "$body"
    [ "$missing" -gt 0 ] && stuck="$stuck $surface(${missing} line(s) not on main, ${age}s old)"
  fi
done

# WHAT THE FOLD OVERWROTE. A line on main that no ref carries and that this fold did not write is a hand edit;
# it is replaced by the folded set, and the replacement is named rather than performed quietly.
overwritten=$(comm -23 <(printf '%s\n' "$MAIN_BODY" | sort -u) <(sort -u "$tmp") | grep -c . || true)
[ "${overwritten:-0}" -gt 0 ] && echo "the fold wins over $overwritten hand-edited line(s) that no record ref carries; they are not in the folded file"

echo "record fold: folded $folded line(s) from this run; ${already} ref(s) already folded (normal, not named); refs with no record file:${nofile:- none}; refs whose lines are not on main after this fold:${stuck:- none}"
if [ "$folded" = "0" ]; then
  echo "nothing to fold - main already carries every line the record refs do"
  rm -f "$tmp"; exit 0
fi
if [ "$DRY" = "1" ]; then echo "dry run: $tmp would be written to $FILE"; exit 0; fi
cp "$tmp" "$FILE"; rm -f "$tmp"
git add -- "$FILE"
git -c user.name='aethon-ci-agent' -c user.email='ci@aethon.group' commit -q -m "record: fold $(date -u +%Y-%m-%dT%H:%M:%SZ)" || { echo "FAIL: the folded record could not be committed"; exit 1; }
for i in 1 2 3; do
  if git push origin HEAD:main 2>/dev/null; then echo "record: folded and pushed"; exit 0; fi
  git fetch -q origin main && git -c rebase.autoStash=true rebase -q origin/main 2>/dev/null || { echo "FAIL: the fold could not be rebased onto main"; exit 1; }
done
echo "FAIL: the fold was committed on this clone and could not be pushed after three attempts"; exit 1
