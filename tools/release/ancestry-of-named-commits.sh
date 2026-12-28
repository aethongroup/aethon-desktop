#!/usr/bin/env bash
# ancestry-of-named-commits.sh - is the commit a release body names inside the history of the commit its tag points at?
#
# WHY THIS IS A SEPARATE SCRIPT AND A SEPARATE FACT. A release body names the commit it was built from; a tag names
# the commit a release object was created at. The two legitimately differ - this fleet tags at push time, so the tag
# usually sits on a LATER commit than the build - and until 2026-12-28 the reader called every such body "named
# another commit, legitimate only if it is the build commit" and passed it either way. Measured that day on
# maktab-android-v1.0.1: the body named 10209ed74699 and the tag landed on b4bdd1d45bb3, a commit main gained eleven
# minutes after the build started, and nothing anywhere compared the two. The comparison needs the commit graph,
# which neither the release list nor `git ls-remote --tags` carries, so it is made here and handed to the reader.
#
# usage: ancestry-of-named-commits.sh [--repo DIR] < queries.txt > ancestry.txt
#   queries.txt  one line per release: "<tag>\t<named commit>\t<tag commit>\t<repository the body names, or empty>"
#   ancestry.txt the same line with the verdict appended:
#     YES            the named commit is in the tag commit's history - the body names an earlier build commit
#     NO             this repository has the named commit and the tag cannot reach it - the release points at other code
#     ABSENT         this repository does not have the named commit at all: rewritten away, or never a commit
#     OTHER_PRESENT  the body names another repository, and that repository has the commit
#     OTHER_ABSENT   the body names another repository, and that repository does not have the commit
#     UNKNOWN        a repository was asked and did not answer, so nothing about that commit was measured
#   A body that names a commit in another repository must name that repository; the question is asked of the
#   repository that owns the commit, because asking this one can only ever answer ABSENT about a commit that
#   lives elsewhere.
# Exit: 0 every query was answered; 3 the graph could not answer (a shallow clone, no git, no repo) - never a pass,
#       because "I could not look" and "I looked and it is fine" must not print the same thing.
set -uo pipefail

self_test() {
  local d fails=0 out rc
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  git -C "$d" init -q . || { echo "self-test: no git"; return 3; }
  git -C "$d" config user.email t@t; git -C "$d" config user.name t
  echo a > "$d/f"; git -C "$d" add f; git -C "$d" commit -qm one
  local A; A=$(git -C "$d" rev-parse HEAD)
  echo b > "$d/f"; git -C "$d" commit -qam two
  local B; B=$(git -C "$d" rev-parse HEAD)
  git -C "$d" checkout -q -b side "$A"; echo c > "$d/g"; git -C "$d" add g; git -C "$d" commit -qm side
  local C; C=$(git -C "$d" rev-parse HEAD)
  git -C "$d" checkout -q master 2>/dev/null || git -C "$d" checkout -q main

  out=$(printf 'tag-earlier\t%s\t%s\n' "$A" "$B" | "$0" --repo "$d" 2>/dev/null)
  printf '%s' "$out" | grep -q 'YES$' || { echo "self-test FAILED: an earlier commit in the tag's history did not read YES (got: $out)"; fails=$((fails+1)); }
  out=$(printf 'tag-side\t%s\t%s\n' "$C" "$B" | "$0" --repo "$d" 2>/dev/null)
  printf '%s' "$out" | grep -q 'NO$' || { echo "self-test FAILED: a commit the tag cannot reach did not read NO (got: $out)"; fails=$((fails+1)); }
  out=$(printf 'tag-absent\t%s\t%s\n' "0123456789012345678901234567890123456789" "$B" | "$0" --repo "$d" 2>/dev/null)
  printf '%s' "$out" | grep -q 'ABSENT$' || { echo "self-test FAILED: a commit the repository does not have did not read ABSENT (got: $out)"; fails=$((fails+1)); }
  out=$(printf '# a comment\n\ntag-earlier\t%s\t%s\n' "$A" "$B" | "$0" --repo "$d" 2>/dev/null)
  [ "$(printf '%s\n' "$out" | grep -c .)" = "1" ] || { echo "self-test FAILED: a comment or a blank line became an answer (got: $out)"; fails=$((fails+1)); }

  # A SHALLOW CLONE CANNOT ANSWER, AND MUST SAY SO RATHER THAN CALL EVERY COMMIT ABSENT. This is the shape that
  # would otherwise read as "nine bodies name commits the repository does not have" on a checkout that never
  # fetched the history - a red with no defect behind it.
  local s; s=$(mktemp -d)
  git clone -q --depth 1 "file://$d" "$s" 2>/dev/null || echo "self-test: could not make a shallow clone"
  out=$(printf 'tag-earlier\t%s\t%s\n' "$A" "$B" | "$0" --repo "$s" 2>&1); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: a shallow clone answered (rc=$rc) instead of refusing"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'COULD-NOT-RUN' || { echo "self-test FAILED: the refusal does not say COULD-NOT-RUN"; fails=$((fails+1)); }
  # A COMMIT IN ANOTHER REPOSITORY IS ASKED OF THAT REPOSITORY. The base is overridable so the test needs no
  # network: the same question, answered by a second local repository.
  local pdir f; pdir=$(mktemp -d); f="$pdir/foreign/one"; mkdir -p "$f"
  git -C "$f" init -q .; git -C "$f" config user.email t@t; git -C "$f" config user.name t
  echo x > "$f/f"; git -C "$f" add f; git -C "$f" commit -qm foreign
  local F; F=$(git -C "$f" rev-parse HEAD)
  out=$(printf 'tag-foreign\t%s\t%s\tforeign/one\n' "$F" "$B" | GIT_ANCESTRY_BASE="file://$pdir" "$0" --repo "$d" 2>/dev/null)
  printf '%s' "$out" | grep -q 'OTHER_PRESENT' || { echo "self-test FAILED: a commit in the repository the body names did not read OTHER_PRESENT (got: $out)"; fails=$((fails+1)); }
  out=$(printf 'tag-foreign-missing\t%s\t%s\tforeign/one\n' "0123456789012345678901234567890123456789" "$B" | GIT_ANCESTRY_BASE="file://$pdir" "$0" --repo "$d" 2>/dev/null)
  printf '%s' "$out" | grep -q 'OTHER_ABSENT' || { echo "self-test FAILED: a commit the named repository does not have did not read OTHER_ABSENT (got: $out)"; fails=$((fails+1)); }
  out=$(printf 'tag-foreign-gone\t%s\t%s\tnowhere/at-all\n' "0123456789012345678901234567890123456789" "$B" | GIT_ANCESTRY_BASE="file://$pdir" "$0" --repo "$d" 2>/dev/null)
  printf '%s' "$out" | grep -q 'UNKNOWN' || { echo "self-test FAILED: a repository that could not be read did not read UNKNOWN (got: $out)"; fails=$((fails+1)); }
  # A BODY THAT NAMES THIS REPOSITORY IS ASKED HERE, NOT ABROAD. Without this, "from <owner>/<repo> at <sha>" naming
  # this repository reads as foreign, and a commit this repository HAS answers OTHER_PRESENT - a report, not a red.
  local self; self="github.com/$(basename "$d")"
  out=$(printf 'tag-this-repo-unreachable\t%s\t%s\t%s\n' "$C" "$B" "$self" | "$0" --repo "$d" 2>/dev/null)
  printf '%s' "$out" | grep -q 'NO$' || { echo "self-test FAILED: a body naming THIS repository, naming a commit the tag cannot reach, did not read NO (got: $out)"; fails=$((fails+1)); }
  out=$(printf 'tag-this-repo-reachable\t%s\t%s\t%s\n' "$A" "$B" "$self" | "$0" --repo "$d" 2>/dev/null)
  printf '%s' "$out" | grep -q 'YES$' || { echo "self-test FAILED: a body naming THIS repository, naming an earlier commit, did not read YES (got: $out)"; fails=$((fails+1)); }
  rm -rf "$d" "$s" "$pdir"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: an earlier commit in the history is YES, a commit the tag cannot reach is NO, a commit the repository does not have is ABSENT, a commit in the repository the body names is asked of that repository (OTHER_PRESENT, OTHER_ABSENT, and UNKNOWN when it cannot answer), comments and blank lines are not answers, a body naming this repository is answered from its own graph rather than asked abroad, and a shallow clone refuses instead of guessing"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }

REPO=${GITHUB_WORKSPACE:-.}
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO=${2:-}; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
cd "$REPO" 2>/dev/null || { echo "COULD-NOT-RUN: $REPO is not a directory, so no commit's ancestry can be read" >&2; exit 3; }
git rev-parse --git-dir >/dev/null 2>&1 || { echo "COULD-NOT-RUN: $REPO is not a git repository, so no commit's ancestry can be read" >&2; exit 3; }
if [ "$(git rev-parse --is-shallow-repository 2>/dev/null || echo false)" = "true" ]; then
  echo "COULD-NOT-RUN: this is a shallow clone, so no commit's ancestry can be read - a shallow clone would call every earlier commit ABSENT, which is the opposite of what it is. Fetch the history (git fetch --unshallow --filter=tree:0) and run this again" >&2
  exit 3
fi

BASE=${GIT_ANCESTRY_BASE:-https://github.com}
# THE REPOSITORY THIS SCRIPT IS STANDING IN, as <owner>/<name>. A body that names THIS repository is not asking a
# foreign question - it names the repository whose commit graph is right here, so the answer is the ancestry of the
# named commit, not its presence somewhere else. Measured 2026-12-28: ferry-android-v0.1.22 says "built from
# aethongroup/aethon-desktop at d6347824", that commit is in this repository, and the tag dd3c9df6 cannot reach it.
# Asked as a foreign repository, the presence question answers OTHER_PRESENT and the release stops being red for
# exactly the wrong reason. An owner/name that cannot be derived leaves THIS_REPO empty and every named repository
# is then asked abroad, which is the behaviour before this block: an underivable name can only be as strict as it
# already was, never greener.
this_repo() {
  local url top owner name
  url=$(git config --get remote.origin.url 2>/dev/null) || url=''
  name=''
  case "$url" in
    *github.com[:/]*) name=${url##*github.com}; name=${name#[:/]}; name=${name%.git} ;;
  esac
  if [ -z "$name" ]; then
    top=$(git rev-parse --show-toplevel 2>/dev/null) || top=''
    [ -n "$top" ] || return 0
    owner=${BASE##*/}
    name="$owner/$(basename "$top")"
  fi
  printf '%s\n' "$name"
}
THIS_REPO=$(this_repo)
answered=0
while IFS=$'\t' read -r tag named tagcommit repo; do
  [ -n "${tag:-}" ] || continue
  case "$tag" in \#*) continue ;; esac
  if [ -z "${named:-}" ] || [ -z "${tagcommit:-}" ]; then
    echo "COULD-NOT-RUN: the query for '$tag' is missing a commit, so it was not answered" >&2; exit 3
  fi
  # THE REPOSITORY THE BODY NAMES OWNS THE COMMIT. Asking this one about a commit that lives elsewhere can only
  # ever answer ABSENT, which would be a fact about the wrong repository. The fetch goes into its own repository,
  # because a foreign commit left in this graph would make the next row's "this repository does not have it" false:
  # measured 2026-12-28, fetching eon's commit made a commit that only eon has look like one this repository has.
  if [ -n "${repo:-}" ] && [ "${repo}" != "${THIS_REPO:-}" ]; then
    [ -n "${FOREIGN:-}" ] || { FOREIGN=$(mktemp -d); git -C "$FOREIGN" init -q .; }
    if git -C "$FOREIGN" rev-parse --verify -q "${named}^{commit}" >/dev/null 2>&1; then
      v=OTHER_PRESENT
    else
      err=$(git -C "$FOREIGN" fetch -q --filter=tree:0 --no-tags "$BASE/$repo" "$named" 2>&1); frc=$?
      # ONLY "THE REPOSITORY IS THERE AND DOES NOT HAVE THIS COMMIT" IS EVIDENCE. A repository that is missing, a
      # network that refused and a token that was not allowed are all the same answer here: nothing was measured.
      case "$err" in
        *"not our ref"*|*"couldn't find remote ref"*) v=OTHER_ABSENT ;;
        *) [ "$frc" = 0 ] && v=OTHER_PRESENT || v=UNKNOWN ;;
      esac
    fi
    printf '%s\t%s\t%s\t%s\t%s\n' "$tag" "$named" "$tagcommit" "$v" "$repo"; answered=$((answered+1)); continue
  fi
  if ! git rev-parse --verify -q "${named}^{commit}" >/dev/null 2>&1; then
    printf '%s\t%s\t%s\tABSENT\n' "$tag" "$named" "$tagcommit"; answered=$((answered+1)); continue
  fi
  if git merge-base --is-ancestor "$named" "$tagcommit" 2>/dev/null; then v=YES; else v=NO; fi
  printf '%s\t%s\t%s\t%s\n' "$tag" "$named" "$tagcommit" "$v"; answered=$((answered+1))
done
[ -n "${FOREIGN:-}" ] && rm -rf "$FOREIGN"
echo "ancestry: $answered quer$( [ "$answered" = 1 ] && echo y || echo ies ) answered" >&2
exit 0
