#!/usr/bin/env bash
# cut-ref.sh - a cut's own ref, so every leg of one cut builds one commit by construction.
#
# WHY THIS EXISTS. A workflow_dispatch takes a branch or a tag as its ref and answers 422 "No ref found for: <sha>" to
# a bare commit. So the only way to run three legs of one cut on one commit was to dispatch them at `main` and hope
# main did not move between the calls. Measured 2027-01-01: it moved twice inside ten seconds, the mac leg landed on
# 9cf5305a and the linux and windows legs on 8a667880, and the cut was dead before it started - the third time in one
# afternoon that a multi-platform cut failed on dispatch timing rather than on anything about the product.
#
# A ref fixes it without a lock and without anyone watching the branch: create a tag at the cut's commit, dispatch
# every leg at that tag, delete the tag when the cut ends. Each leg then checks out exactly that sha because that is
# what the ref points at, the release object's target is that sha, and the guard stops being something we have to
# hold still for.
#
# THE NAMESPACE IS SCAFFOLDING AND MUST NEVER LOOK LIKE A PRODUCT. cut/<version>-<sha8>, never v<version> and never
# anything a release could also be called: scaffolding that reads as a product tag becomes one.
#
# THIS IS A DELIBERATE EXCEPTION TO "DO NOT ADD A REF TO PIN A DISPATCH", and it is named here so it stays an
# exception rather than a habit. The rule exists so a dispatch is not silently bound to a tree nobody chose; this ref
# is created for one cut, named for that cut's sha, and deleted by the same cut.
#
# AND THE DELETE IS VERIFIED, because deleting a release does not delete its tag. Measured 2027-01-01, the hard way:
# a draft release was deleted, the tag ref stayed at the old commit, the next leg refused to create a tag that
# "already points at d011edc9 ... and this run is building 05801fec", and the release that was re-created inherited
# the old tag's creation date and failed the freshness rule. A leftover cut ref would reproduce all of that.
#
# Usage:
#   cut-ref.sh begin <version> [--sha SHA] [--repo OWNER/NAME] [--product-tag TAG]
#                                                    create the ref, print its name; refuse while
#                                                    the product tag it will write already exists
#   cut-ref.sh end   <ref> [--repo OWNER/NAME]                   delete it and prove it is gone
#   cut-ref.sh --self-test
# Exit: 0 done; 1 the ref could not be created, or still exists after the delete; 3 could not look.
set -uo pipefail

GH_BIN=${CUT_GH:-gh}
say() { printf '%s\n' "$*"; }

usage() { echo "usage: cut-ref.sh begin <version> [--sha SHA] [--repo O/N] | end <ref> [--repo O/N] | --self-test" >&2; exit 2; }

api() { "$GH_BIN" api "$@"; }

cmd_begin() {
  local version=${1:-}; shift || true
  [ -n "$version" ] || usage
  local sha="" repo="" product_tag=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --sha) sha=${2:-}; shift 2 ;;
      --repo) repo=${2:-}; shift 2 ;;
      --product-tag) product_tag=${2:-}; shift 2 ;;
      *) usage ;;
    esac
  done
  [ -n "$repo" ] || usage
  if [ -z "$sha" ]; then
    sha=$(api "repos/$repo/commits/HEAD" --jq .sha 2>/dev/null) || { echo "COULD-NOT-RUN: could not read the head of $repo, so there is no commit to cut"; return 3; }
  fi
  case "$sha" in
    *[!0-9a-f]*|"") echo "COULD-NOT-RUN: '$sha' is not a commit, so a cut ref at it would point at nothing"; return 3 ;;
  esac
  if ! api "repos/$repo/commits/$sha" >/dev/null 2>&1; then
    echo "COULD-NOT-RUN: $sha does not resolve in $repo, so a cut ref at it would name a commit nobody can check"; return 3
  fi
  # A CUT THAT REUSES A VERSION MUST CLEAR BOTH THE RELEASE AND ITS TAG. Measured 2027-01-01, twice in one afternoon:
  # a draft release was deleted and its tag ref was not, so the next cut's legs found a tag pointing at the previous
  # commit and the release created from it inherited THAT tag's creation date - before the commit this cut was of -
  # and the freshness rule refused the object as unexplained. Deleting a release does not delete its tag. So a cut
  # that names the product tag it will write refuses to begin while that tag exists.
  if [ -n "$product_tag" ]; then
    if existing=$(api "repos/$repo/git/ref/tags/$product_tag" --jq .object.sha 2>/dev/null); then
      # NAME THE LEFTOVER AND ITS DATE. A refusal that only says "already exists" sends the next person looking for
      # which leftover it is; the tag, the commit it points at and when that commit landed are the three facts that
      # say whether it is the previous cut's tag or something older.
      when=$(api "repos/$repo/commits/${existing:-HEAD}" --jq .commit.committer.date 2>/dev/null || true)
      echo "REFUSING: $product_tag already exists as a tag at ${existing:0:8}${when:+ (that commit landed $when)}, so this cut would create its release from a tag made by an earlier cut and inherit that tag's date. Delete the release AND the tag first - a draft delete removes the release and not the tag - then begin again."
      return 1
    fi
  fi
  local ref="cut/$version-${sha:0:8}"
  # A CUT REF THAT ALREADY EXISTS IS NOT REUSED. It may point at another sha, and reusing it would put this cut's legs
  # on a tree nobody chose - the exact failure the ref exists to prevent.
  if api "repos/$repo/git/ref/tags/$ref" >/dev/null 2>&1; then
    echo "REFUSING: $ref already exists, so this cut would not control the commit its legs build. Delete it if it is a leftover, or cut under a version that has no ref."
    return 1
  fi
  api --method POST "repos/$repo/git/refs" -f "ref=refs/tags/$ref" -f "sha=$sha" >/dev/null 2>&1 \
    || { echo "COULD-NOT-RUN: the cut ref $ref could not be created at $sha"; return 3; }
  local got
  got=$(api "repos/$repo/git/ref/tags/$ref" --jq .object.sha 2>/dev/null) || { echo "COULD-NOT-RUN: $ref was created and cannot be read back, so what it points at was not measured"; return 3; }
  if [ "$got" != "$sha" ]; then
    echo "FAIL: $ref reads $got and this cut is $sha, so the ref does not name the commit it was created for"
    return 1
  fi
  say "$ref"
  return 0
}

cmd_end() {
  local ref=${1:-}; shift || true
  [ -n "$ref" ] || usage
  local repo=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --repo) repo=${2:-}; shift 2 ;;
      *) usage ;;
    esac
  done
  [ -n "$repo" ] || usage
  api --method DELETE "repos/$repo/git/refs/tags/$ref" >/dev/null 2>&1 || true
  # VERIFIED, NOT ASSUMED. A tag that survives a cut is a ref the next cut inherits.
  if api "repos/$repo/git/ref/tags/$ref" >/dev/null 2>&1; then
    echo "FAIL: the cut ref $ref still exists after the delete, so the next cut at this version would inherit a ref pointing at an old commit"
    return 1
  fi
  say "deleted $ref, and it reads as absent"
  return 0
}

self_test() {
  local d fails=0 out rc
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  # A fake gh that keeps STATE, because begin creates a ref and then reads it back: a stateless fake cannot tell
  # "the ref I just made" from "a ref that was already there", and those two answers must not be the same.
  cat > "$d/gh" <<'FAKE'
#!/usr/bin/env bash
case "$*" in
  *"commits/HEAD"*) echo "${FAKE_HEAD:-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa}"; exit 0 ;;
  *"commits/"*)
    [ "${FAKE_BAD_COMMIT:-0}" = 1 ] && { echo "Not Found" >&2; exit 1; }
    echo "${FAKE_COMMIT_DATE:-}"; exit 0 ;;
  *"--method POST"*) [ "${FAKE_CREATE_FAILS:-0}" = 1 ] && exit 1; : > "$FAKE_STATE"; exit 0 ;;
  *"--method DELETE"*) [ "${FAKE_DELETE_FAILS:-0}" = 1 ] && exit 1; rm -f "$FAKE_STATE"; exit 0 ;;
  *"git/ref/tags/"*)
    if [ "${FAKE_REF_EXISTS:-0}" = 1 ] || [ -f "$FAKE_STATE" ]; then
      echo "${FAKE_REF_SHA:-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa}"; exit 0
    fi
    echo "Not Found" >&2; exit 1 ;;
esac
exit 1
FAKE
  chmod +x "$d/gh"
  export CUT_GH="$d/gh"
  export FAKE_STATE="$d/state"

  reset() { rm -f "$FAKE_STATE"; }

  reset
  out=$(GH_TOKEN=x bash "$0" begin 5.1.0 --repo o/r 2>&1); rc=$?
  [ $rc -eq 0 ] && [ "$out" = "cut/5.1.0-aaaaaaaa" ] || { echo "self-test FAILED: begin did not print the cut ref (rc=$rc, out=$out)"; fails=$((fails+1)); }

  reset
  out=$(FAKE_REF_EXISTS=1 GH_TOKEN=x bash "$0" begin 5.1.0 --repo o/r 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: an existing cut ref was reused (rc=$rc)"; fails=$((fails+1)); }

  reset
  out=$(FAKE_REF_EXISTS=1 FAKE_REF_SHA=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb FAKE_COMMIT_DATE=2026-12-30T10:00:00Z GH_TOKEN=x bash "$0" begin 5.1.0 --repo o/r --product-tag cortex-desktop-v5.1.0 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a cut began while its product tag already existed (rc=$rc) - the release would inherit that tag's date"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'Delete the release AND the tag first' || { echo "self-test FAILED: the product-tag refusal does not say to clear both"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'already exists as a tag at bbbbbbbb' || { echo "self-test FAILED: the product-tag refusal does not name the leftover tag and the commit it points at"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'that commit landed 2026-12-30T10:00:00Z' || { echo "self-test FAILED: the product-tag refusal does not give the leftover's date"; fails=$((fails+1)); }

  reset
  out=$(FAKE_BAD_COMMIT=1 GH_TOKEN=x bash "$0" begin 5.1.0 --sha aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa --repo o/r 2>&1); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: a sha that does not resolve was accepted (rc=$rc)"; fails=$((fails+1)); }

  reset
  out=$(GH_TOKEN=x bash "$0" begin 5.1.0 --sha notasha --repo o/r 2>&1); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: a non-commit sha was accepted (rc=$rc)"; fails=$((fails+1)); }

  reset
  out=$(FAKE_REF_SHA=cccccccccccccccccccccccccccccccccccccccc GH_TOKEN=x bash "$0" begin 5.1.0 --repo o/r 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a ref that reads back at another commit was accepted (rc=$rc)"; fails=$((fails+1)); }

  reset
  out=$(FAKE_CREATE_FAILS=1 GH_TOKEN=x bash "$0" begin 5.1.0 --repo o/r 2>&1); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: a create that failed was not a could-not-run (rc=$rc)"; fails=$((fails+1)); }

  reset
  out=$(GH_TOKEN=x bash "$0" end cut/5.1.0-aaaaaaaa --repo o/r 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: end did not accept a ref that reads as absent (rc=$rc)"; fails=$((fails+1)); }

  reset
  : > "$FAKE_STATE"
  out=$(FAKE_DELETE_FAILS=1 GH_TOKEN=x bash "$0" end cut/5.1.0-aaaaaaaa --repo o/r 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: end passed while the ref still existed (rc=$rc) - a surviving cut ref is a ref the next cut inherits"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'still exists after the delete' || { echo "self-test FAILED: end did not say the ref survived"; fails=$((fails+1)); }

  rm -rf "$d"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: begin refuses while the product tag it will write already exists, begin prints the ref it created and reads it back at the commit it was created for, an existing ref is refused rather than reused, a sha that does not resolve and a value that is not a sha are both could-not-run, a create that fails is a could-not-run, and end passes only when the ref reads as absent and fails by name when it survives"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
case "${1:-}" in
  begin) shift; cmd_begin "$@" ;;
  end) shift; cmd_end "$@" ;;
  *) usage ;;
esac
