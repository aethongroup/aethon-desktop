#!/usr/bin/env bash
# did-it-land.sh - one command that answers "did everything I sent land", for the day a push route changes hands.
#
# WHY THIS EXISTS. On 2026-12-30 the agent lane's sandbox was rebuilt mid-night and took its push credential with
# it. A lane handed it a patch at 06:36 that never arrived, and nobody could say so until someone read the whole
# transcript by hand and tested every commit against main - the check that should have answered it in one command.
# A route that changes hands is exactly when patches go missing, and a transcript is not evidence: the tree is.
#
# THREE QUESTIONS, THREE MODES. Each prints one line per subject and exits 1 if anything did not land:
#
#   --commits FILE   a file of commit shas, one per line. For each: LANDED when it is an ancestor of the branch,
#                    NOT-LANDED when it is not, UNKNOWN when the object is not in this clone at all (a sha that was
#                    never pushed and never fetched - which is itself the answer when the sender still holds it).
#   --patch FILE     the patch's sha256 and whether it applies clean to the branch tip. A patch is not a commit:
#                    the ancestry test cannot answer for bytes nobody applied, so this answers the only question
#                    that can be answered - do these bytes still fit this tree.
#   --stamp URL      the live build stamp, for a repository this machine cannot read. It corroborates a publish
#                    and never proves a commit: a private repo turns the presence check into an inference, and
#                    this mode says so in its own line rather than letting the stamp stand in for a tree.
#
# usage: tools/ci/did-it-land.sh --repo DIR [--branch main] (--commits FILE | --patch FILE | --stamp URL)
#        tools/ci/did-it-land.sh --self-test
# exit: 0 everything landed, 1 something did not, 3 could not measure
set -uo pipefail
REPO=''; BRANCH=main; COMMITS=''; PATCH=''; STAMP=''; SELF=0
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO=${2:-}; shift 2 ;;
    --branch) BRANCH=${2:-}; shift 2 ;;
    --commits) COMMITS=${2:-}; shift 2 ;;
    --patch) PATCH=${2:-}; shift 2 ;;
    --stamp) STAMP=${2:-}; shift 2 ;;
    --self-test) SELF=1; shift ;;
    -h|--help) sed -n '2,26p' "$0"; exit 0 ;;
    *) echo "COULD-NOT-RUN: $1 is not an argument this reads" >&2; exit 3 ;;
  esac
done

landed() { # landed <repo> <branch> <sha> -> LANDED|NOT-LANDED|UNKNOWN
  local repo=$1 branch=$2 sha=$3
  git -C "$repo" cat-file -e "${sha}^{commit}" 2>/dev/null || { echo UNKNOWN; return; }
  if git -C "$repo" merge-base --is-ancestor "$sha" "$branch" 2>/dev/null; then echo LANDED; else echo NOT-LANDED; fi
}

mode_commits() {
  local bad=0 line verdict
  while IFS= read -r line; do
    line=$(printf '%s' "$line" | tr -d '[:space:]')
    [ -n "$line" ] || continue
    case "$line" in \#*) continue ;; esac
    verdict=$(landed "$REPO" "$BRANCH" "$line")
    printf '%-14s %s\n' "$verdict" "$line"
    [ "$verdict" = LANDED ] || bad=$((bad + 1))
  done < "$COMMITS"
  return $([ "$bad" -eq 0 ] && echo 0 || echo 1)
}

mode_patch() {
  [ -f "$PATCH" ] || { echo "COULD-NOT-RUN: no patch at $PATCH" >&2; return 3; }
  local sha256 tip
  sha256=$(sha256sum "$PATCH" | cut -d' ' -f1)
  tip=$(git -C "$REPO" rev-parse --short "$BRANCH" 2>/dev/null) || { echo "COULD-NOT-RUN: $BRANCH does not resolve in $REPO" >&2; return 3; }
  echo "patch  sha256 $sha256"
  echo "base   $BRANCH at $tip"
  if git -C "$REPO" apply --check "$PATCH" 2>/tmp/did-it-land.err; then
    echo "APPLIES-CLEAN $PATCH"
    return 0
  fi
  echo "DOES-NOT-APPLY $PATCH"
  sed 's/^/  /' /tmp/did-it-land.err | head -10
  return 1
}

mode_stamp() {
  local doc got
  doc=$(curl -fsSL -m 20 "$STAMP" 2>/dev/null) || { echo "COULD-NOT-RUN: $STAMP answered nothing" >&2; return 3; }
  got=$(printf '%s' "$doc" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("stamp") or d.get("build") or "")' 2>/dev/null || true)
  [ -n "$got" ] || { echo "COULD-NOT-RUN: $STAMP answered no stamp" >&2; return 3; }
  echo "STAMP          $got"
  echo "CORROBORATES   a publish happened; this is not a tree check, and a commit in a repository this machine cannot read stays unproved"
  return 0
}

self_test() {
  local d bad=0
  d=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
  trap 'rm -rf "$d"' RETURN
  git init -q -b main "$d/r" || { echo "COULD-NOT-RUN: no git here"; exit 3; }
  git -C "$d/r" config user.email t@t; git -C "$d/r" config user.name t
  echo one > "$d/r/a.txt"; git -C "$d/r" add a.txt; git -C "$d/r" commit -qm first
  git -C "$d/r" checkout -q -b side
  echo two > "$d/r/b.txt"; git -C "$d/r" add b.txt; git -C "$d/r" commit -qm "a commit that never landed"
  local on_side; on_side=$(git -C "$d/r" rev-parse HEAD)
  git -C "$d/r" checkout -q main
  echo three > "$d/r/c.txt"; git -C "$d/r" add c.txt; git -C "$d/r" commit -qm "a commit that landed"
  local on_main; on_main=$(git -C "$d/r" rev-parse HEAD)
  printf '%s\n%s\n' "$on_main" "$on_side" > "$d/commits.txt"
  printf '%s\n' "$on_main" > "$d/good.txt"

  local out rc
  out=$("$0" --repo "$d/r" --commits "$d/good.txt"); rc=$?
  [ "$rc" -eq 0 ] && grep -q '^LANDED' <<<"$out" || { echo "FAIL: a commit on main was not reported LANDED ($rc)"; bad=$((bad+1)); }
  out=$("$0" --repo "$d/r" --commits "$d/commits.txt"); rc=$?
  [ "$rc" -eq 1 ] && grep -q '^NOT-LANDED' <<<"$out" || { echo "FAIL: a commit on a side branch was not reported NOT-LANDED ($rc)"; bad=$((bad+1)); }
  out=$("$0" --repo "$d/r" --commits <(printf 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef\n')); rc=$?
  [ "$rc" -eq 1 ] && grep -q '^UNKNOWN' <<<"$out" || { echo "FAIL: a sha this clone does not hold was not reported UNKNOWN ($rc)"; bad=$((bad+1)); }

  # A patch that fits this tree, and one that does not: the two directions a patch check has to get right.
  # a patch that changes a.txt from "one" to "four", cut against this tree and then undone
  ( cd "$d/r" && echo four > a.txt && git add a.txt && git diff --cached > "$d/fits.patch" && git reset -q && git checkout -q -- a.txt )
  out=$("$0" --repo "$d/r" --patch "$d/fits.patch"); rc=$?
  [ "$rc" -eq 0 ] && grep -q 'APPLIES-CLEAN' <<<"$out" && grep -qE 'sha256 [0-9a-f]{64}' <<<"$out" \
    || { echo "FAIL: a patch that fits was not reported clean with its sha256 ($rc)"; bad=$((bad+1)); }
  # the same patch against a tree whose a.txt no longer reads "one": the context does not match, so it is refused
  echo "something else entirely" > "$d/r/a.txt"
  out=$("$0" --repo "$d/r" --patch "$d/fits.patch"); rc=$?
  [ "$rc" -eq 1 ] && grep -q 'DOES-NOT-APPLY' <<<"$out" || { echo "FAIL: a patch against another tree was not refused ($rc)"; bad=$((bad+1)); }
  git -C "$d/r" checkout -q -- a.txt

  if [ "$bad" -eq 0 ]; then
    echo "self-test: a commit on main lands, a commit on a side branch does not, a sha this clone never saw is unknown, a patch that fits is clean with its sha256, and a patch against another tree is refused"
    return 0
  fi
  echo "self-test: $bad case(s) did not behave"
  return 1
}

[ "$SELF" = 1 ] && { self_test; exit $?; }
[ -n "$REPO" ] || { echo "COULD-NOT-RUN: no --repo, so there is no tree to test against" >&2; exit 3; }
git -C "$REPO" rev-parse --git-dir >/dev/null 2>&1 || { echo "COULD-NOT-RUN: $REPO is not a git repository" >&2; exit 3; }
case "$COMMITS$PATCH$STAMP" in
  '') echo "COULD-NOT-RUN: nothing to check - pass --commits, --patch or --stamp" >&2; exit 3 ;;
esac
rc=0
[ -n "$COMMITS" ] && { mode_commits || rc=1; }
[ -n "$PATCH" ] && { mode_patch || rc=$?; }
[ -n "$STAMP" ] && { mode_stamp || rc=3; }
exit "$rc"
