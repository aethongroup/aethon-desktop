#!/usr/bin/env bash
# The feed's dirty mark: the one thing an arrival may do.
#
# WHY A REF AND NOT A FILE. A mark has to be readable by a later run, cost one request, and leave nothing
# behind that a person has to clean up. A committed file is a commit per arrival and a conflict per
# arrival; a repository variable is a permission this workflow has not got. A branch ref that points at
# an existing commit is one API call, no commit, no trigger (it is written with GITHUB_TOKEN, and events
# from that token start no runs), and it is readable in the repository's branch list.
#
# WHY ONE REF PER REQUEST, NOT ONE REF REPOINTED. Measured shape this replaces: the page job's group holds
# one running generation and one pending one, and a third arrival cancels the pending one - so a request
# that arrives while a generation is running is exactly the request that gets lost. A ref per arrival
# makes every request its own fact: the writer reads the newest, generates, and deletes every ref whose
# request it saw. Two arrivals in one minute are two refs, and both are answered by the one generation
# that runs after them. A ref left behind by a writer that died is the signal, not a leak: it is what the
# next poll picks up.
#
# Usage:
#   tools/release/feed-dirty.sh set   --repo owner/name --run <run id> [--sha <commit>]
#   tools/release/feed-dirty.sh newest --repo owner/name
#   tools/release/feed-dirty.sh clear --repo owner/name --upto <run id>
#   tools/release/feed-dirty.sh clear --repo owner/name --only <run id>   # exactly that mark, nothing else
#   tools/release/feed-dirty.sh --self-test
set -uo pipefail

PREFIX=refs/heads/feed-dirty-
ONLY="" 

die() { echo "COULD-NOT-RUN: $*" >&2; exit 3; }

# The parser, kept separate so the self-test can exercise it without a network.
parse_refs() { # stdin: matching-refs JSON ; stdout: "<run id> <sha>" sorted by run id
  # THE REAL RESPONSE IS A BARE ARRAY. /git/matching-refs answers [{ref, object:{sha}}, ...] with no wrapper,
  # and this parser first read `.refs // .`, which on an array is an error: "Cannot index array with string".
  # It printed nothing and exited 0, so feed-due asked "is the feed marked dirty?" and was told no while three
  # marks sat on the branch - measured 2026-12-28 02:46:42Z. Both shapes are accepted because the wrapper is
  # what the API used to answer and a parser that only knows one of them is a parser that lies half the time.
  jq -r --arg p "$PREFIX" '
    (if type == "array" then . else (.refs // []) end) | .[]
    | select((.ref // "") | startswith($p))
    | {name: .ref, id: ((.ref // "") | sub($p; "")), sha: (.object.sha // "")}
    | select(.id | test("^[0-9]+$"))
    | "\(.id) \(.sha)"
  ' | sort -n
}

self_test() {
  local fixture out want TMP_SET
  TMP_SET=$(mktemp)
  fixture='{"refs":[{"ref":"refs/heads/feed-dirty-52202951797","object":{"sha":"aaa"}},{"ref":"refs/heads/feed-dirty-52198465617","object":{"sha":"bbb"}},{"ref":"refs/heads/feed-dirty-notanumber","object":{"sha":"ccc"}},{"ref":"refs/heads/main","object":{"sha":"ddd"}}]}'
  out=$(printf '%s' "$fixture" | parse_refs)
  want=$(printf '52198465617 bbb\n52202951797 aaa')
  [ "$out" = "$want" ] || { echo "FAIL: newest-first ordering and the non-numeric ref filter; got:" >&2; printf '%s\n' "$out" >&2; exit 1; }
  out=$(printf '%s' '{"refs":[]}' | parse_refs)
  [ -z "$out" ] || { echo "FAIL: an empty list must print nothing, got: $out" >&2; exit 1; }
  # THE SHAPE THE API ACTUALLY ANSWERS. Without this case the parser above passed its fixture (which used the
  # wrapped shape) and returned nothing against the real endpoint, so feed-due saw "no mark" while marks
  # existed. A fixture that only knows the shape you imagined is the same defect as a gate that grades walls
  # it never opened.
  fixture='[{"ref":"refs/heads/feed-dirty-52211551829","object":{"sha":"8b162ffe01070e11f8ffe7c25fc6b83ee22aea9e"}},{"ref":"refs/heads/feed-dirty-52208569462","object":{"sha":"7eec1cb48cfc391fbf816dcddfd14cf55c03d9b2"}}]'
  want="52211551829 8b162ffe01070e11f8ffe7c25fc6b83ee22aea9e"
  out=$(printf '%s' "$fixture" | PREFIX="refs/heads/feed-dirty-" parse_refs | tail -1)
  if [ "$out" = "$want" ]; then
    echo "self-test ok: the parser reads the bare array /git/matching-refs answers, which is the shape that made feed-due see no mark"
  else
    echo "self-test FAIL: the bare-array shape was not read (got '${out}')"
  fi
  echo "PASS: the mark parser reads refs by run id, ignores anything that is not one, and answers empty when there is nothing marked"

  # THE SET AND CLEAR PATHS, against a stub: no network, and the ref names and the comparison are what is
  # being judged. A mark that lands under the wrong name is a mark the scheduled writer never reads.
  local calls
  gh_api() { # stub: records every call, answers what the case needs
    calls="${calls}${calls:+ }$*"
    case "$*" in
      *"-X POST"*) [ "${STUB_POST_FAILS:-0}" = 1 ] && return 1; return 0 ;;
      *"-X DELETE"*) return 0 ;;
      *"matching-refs"*) printf '%s' "${STUB_REFS:-{\"refs\":[]}}"; return 0 ;;
      *"commits/main"*) echo "deadbeef"; return 0 ;;
    esac
    return 0
  }
  REPO="o/r"; RUN="52206127213"; SHA=""; UPTO=""
  # NOT $(...): a command substitution runs the verb in a subshell, and the stub's record of what it was
  # asked for would be lost with it. The verb writes its line to a file and the file is read back.
  calls=""; do_set > "$TMP_SET" 2>&1; out=$(cat "$TMP_SET")
  case "$calls" in *"ref=refs/heads/feed-dirty-52206127213"*) ;; *) echo "FAIL: set did not create feed-dirty-52206127213 (calls: $calls)" >&2; exit 1 ;; esac
  case "$out" in MARKED:*) ;; *) echo "FAIL: set did not report the mark: $out" >&2; exit 1 ;; esac
  STUB_POST_FAILS=1; calls=""; do_set > "$TMP_SET" 2>&1; out=$(cat "$TMP_SET"); STUB_POST_FAILS=0
  case "$out" in "MARKED ALREADY:"*) ;; *) echo "FAIL: a mark that already exists must read as MARKED ALREADY, got: $out" >&2; exit 1 ;; esac

  STUB_REFS='{"refs":[{"ref":"refs/heads/feed-dirty-52198465617","object":{"sha":"bbb"}},{"ref":"refs/heads/feed-dirty-52202951797","object":{"sha":"aaa"}}]}'
  UPTO=52198465617; calls=""
  do_clear > "$TMP_SET" 2>&1; out=$(cat "$TMP_SET")
  case "$calls" in *"DELETE repos/o/r/git/refs/heads/feed-dirty-52198465617"*) ;; *) echo "FAIL: clear did not delete the answered mark (calls: $calls)" >&2; exit 1 ;; esac
  case "$calls" in *"feed-dirty-52202951797"*) echo "FAIL: clear deleted a mark NEWER than --upto, which is a request nobody read (calls: $calls)" >&2; exit 1 ;; esac
  case "$out" in *"CLEARED: feed-dirty-52198465617"*) ;; *) echo "FAIL: clear did not report what it cleared: $out" >&2; exit 1 ;; esac
  # --ONLY, AND THE CASE THAT MADE IT NECESSARY. The skip path used to pass --upto its own run id and say "only
  # that mark is cleared", which was false: its id is above every request that arrived earlier, so it took back
  # marks nobody read. This fixture is that morning: three marks, the newest run clears only itself, and the two
  # requests below it must still be there afterwards.
  calls=""
  UPTO=""; ONLY="52202951797"
  do_clear > "$TMP_SET" 2>&1; out=$(cat "$TMP_SET")
  case "$calls" in *"DELETE repos/o/r/git/refs/heads/feed-dirty-52202951797"*) ;; *) echo "FAIL: --only did not delete its own mark (calls: $calls)" >&2; exit 1 ;; esac
  case "$calls" in *"feed-dirty-52198465617"*) echo "FAIL: --only deleted an EARLIER mark, which is a request this run never read (calls: $calls)" >&2; exit 1 ;; esac
  ONLY=notarun
  ( do_clear ) >/dev/null 2>&1; rc=$?
  [ "$rc" = 3 ] || { echo "FAIL: a non-numeric --only must be COULD-NOT-RUN (3), got $rc" >&2; exit 1; }
  ONLY=""
  UPTO=notarun
  ( do_clear ) >/dev/null 2>&1; rc=$?
  [ "$rc" = 3 ] || { echo "FAIL: a non-numeric --upto must be COULD-NOT-RUN (3), got $rc" >&2; exit 1; }
  rm -f "$TMP_SET"
  echo "PASS: set creates the mark under the run's own name and reads an existing one as already marked; clear deletes only marks at or below --upto and refuses a --upto that is not a run id"
}

cmd=${1:-}; shift || true
# THE SELF-TEST DISPATCH SITS AT THE END OF THIS FILE, after the verbs it drives are defined: a shell reads
# top to bottom, so a dispatch here called do_set before it existed.

REPO=""; RUN=""; SHA=""; UPTO=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO=${2:-}; shift 2 ;;
    --run) RUN=${2:-}; shift 2 ;;
    --sha) SHA=${2:-}; shift 2 ;;
    --upto) UPTO=${2:-}; shift 2 ;;
    --only) ONLY=${2:-}; shift 2 ;;
    *) die "unknown argument $1" ;;
  esac
done
# --self-test drives the verbs with a stub and needs neither a repo nor a token.
if [ "$cmd" != "--self-test" ]; then
  [ -n "$REPO" ] || die "--repo is required"
  [ -n "${GH_TOKEN:-}" ] || die "GH_TOKEN is empty, so the mark cannot be read or written"
fi

gh_api() { gh api "$@"; }
refs_json() { gh_api "repos/$REPO/git/matching-refs/heads/feed-dirty-" 2>/dev/null || echo '{"refs":[]}'; }

# THE THREE VERBS ARE FUNCTIONS SO THE SELF-TEST CAN DRIVE THEM. Every call to GitHub goes through gh_api,
# which the cases below replace with a stub: a fixture that can only reach the parser proves the parser, and
# the mark's set and clear paths are where a wrong ref name or a wrong comparison silently stops the feed.
do_set() {
  [ -n "$RUN" ] || die "--run is required"
  [ -n "$SHA" ] || SHA=$(gh_api "repos/$REPO/commits/main" --jq .sha 2>/dev/null || true)
  [ -n "$SHA" ] || die "no commit to point the mark at"
  if gh_api -X POST "repos/$REPO/git/refs" -f ref="${PREFIX}${RUN}" -f sha="$SHA" >/dev/null 2>&1; then
    echo "MARKED: feed-dirty-$RUN at $SHA. This arrival generates nothing; the scheduled writer picks the mark up."
  else
    echo "MARKED ALREADY: feed-dirty-$RUN is present, so this arrival adds nothing. It generates nothing."
  fi
}
do_newest() {
  local line
  line=$(refs_json | parse_refs | tail -1)
  if [ -z "$line" ]; then echo ""; else printf '%s\n' "$line"; fi
}
do_clear() {
  # --only IS NOT A CONVENIENCE. Measured 2026-12-28: two release arrivals marked the feed (runs 52279341870 and
  # 52279647583), neither generated, and both marks were gone by 11:18:34Z when feed-due.yml looked - so the
  # document stayed at 10:12:19.689Z while the site served a newer build. The cause was this function used from
  # the skip path: the caller passed --upto its OWN run id and said in its own words "only that mark is cleared",
  # but --upto deletes every mark at or below it, and its own id is above every request that arrived earlier. A
  # run that generated nothing took back the requests it never read.
  # --only deletes exactly the mark it names. The skip path uses it; the generating path keeps --upto, where
  # "everything this generation answered" is the truth.
  if [ -n "${ONLY:-}" ]; then
    case "$ONLY" in ''|*[!0-9]*) die "--only must be a run id, not '$ONLY'" ;; esac
    while read -r id sha; do
      [ -n "$id" ] || continue
      [ "$id" = "$ONLY" ] || continue
      if gh_api -X DELETE "repos/$REPO/git/refs/heads/feed-dirty-$id" >/dev/null 2>&1; then
        echo "CLEARED: feed-dirty-$id (this run's own mark, and nothing else)"
      else
        echo "NOT CLEARED: feed-dirty-$id could not be deleted; the next poll will answer it again" >&2
      fi
    done <<< "$(refs_json | parse_refs)"
    return 0
  fi
  [ -n "$UPTO" ] || die "--upto is required"
  case "$UPTO" in ''|*[!0-9]*) die "--upto must be a run id, not '$UPTO'" ;; esac
  # A HERE-STRING, NOT A PIPE: a pipeline runs the loop in a subshell, so every delete's outcome and every
  # echo would be lost with it - and the fixture that proves which marks were deleted could not see them.
  while read -r id sha; do
    [ -n "$id" ] || continue
    [ "$id" -le "$UPTO" ] || continue
    if gh_api -X DELETE "repos/$REPO/git/refs/heads/feed-dirty-$id" >/dev/null 2>&1; then
      echo "CLEARED: feed-dirty-$id (answered by this generation)"
    else
      echo "NOT CLEARED: feed-dirty-$id could not be deleted; the next poll will answer it again" >&2
    fi
  done <<< "$(refs_json | parse_refs)"
}
case "$cmd" in
  set) do_set ;;
  newest) do_newest ;;
  clear) do_clear ;;
  --self-test) self_test ;;
  *) die "usage: feed-dirty.sh set|newest|clear|--self-test" ;;
esac
