#!/usr/bin/env bash
# Cut a release so the tree and the dispatch cannot disagree.
#
# The failure this exists for (17 Dec): nur-android-src/app/build.gradle said 10006 / "1.0.6" while the
# published APK was 10013 / "1.0.13", because the workflow stamps the tree in the runner's workspace and
# never commits it. The tree is the record a person reads before the next release, and it was three
# releases behind. This is the half that moves it: one command, in the commit that cuts the release, and
# the dispatch values it prints are read from the tree it just wrote, not typed.
#
# THE CUT IS THE LAST STEP OF A BATCH, NOT THE FIRST STEP OF A RELEASE. Anything that changes the page's
# bytes - a translation fill, a copy fix, a bidi or legibility change, an asset - lands before the cut.
# Measured twice on 2026-12-19: PRISM 1.0.142 was cut and published, then the translation fill moved the
# page, so one number named two pages; and 1.0.143 was cut, then the RTL timecode fix arrived, which cost
# 1.0.144. If a fix arrives after a cut it waits for the next batch rather than forcing a number.
#
# usage: cut-release.sh --tree PATH --version V --version-code C [--format gradle|properties|json]
#                        [--name-key K] [--code-key K] [--product LABEL] [--push]
#
# A tree that keeps its number in a package.json (IDENT's sentrix-desk-src) passes --format json
# --name-key version; a tree that keeps it in a gradle.properties passes --format properties.
#
# It writes the tree, stages only that file, commits, and prints the dispatch inputs. It does not push
# unless --push is given: a cut that lands on main before the dispatch is what makes the guard in front
# of the build a check rather than an obstacle, and a helper that pushes by surprise is a helper nobody
# trusts twice.
#
# Exit 0 the tree carries the version (committed, or already carried it), 1 the write failed, 3 the tree
# could not be read.
set -uo pipefail

# --self-test drives the three cases for the changelog refusals below, in throwaway git repositories, because
# this script writes the tree and commits it: the only honest way to prove a refusal is to give it a tree and
# watch what it does to that tree. A refusal nobody has seen fire is a refusal that may not work.
self_test() {
  local fails=0 tmp tree out rc self
  self=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")
  tmp=$(mktemp -d)
  fixture() { # fixture <name> <changelog body> -> prints the tree path
    local d="$tmp/$1"
    mkdir -p "$d/app"
    printf '{\n  "name": "fixture",\n  "version": "1.0.0"\n}\n' > "$d/app/package.json"
    printf '%s' "$2" > "$d/app/CHANGELOG.md"
    ( cd "$d" && git init -q && git config user.email t@example.com && git config user.name t && git add -A && git commit -qm fixture ) >/dev/null 2>&1
    printf '%s' "$d/app/package.json"
  }
  tree=$(fixture todo '# Changelog

## 1.0.1 - 2026-12-30
- TODO what changed, in English // TODO بالعربي

## 1.0.0 - 2026-12-01
- the previous entry // السابق
')
  out=$( ( cd "$(dirname "$tree")/.." && bash "$self" --tree "$tree" --version 1.0.1 --version-code 10001 --format json --name-key version ) 2>&1 ); rc=$?
  [ $rc -eq 1 ] && printf '%s' "$out" | grep -q 'is still a TODO' && printf '%s' "$out" | grep -q 'Write it from the diff' \
    && echo "ok 1 - a TODO entry is refused, exit 1, and it says to write it from the diff" || { echo "FAIL 1 (rc=$rc): $out"; fails=$((fails+1)); }
  tree=$(fixture nosection '# Changelog

## 1.0.0 - 2026-12-01
- the previous entry // السابق
')
  out=$( ( cd "$(dirname "$tree")/.." && bash "$self" --tree "$tree" --version 1.0.1 --version-code 10001 --format json --name-key version ) 2>&1 ); rc=$?
  [ $rc -eq 1 ] && printf '%s' "$out" | grep -q 'has no "## 1.0.1" section' \
    && echo "ok 2 - no section for the version is refused, exit 1, naming the section it wanted" || { echo "FAIL 2 (rc=$rc): $out"; fails=$((fails+1)); }
  tree=$(fixture written '# Changelog

## 1.0.1 - 2026-12-30
- the console stops drawing a glow in the dark theme // الكونسول مبقاش بيرسم جلو في الوضع الغامق

## 1.0.0 - 2026-12-01
- the previous entry // السابق
')
  out=$( ( cd "$(dirname "$tree")/.." && bash "$self" --tree "$tree" --version 1.0.1 --version-code 10001 --format json --name-key version ) 2>&1 ); rc=$?
  grep -q '"version": "1.0.1"' "$tree" && [ $rc -eq 0 ] && printf '%s' "$out" | grep -q 'committed:' \
    && echo "ok 3 - a written section cuts: the tree carries the number and the commit is made" || { echo "FAIL 3 (rc=$rc): $out"; fails=$((fails+1)); }
  rm -rf "$tmp"
  [ $fails -eq 0 ] && echo "cut-release-changelog: 3 case(s) ok" || { echo "cut-release-changelog: $fails case(s) failed"; return 1; }
}
if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

TREE=""; VERSION=""; VCODE=""; LABEL=""; PUSH=0; FORMAT="gradle"; NAME_KEY=""; CODE_KEY=""
while [ $# -gt 0 ]; do
  case "$1" in
    --tree) TREE="$2"; shift 2 ;;
    --version) VERSION="$2"; shift 2 ;;
    --version-code) VCODE="$2"; shift 2 ;;
    --product) LABEL="$2"; shift 2 ;;
    --format) FORMAT="$2"; shift 2 ;;
    --name-key) NAME_KEY="$2"; shift 2 ;;
    --code-key) CODE_KEY="$2"; shift 2 ;;
    --push) PUSH=1; shift ;;
    *) echo "unknown argument: $1"; exit 3 ;;
  esac
done
[ -n "$TREE" ] && [ -n "$VERSION" ] && [ -n "$VCODE" ] || {
  echo "COULD-NOT-RUN: --tree, --version and --version-code are all required, so nothing was cut"; exit 3; }

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

# THE ENTRY TRAVELS WITH THE NUMBER, AND THIS IS THE SECOND LOCK. tools/release/bump-version.mjs writes the
# section with the number, in the same commit; this refuses to cut while that section is still a TODO, and it
# refuses when there is no section at all - which is what a number moved by anything other than a bump looks
# like. Measured 2026-12-30: a web fix moved IDENT to 2.2.102 at 14:34 and nothing moved with it, and the cut
# died twenty minutes in at "CHANGELOG.md has no entry for 2.2.102". A person running this by hand and a
# workflow running it for them must hit the same wall in the same words, which is why this is here as well as
# in release-notes.js at the far end of the pipeline.
CL="$(dirname "$TREE")/CHANGELOG.md"
if [ -f "$CL" ]; then
  if ! grep -qE "^##[[:space:]]+${VERSION//./\\.}([[:space:]]|$)" "$CL"; then
    echo "FAIL: $CL has no \"## $VERSION\" section, and this cut would move the tree to a number nobody has written notes for. Whatever moved the number should have written the section - tools/release/bump-version.mjs writes it in the same commit - so add it, then cut."
    exit 1
  fi
  SECTION=$(awk -v v="$VERSION" '/^## /{ if (hit) exit; split($0,a," "); if (a[2]==v) { hit=1; next } } hit{ print }' "$CL")
  if printf '%s' "$SECTION" | grep -q 'TODO'; then
    echo "FAIL: the $VERSION section in $CL is still a TODO. Write it from the diff between the last release and this tree - what a person gets, not what the repository did - then cut. A release published on a TODO entry ships notes that say nothing."
    exit 1
  fi
fi
[ -n "$LABEL" ] || LABEL=$(basename "$TREE" | sed 's/\.gradle$//')

EXTRA=(--format "$FORMAT")
[ -n "$NAME_KEY" ] && EXTRA+=(--name-key "$NAME_KEY")
[ -n "$CODE_KEY" ] && EXTRA+=(--code-key "$CODE_KEY")
rc=0
python3 "$HERE/version-agrees.py" --tree "$TREE" --version "$VERSION" --version-code "$VCODE" --set "${EXTRA[@]}" || rc=$?
if [ "$rc" = 3 ]; then exit 3; fi
if [ "$rc" = 1 ]; then
  # Already carried it: nothing to commit, and the dispatch values below are still the tree's own.
  python3 "$HERE/version-agrees.py" --tree "$TREE" --version "$VERSION" --version-code "$VCODE" "${EXTRA[@]}" || exit $?
  echo "the tree already carries $VERSION / $VCODE, so there was nothing to commit"
else
  git add -- "$TREE" || { echo "FAIL: could not stage $TREE"; exit 1; }
  git -c user.name="${GIT_AUTHOR_NAME:-aethon-ci-agent}" -c user.email="${GIT_AUTHOR_EMAIL:-ci@aethon.group}" \
      commit -q -m "$LABEL $VERSION: the tree carries the version the release ships

The dispatch takes its version as an input, so a tree nobody moves is a tree that drifts while every
run reads green - measured on NUR today: the tree said 1.0.6 while the published APK was 1.0.13. The
commit that cuts a release now carries the tree, and the build refuses a dispatch the tree disagrees
with (tools/release/version-agrees.py), so the two cannot part company again." || {
    echo "FAIL: could not commit $TREE"; exit 1; }
  echo "committed: $(git log --oneline -1)"
fi

echo
echo "dispatch with these, read from the tree rather than typed:"
echo "  version:      $VERSION"
echo "  version_code: $VCODE"
if [ "$PUSH" = 1 ]; then
  git push origin HEAD || { echo "FAIL: the cut did not push, so the build would refuse the dispatch"; exit 1; }
  echo "pushed plain: $(git log --oneline -1)"
else
  echo "push plain before dispatching, or the build will refuse a tree that does not carry this version"
fi
