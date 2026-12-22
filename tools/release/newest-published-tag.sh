#!/usr/bin/env bash
# The newest PUBLISHED release of one tag family, read from the whole tag list rather than from a page of
# releases.
#
# WHY THIS EXISTS. orion-android.yml asked "is there an older ORION Android build to update from?" by reading
# `gh release list --limit 40` and filtering it to orion-android-v*. That list is the repository's forty
# newest releases of EVERY family. On 2026-12-22 the repository had 1766 published releases and ORION had not
# cut for hours (its tag was blocked by the account's Workers ceiling), so the forty newest held no ORION row,
# the filter returned nothing, and the workflow printed:
#
#     PASS: first ORION Android release - no published orion-android-v* release exists
#
# A green, stated positively, about a family that has published releases. A gate that answers from a page it
# did not finish reading is the same defect as one that answers from a shallow clone: the shape of the answer
# looks exactly like a real finding.
#
# So the question is asked of the tags themselves - git ls-remote --tags returns every tag, not a page - and
# then each candidate is confirmed as a RELEASE by asking for that tag. The three answers are kept apart,
# because they are three different facts:
#
#   exit 0  a tag of this family has a published release: the newest one is printed
#   exit 4  NO TAGS: the family has never been cut, so there is genuinely nothing to update from
#   exit 5  TAGGED BUT NEVER PUBLISHED: tags exist and none carries a published release - a real state, and
#           not the same sentence as "first release"
#   exit 3  COULD-NOT-RUN: the tags or the releases could not be read, named with the reason
#
# usage: newest-published-tag.sh --prefix orion-android-v [--repo OWNER/NAME] [--tags-file F] [--tries N]
#        newest-published-tag.sh --self-test
set -uo pipefail

PREFIX=''; REPO="${GITHUB_REPOSITORY:-}"; TAGS_FILE=''; TRIES=5
while [ $# -gt 0 ]; do
  case "$1" in
    --prefix) PREFIX="${2:-}"; shift 2 ;;
    --repo) REPO="${2:-}"; shift 2 ;;
    --tags-file) TAGS_FILE="${2:-}"; shift 2 ;;
    --tries) TRIES="${2:-5}"; shift 2 ;;
    --self-test) SELF_TEST=1; shift ;;
    *) echo "newest-published-tag: unknown argument $1" >&2; exit 2 ;;
  esac
done

all_tags() {
  if [ -n "$TAGS_FILE" ]; then cat "$TAGS_FILE"; else
    timeout -k 10 60 git ls-remote --tags --refs "https://github.com/$REPO" 2>/dev/null | sed 's|.*refs/tags/||'
  fi
}

# Is this tag a published release? In a test the answer comes from a stub, so the false-pass case can be
# planted without the network.
published() {
  local tag=$1
  if [ -n "${RELEASE_STUB:-}" ]; then "$RELEASE_STUB" "$tag"; return $?; fi
  gh api "repos/$REPO/releases/tags/$tag" --jq 'select(.draft==false) | .tag_name' 2>/dev/null | grep -q . 
}

main() {
  [ -n "$PREFIX" ] || { echo "COULD-NOT-RUN: no --prefix was given, so which family to read is unknown" >&2; return 3; }
  local tags
  if ! tags=$(all_tags) || [ -z "$tags" ]; then
    echo "COULD-NOT-RUN: the tag list could not be read from ${REPO:-<no repo>}, so no family's newest release is known" >&2
    return 3
  fi
  local fam
  fam=$(printf '%s\n' "$tags" | grep -E "^${PREFIX}[0-9]" | sort -V | tail -n "$TRIES" | tac)
  if [ -z "$fam" ]; then
    echo "NO TAGS: ${PREFIX}* has never been cut, so there is nothing to update from" >&2
    return 4
  fi
  local t
  while IFS= read -r t; do
    [ -n "$t" ] || continue
    if published "$t"; then printf '%s\n' "$t"; return 0; fi
  done <<EOF
$fam
EOF
  echo "TAGGED BUT NEVER PUBLISHED: ${PREFIX}* has $(printf '%s\n' "$fam" | grep -c .) tag(s) and the newest $TRIES carry no published release, so this is not a first cut and it is not a build to update from" >&2
  return 5
}

self_test() {
  local bad=0 total=0
  case_run() { # <name> <want exit> <want stdout|-> <tags file contents> <stub body>
    local name=$1 want_rc=$2 want_out=$3 tags=$4 stub=$5
    total=$((total + 1))
    local d; d=$(mktemp -d)
    printf '%s\n' "$tags" > "$d/tags"
    printf '#!/usr/bin/env bash\n%s\n' "$stub" > "$d/stub"; chmod +x "$d/stub"
    local out rc
    out=$(PREFIX='orion-android-v' TAGS_FILE="$d/tags" RELEASE_STUB="$d/stub" bash "$0" --prefix orion-android-v --tags-file "$d/tags" --tries 5 2>"$d/err"); rc=$?
    if [ "$rc" -ne "$want_rc" ] || { [ "$want_out" != '-' ] && [ "$out" != "$want_out" ]; }; then
      echo "FAIL self-test: $name - exit $rc (wanted $want_rc), out '$out' (wanted '$want_out'); stderr: $(head -1 "$d/err")"
      bad=$((bad + 1))
    fi
    rm -rf "$d"
  }
  # THE PLANTED FALSE PASS. The family's newest tag is old, and a page of the newest releases would hold none
  # of it - which is exactly the state that made orion-android.yml print "first ORION Android release". The
  # fixed reader still finds it, because it reads the tags and then confirms the release by tag.
  case_run 'a family absent from the newest releases is still found through its tags' 0 'orion-android-v1.4.2' \
    'orion-android-v1.4.2
other-family-v9.9.9
another-v8.8.8' \
    'exit 0'
  # The old logic's answer, proved to be different: with no family tag at all there is nothing to find, and
  # that is NO TAGS (4), never a pass.
  case_run 'a family with no tags at all is NO TAGS, not a first-release pass' 4 '-' \
    'other-family-v9.9.9
another-v8.8.8' \
    'exit 0'
  # Tags that exist with no published release are a third fact, not "first release" and not "nothing".
  case_run 'tags with no published release are TAGGED BUT NEVER PUBLISHED' 5 '-' \
    'orion-android-v1.4.2
orion-android-v1.4.1' \
    'exit 1'
  # The newest tag being a draft steps back to the newest published one rather than reporting nothing.
  case_run 'a draft newest tag steps back to the published one' 0 'orion-android-v1.4.1' \
    'orion-android-v1.4.2
orion-android-v1.4.1' \
    'case "$1" in *1.4.2) exit 1 ;; *) exit 0 ;; esac'
  # A read that failed is COULD-NOT-RUN, never an empty answer.
  total=$((total + 1))
  local rc
  PREFIX='orion-android-v' TAGS_FILE=/nonexistent bash "$0" --prefix orion-android-v --tags-file /nonexistent >/dev/null 2>&1; rc=$?
  if [ "$rc" -ne 3 ]; then echo "FAIL self-test: an unreadable tag list exits $rc, wanted 3"; bad=$((bad + 1)); fi

  if [ "$bad" -ne 0 ]; then echo "FAIL self-test: $bad of $total case(s) wrong"; return 1; fi
  echo "PASS self-test: $total cases, including the planted false pass - a family absent from the newest releases is found through its own tags, and no case can turn an unreadable list into an answer"
}

if [ "${SELF_TEST:-0}" = "1" ]; then self_test; exit $?; fi
main
