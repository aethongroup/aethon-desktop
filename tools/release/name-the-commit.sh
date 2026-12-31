#!/usr/bin/env bash
# name-the-commit.sh - the one place a release body gets its commit sentence.
#
# WHY THIS IS A SCRIPT AND NOT A SENTENCE IN EACH LANE. Measured 2026-12-27 over the whole archive: 559 published
# release bodies name no commit, across 24 tag families, and every one of them was written by a lane that had the
# commit in its own environment and wrote prose instead. Fixing them lane by lane guarantees the next lane ships
# the same gap, so the sentence lives here, is called the same way from every publisher, and has one shape:
#
#   source_commit: <40-hex> - the commit these bytes were built from.
#
# The shape is not decoration. tools/release/release-body-commit.mjs accepts a commit as a bare hex of twelve or
# more, or a short hex after one of the marking words (commit, built from, source_commit, from commit). It refuses
# a build id on purpose, and it is right to: in this fleet a build id is v plus eight hex and is a content hash of
# the web tree (tools/release/build-id.py), not a commit - v709d86f cannot be resolved to a tree, so a body that
# says "build v709d86f" has told a reader nothing they can check out. A build id is not a commit.
#
# The line is written with tools/release/rewrite-body.sh, which strips only the lines this script owns, keeps every
# other lane's sentences, and reads the WHOLE body back and refuses if the commit is not there exactly once. That
# read-back is the gate: a body this script wrote but could not read back is a failure here, not a note.
#
# WHICH REPOSITORY THE COMMIT IS IN, when it is not the release's own. A sha on its own is a name a reader has to
# guess the home of: eon-web's tag lives in aethon-desktop and names a commit of aethongroup/eon, so a reader who
# takes the body literally looks in the wrong repository and finds nothing. So the sentence carries the repository
# whenever it differs - and when the caller says nothing, this script looks the sha up in the release's own
# repository and refuses a commit that is not there rather than writing a line that has to be guessed. A line that
# has to be guessed is not provenance.
#
# WHERE THE COMMIT COMES FROM, and it must be the one the bytes were built from, not the one that happened to be
# on the branch when the publish ran. Two sources, and a caller must choose one:
#   --commit <40-hex>   the lane knows it: the checkout it built from, or the tree a payload was packed from.
#   --from-identity     the lane does not know it but its legs do: read build-identity-<container>.json off the
#                       release itself, which each leg wrote when it measured the page it packaged, and refuse if
#                       the containers disagree. This is the desktop families' source, where the publish run is a
#                       different run from the build run and $GITHUB_SHA there names the dispatch, not the tree.
#
# usage:
#   name-the-commit.sh <tag> --commit <40-hex> [--commit-repo OWNER/REPO] [--repo OWNER/REPO] [--soft-3]
#   name-the-commit.sh <tag> --from-identity [--commit-repo OWNER/REPO] [--repo OWNER/REPO] [--soft-3]
#   name-the-commit.sh --self-test
#
# --soft-3 is for a caller that runs under `always()`: there the release may never have been created because an
# earlier step failed, and "there is nothing to write onto" is not a defect in a body. It turns the could-not-read
# ending into a warning annotation and exit 0, the same shape provenance-step.sh uses for the same reason - an
# instrument that cannot look must not become an outage of its own. A body that was read and does not carry the
# commit is still exit 1.
#
# Exit: 0 the body now names the commit and was read back saying so (or already said it);
#       1 the body does not name the commit after the write, or the caller gave a sha that is not a commit,
#         or the identity documents disagree about which tree these bytes came from;
#       3 nothing could be measured - the release, its body, or its identity documents could not be read.
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)

say() { printf '%s\n' "$*"; }

# NOTHING TO WRITE ONTO IS NOT A BODY THAT NAMES NOTHING. Kept in one place so every could-not-read ending in this
# script answers the same way, and so --soft-3 cannot be honoured on one path and forgotten on another.
could_not_run() {
  if [ "$SOFT3" = 1 ]; then
    say "::warning::$*"
    say "note: this is the release or its body not being readable here, not a finding about the bytes. The body is left as it is."
    exit 0
  fi
  say "COULD-NOT-RUN: $*"
  exit 3
}

# THE SENTENCE, IN ONE PLACE, because two call sites writing two shapes is how the fleet got here.
sentence() {
  if [ -n "${2:-}" ]; then printf 'source_commit: %s - the commit these bytes were built from, in %s.' "$1" "$2"
  else printf 'source_commit: %s - the commit these bytes were built from.' "$1"; fi
}

# THE SHA TEST IS THE SAME ONE release-body.mjs APPLIES, and it refuses for the same reason it refuses a short
# sha: a short name is a name a checkout can move under, and a body that pins nothing is worse than a body that
# admits it pins nothing. 40 hex, lower case, nothing else.
is_full_sha() { printf '%s' "$1" | grep -Eq '^[0-9a-f]{40}$'; }

self_test() {
  local fails=0 n=0
  want() { n=$((n + 1)); if [ "$2" = "$3" ]; then echo "PASS self-test: $1"; else echo "SELF-TEST FAIL: $1 -> got '$2', wanted '$3'"; fails=$((fails + 1)); fi; }
  want 'a full sha is accepted' "$(is_full_sha 0123456789abcdef0123456789abcdef01234567 && echo yes || echo no)" 'yes'
  want 'a short sha is refused' "$(is_full_sha 709d86f && echo yes || echo no)" 'no'
  want 'a build id is refused' "$(is_full_sha v709d86f && echo yes || echo no)" 'no'
  want 'an empty value is refused' "$(is_full_sha '' && echo yes || echo no)" 'no'
  want 'a sha with an upper-case letter is refused' "$(is_full_sha 0123456789ABCDEF0123456789abcdef01234567 && echo yes || echo no)" 'no'
  # THE READER IS THE AUTHORITY ON THE SHAPE, NOT THIS FILE. A self-test that only agrees with itself is the thing
  # this fleet keeps getting burned by, so the last word here is the reader's own verdict: it is handed a release
  # whose body is exactly the line this script writes, and its answer has to be PASS. Not "the parser liked the
  # string" - the whole reader, its cut-off derivation, its tag comparison and its summary line.
  local reader="$HERE/release-body-commit.mjs" sha=0123456789abcdef0123456789abcdef01234567 w out
  if command -v node >/dev/null 2>&1 && [ -f "$reader" ] && [ -f "$HERE/release-body-commit.history.txt" ]; then
    w=$(mktemp -d)
    # A PROBE IS NOT THE ARCHIVE. The reader now refuses to compare a slice with the recorded baseline, so the probe
    # carries its own: one release read, no standing debt. What is being proved here is the row judgment - does the
    # reader read this exact line as a commit - not the debt rule, which has its own cases.
    printf '{"recorded_at":"2026-12-01T00:00:00Z","post_cut_off_bodies_naming_nothing":0,"releases_read":1}\n' > "$w/debt.json"
    printf '[{"tag_name":"probe-web-v1","body":"probe web build vabc1234, server vnone. source_commit: %s - the commit these bytes were built from.","published_at":"2026-12-27T00:00:00Z"}]\n' "$sha" > "$w/rel.json"
    printf '%s\trefs/tags/probe-web-v1\n' "$sha" > "$w/tags.txt"
    out=$(node "$reader" --releases "$w/rel.json" --tags "$w/tags.txt" --baseline "$w/debt.json" 2>&1 || true)
    want 'the reader that judges release bodies passes a body carrying this exact line' \
      "$(printf '%s' "$out" | grep -c 'SUMMARY: 1 releases read, 1 pass')" '1'
    # And the same body without the line is the failure this script exists to end, proved on the same reader. The
    # probe needs three releases of one family, not two: the reader's cut-off for a family is that family's own
    # first body that names a commit, so a commit-less release published BEFORE it is history and is not a red.
    # The third one, published after it, is the case.
    printf '[{"tag_name":"probe-web-v1","body":"probe web build vabc1234, server vnone.","published_at":"2026-12-27T00:00:00Z"},{"tag_name":"probe-web-v2","body":"source_commit: %s - the commit these bytes were built from.","published_at":"2026-12-27T00:00:01Z"},{"tag_name":"probe-web-v3","body":"probe web build vabc1234, server vnone.","published_at":"2026-12-27T00:00:02Z"}]\n' "$sha" > "$w/rel.json"
    printf '%s\trefs/tags/probe-web-v1\n%s\trefs/tags/probe-web-v2\n%s\trefs/tags/probe-web-v3\n' "$sha" "$sha" "$sha" > "$w/tags.txt"
    out=$(node "$reader" --releases "$w/rel.json" --tags "$w/tags.txt" --baseline "$w/debt.json" 2>&1 || true)
    want 'the same reader fails a body that names only a build id' \
      "$(printf '%s' "$out" | grep -c 'FAIL: probe-web-v3: the body names no commit')" '1'
    rm -rf "$w"
  else
    echo 'SKIP self-test: node, the reader or its history file is not beside this script, so the shape was not put to the reader'
  fi
  want 'the sentence names no repository when the commit is the release own' \
    "$(sentence 0123456789abcdef0123456789abcdef01234567 '')" \
    'source_commit: 0123456789abcdef0123456789abcdef01234567 - the commit these bytes were built from.'
  want 'the sentence names the repository when the commit lives elsewhere' \
    "$(sentence 0123456789abcdef0123456789abcdef01234567 aethongroup/eon)" \
    'source_commit: 0123456789abcdef0123456789abcdef01234567 - the commit these bytes were built from, in aethongroup/eon.'
  if [ "$fails" -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: $n cases"
  return 0
}

TAG=""; COMMIT=""; REPO="${GITHUB_REPOSITORY:-}"; COMMIT_REPO=""; FROM_IDENTITY=0; SOFT3=0
while [ $# -gt 0 ]; do
  case "$1" in
    --self-test) self_test; exit $? ;;
    --commit) COMMIT="${2:-}"; shift 2 ;;
    --repo) REPO="${2:-}"; shift 2 ;;
    --commit-repo) COMMIT_REPO="${2:-}"; shift 2 ;;
    --from-identity) FROM_IDENTITY=1; shift ;;
    --soft-3) SOFT3=1; shift ;;
    -h|--help) sed -n '2,45p' "$0"; exit 0 ;;
    --*) say "unknown argument: $1"; exit 2 ;;
    *) TAG="$1"; shift ;;
  esac
done
[ -n "$TAG" ] || { say "usage: name-the-commit.sh <tag> --commit <40-hex> | --from-identity [--repo OWNER/REPO] [--soft-3]"; exit 2; }
[ -n "$REPO" ] || { say "FAIL: no --repo given and GITHUB_REPOSITORY is unset, so which repository holds $TAG is unknown"; exit 2; }
if [ "$FROM_IDENTITY" = 1 ] && [ -n "$COMMIT" ]; then
  say "FAIL: --commit and --from-identity both given; the commit comes from one place, not two that can disagree"
  exit 2
fi
[ "$FROM_IDENTITY" = 1 ] || [ -n "$COMMIT" ] || { say "FAIL: no commit and no --from-identity, so this would write a body with nothing to say about where the bytes came from"; exit 2; }

if [ "$FROM_IDENTITY" = 1 ]; then
  # THE LEGS MEASURED THE PAGE; THIS RUN ONLY PUBLISHES. Each leg writes build-identity-<container>.json and
  # attaches it, so the document travels with the release and describes the bytes on it rather than the site as
  # it is now. Read every one of them off the release and require one answer: two containers that disagree about
  # the source commit mean these assets were not built from one tree, which is a defect to name, not to average.
  work=$(mktemp -d)
  if ! gh release download "$TAG" --repo "$REPO" --pattern 'build-identity-*.json' --dir "$work" >/dev/null 2>"$work/err"; then
    could_not_run "the identity documents of $TAG could not be downloaded ($(head -1 "$work/err" 2>/dev/null)), so which commit built these bytes was not measured"
  fi
  shopt -s nullglob
  docs=("$work"/build-identity-*.json)
  shopt -u nullglob
  if [ ${#docs[@]} -eq 0 ]; then
    could_not_run "$TAG carries no build-identity-*.json, so nothing on this release says which commit built it. That is the legs not having written one, not a reader that could not look."
  fi
  # jq IS HOW THE DOCUMENTS ARE READ. Without it every document answers empty and the loop below reports "names
  # source_commit '', which is not a full commit sha" - the legs blamed for a tool this machine does not have.
  command -v jq >/dev/null 2>&1 || could_not_run "no jq on this machine, so the identity documents of $TAG could not be read and which commit built these bytes was not measured"
  COMMIT=""; disagree=0; seen_docs=""
  for d in "${docs[@]}"; do
    c=$(jq -r '.source_commit // empty' "$d" 2>/dev/null || true)
    seen_docs="$seen_docs $(basename "$d")=${c:-unreadable}"
    if ! is_full_sha "$c"; then
      could_not_run "$(basename "$d") names source_commit '${c}', which is not a full commit sha, so the document cannot be turned into a sentence a reader can check out"
    fi
    if [ -z "$COMMIT" ]; then COMMIT="$c"; elif [ "$c" != "$COMMIT" ]; then disagree=1; fi
  done
  say "identity documents read:${seen_docs}"
  if [ "$disagree" = 1 ]; then
    say "FAIL: the identity documents on $TAG disagree about the commit these bytes were built from (${seen_docs# }), so no single commit can be named for this release"
    exit 1
  fi
fi

if ! is_full_sha "$COMMIT"; then
  say "FAIL: '${COMMIT}' is not a full 40-hex commit, so this release would name a tree nobody can look at. A build id is not a commit: in this fleet a build id is v plus eight hex and a content hash of the web tree, so a body that carries one carries nothing a reader can check out."
  exit 1
fi

# A COMMIT IN ANOTHER REPOSITORY IS NAMED WITH THAT REPOSITORY, AND A COMMIT THIS SCRIPT CANNOT PLACE IS REFUSED.
# When the caller says nothing, the sha is looked up in the release's own repository: a 404 there means the body
# would send a reader to a tree they cannot find, which is the guessing this rule exists to end. When the caller
# names the repository and it is the release's own, the suffix is dropped - one sentence shape, not two that mean
# the same thing.
if [ -n "$COMMIT_REPO" ] && [ "$COMMIT_REPO" = "$REPO" ]; then COMMIT_REPO=""; fi
if [ -z "$COMMIT_REPO" ]; then
  work=${work:-$(mktemp -d)}
  if ! gh api "repos/$REPO/commits/$COMMIT" --jq .sha >/dev/null 2>"$work/lookup.err"; then
    if grep -qi 'not found\|404' "$work/lookup.err" 2>/dev/null; then
      say "FAIL: the commit $COMMIT is not in $REPO, so a body naming it without saying where it lives would send a reader to a tree they cannot find. Name the repository it is in with --commit-repo OWNER/REPO and the sentence will carry it."
      exit 1
    fi
    could_not_run "the commit $COMMIT could not be looked up in $REPO ($(head -1 "$work/lookup.err" 2>/dev/null)), so whether the body has to name another repository was not measured"
  fi
fi
LINE="$(sentence "$COMMIT" "$COMMIT_REPO")"
# rewrite-body.sh owns the write, the read-back and the "exactly once" rule. This script owns the sentence and
# the refusal to write one that pins nothing.
rc=0
# --commit as well as --require: the writer refuses a call with no commit since 2026-12-31 13:28Z, and this
# script's whole subject is that commit, so it is the one to name.
bash "$HERE/rewrite-body.sh" --repo "$REPO" --tag "$TAG" --commit "$COMMIT" --require "$COMMIT" --line "$LINE" || rc=$?
# gate-exit-bypass: declared 2026-12-30 - with --soft3 the caller asked for a release body that could not be read to be a warning; the sentence printed says nothing about the bytes was measured here - re-judge when no caller passes --soft3 any more
if [ "$rc" = 3 ] && [ "$SOFT3" = 1 ]; then
  say "::warning::the body of $TAG was not given its commit sentence because the release or its body could not be read (see above). This is not a finding about the bytes: nothing about them was measured here."
  exit 0
fi
exit "$rc"
