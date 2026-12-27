#!/usr/bin/env bash
# CAN THIS HARNESS DIFF CHANGE THE BYTES OF A PACKAGE?
#
# Adoption asks whether a draft this publisher left behind is safe to keep instead of rebuilding. The two
# facts that say WHICH APP it is - payload tag and source commit - are matched first. This script answers the
# third question, about the harness commit: between the commit that built the draft and the commit building
# now, did anything change that could change what the installer contains?
#
# MEASURED 2026-12-27, and it is why this is not a flag. The harness commit that moved between LUCID's two
# attempts was the one carrying the unblock step - the very thing the owner had asked for that evening. A
# publisher that adopted on "payload and source match" alone would have published a Windows installer built
# before that step existed and printed "adopted", which is a green that is a lie in the shape of a saving.
#
# THE RULE IS BUILD-TIME VERSUS PUBLISH-TIME, NOT "PACKAGING" AS ONE LUMP.
#
# A publish-time path runs AFTER the artifacts exist: the publisher workflow, the unblock step, the gate, the
# pointer assertion, docs and tests. A harness commit that only touched those cannot have changed a byte of a
# platform already on the draft, so adopting it is correct rather than a shortcut - which is exactly tonight's
# case, where the only change that mattered was the unblock step being added to the publisher.
#
# A build-time path runs BEFORE the artifact exists: the product trees, the build workflows, the shell, the
# packaging scripts, the installer templates, signing, stamping, package manifests, icons and fonts. Any one of
# those refuses and the platform is rebuilt.
#
# A PATH NOBODY CLASSIFIED IS A BUILD-TIME PATH. The default has to be the one that cannot publish a fix away.
#
#   harness-diff-can-change-bytes.sh <old-commit> <new-commit>   -> exit 0 safe, 1 packaging, 3 could-not-run
#   harness-diff-can-change-bytes.sh --self-test
#
# Fixtures: DIFF_CMD prints the changed paths, one per line.
set -uo pipefail

# PUBLISH-TIME. Each pattern is a path that cannot change the bytes of an artifact that already exists.
PUBLISH_TIME_RE='^([^/]*\.md|docs/.*|.*\.md)$|^tools/ci/.*$|^tools/release/(unblock\.mjs|unblock-gate\.sh|publish-gate\.sh|assert-tag-is-free\.sh|latest-pointer-assert\.sh|harness-diff-can-change-bytes\.sh)$|^tools/release/[^/]*\.test\.(mjs|js|py|sh)$|^\.github/workflows/[a-z0-9-]*-desktop-release\.yml$|^\.github/workflows/lucid-desktop-release\.yml$'
# Everything else is build-time. Written as a comment rather than a pattern so a reader can check the claim:
# product trees (lucid-desk-src/, sentrix-desk-src/, ...), *-build-*.yml, desktop-release.yml itself (its legs
# build), tools/desktop/**, tools/release/build-*, make-*, package.json, electron-builder configs, icons, fonts.

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); F=0; PASSED=0
  ok() { echo "PASS self-test: $*"; PASSED=$((PASSED+1)); }
  bad() { echo "SELF-TEST FAIL: $*"; F=$((F+1)); }
  run() { printf '%s\n' "$1" > "$T/diff.txt"; DIFF_CMD="cat $T/diff.txt" bash "$0" aaaa bbbb 2>&1; }
  out=$(run 'tools/release/gate-lessons.md'); rc=$?
  [ "$rc" = 0 ] && ok "a documentation-only diff is safe to adopt across" || bad "docs wanted 0, got $rc: $out"
  out=$(run 'tools/release/unblock-gate.sh'); rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'PUBLISH-TIME ONLY'; then
    ok "the unblock gate is publish-time: it runs after the artifacts exist and cannot move a byte"
  else bad "unblock-gate.sh wanted 0 publish-time, got $rc: $out"; fi
  out=$(run 'tools/release/unblock.mjs'); rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'PUBLISH-TIME ONLY'; then
    ok "the unblock step changing is publish-time, so a platform built before it can be adopted - tonight's case"
  else bad "unblock.mjs wanted 0 publish-time, got $rc: $out"; fi
  out=$(run '.github/workflows/lucid-desktop-release.yml'); rc=$?
  [ "$rc" = 0 ] && ok "the publisher workflow changing is publish-time" || bad "publisher workflow wanted 0, got $rc: $out"
  out=$(run '.github/workflows/lucid-build-win.yml'); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'lucid-build-win.yml'; then
    ok "a build workflow changing is build-time, and the path is named"
  else bad "build workflow wanted 1 naming it, got $rc: $out"; fi
  out=$(run 'lucid-desk-src/app/main.js'); rc=$?
  [ "$rc" = 1 ] && ok "a product tree change is build-time" || bad "product tree wanted 1, got $rc: $out"
  out=$(run 'lucid-desk-src/package.json'); rc=$?
  [ "$rc" = 1 ] && ok "a package manifest refuses" || bad "package.json wanted 1, got $rc: $out"
  out=$(run ''); rc=$?
  [ "$rc" = 0 ] && ok "an empty diff (same harness) is safe" || bad "empty diff wanted 0, got $rc: $out"
  out=$(printf 'x\n' > "$T/bad.txt"; DIFF_CMD="exit 2" bash "$0" aaaa bbbb 2>&1); rc=$?
  [ "$rc" = 3 ] && ok "a diff that could not be read answers 3, not a verdict" || bad "unreadable diff wanted 3, got $rc: $out"
  # PRODUCT SCOPE, both ways: another product's workflow cannot reach this one's artifact, its own tree can.
  run_p() { printf '%s\n' "$1" > "$T/diff.txt"; DIFF_CMD="cat $T/diff.txt" bash "$0" aaaa bbbb --product lucid 2>&1; }
  out=$(run_p '.github/workflows/alhayat-room-android-frames.yml'); rc=$?
  [ "$rc" = 0 ] && ok "another product's workflow is out of scope, so it cannot block adoption" || bad "alhayat workflow in lucid scope wanted 0, got $rc: $out"
  out=$(run_p 'lucid-desk-src/package.json'); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'lucid-desk-src/package.json' && printf '%s' "$out" | grep -q 'scope: lucid'; then
    ok "the product's own tree refuses, and the sentence names it and the scope"
  else bad "lucid tree wanted 1 naming it, got $rc: $out"; fi
  out=$(run_p 'tools/desktop/shell/main.js'); rc=$?
  [ "$rc" = 1 ] && ok "the shared shell refuses for any product" || bad "shared shell wanted 1, got $rc: $out"
  # COUNTED, NOT REMEMBERED. The total used to be the string "11 cases", so adding a case above left the
  # self-test reporting coverage it no longer had.
  if [ "$F" = 0 ]; then echo "selftest passed: $PASSED cases"; exit 0; fi
  echo "selftest FAILED: $F case(s)"; exit 1
fi

PRODUCT=""
ARGS=()
while [ $# -gt 0 ]; do case "$1" in
  --product) PRODUCT=${2:-}; shift 2 ;;
  *) ARGS+=("$1"); shift ;;
esac; done
OLD=${ARGS[0]:-}; NEW=${ARGS[1]:-}
[ -n "$OLD" ] && [ -n "$NEW" ] || { echo "usage: harness-diff-can-change-bytes.sh <old> <new> [--product slug] | --self-test"; exit 3; }

if [ -n "${DIFF_CMD:-}" ]; then
  changed=$($DIFF_CMD) || { echo "COULD-NOT-RUN: the diff between $OLD and $NEW could not be read, so whether adopting is safe was not measured"; exit 3; }
elif [ "$OLD" = "$NEW" ]; then
  changed=""
else
  git cat-file -e "$OLD^{commit}" 2>/dev/null || { echo "COULD-NOT-RUN: $OLD is not a commit in this checkout, so the diff was not read"; exit 3; }
  git cat-file -e "$NEW^{commit}" 2>/dev/null || { echo "COULD-NOT-RUN: $NEW is not a commit in this checkout, so the diff was not read"; exit 3; }
  changed=$(git diff --name-only "$OLD" "$NEW" 2>/dev/null) || { echo "COULD-NOT-RUN: git diff $OLD $NEW failed, so the diff was not read"; exit 3; }
fi

[ -z "$changed" ] && { echo "SAFE: the harness commits are the same, so nothing about the packaging moved"; exit 0; }

# PRODUCT SCOPE. A refusal that names another product's workflow teaches the reader to ignore the guard -
# measured 2026-12-27 on lucid-desktop-v1.10.178, where the repository-wide list was 283 build-time paths and
# 258 of them could not have changed a LUCID byte. With --product the verdict is asked of the paths that can
# actually reach this product's artifact: its own trees, its own workflows, the shared publisher workflow and
# the shared shell. Both counts are printed, because the gap between them is this repository's contention and
# it is worth seeing rather than hiding.
if [ -n "$PRODUCT" ]; then
  SCOPE_RE="(^|/)${PRODUCT}[-_][^/]*/|^\\.github/workflows/${PRODUCT}[-_][^/]*\\.yml$|^\\.github/workflows/desktop-release\\.yml$|^tools/desktop/|^tools/release/(build|make|desk-|unblock)"
  all_build=$(printf '%s\n' "$changed" | grep -vE "$PUBLISH_TIME_RE" || true)
  build=$(printf '%s\n' "$all_build" | grep -E "$SCOPE_RE" || true)
  echo "scope: $PRODUCT - $(printf '%s\n' "$all_build" | grep -c . || true) build-time path(s) repository-wide, $(printf '%s\n' "$build" | grep -c . || true) that can reach this product's artifact"
else
  build=$(printf '%s\n' "$changed" | grep -vE "$PUBLISH_TIME_RE" || true)
fi
if [ -n "$build" ]; then
  echo "BUILD-TIME: adopting would keep bytes built before these paths changed, so this platform must be rebuilt:"
  printf '%s\n' "$build" | sed 's/^/  /'
  exit 1
fi
echo "PUBLISH-TIME ONLY: every changed path runs after the artifact exists, so the bytes cannot have moved:"
printf '%s\n' "$changed" | sed 's/^/  /'
exit 0
