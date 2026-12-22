#!/usr/bin/env bash
# generated-tree-rule.sh - is this tree what its generator produces, and can it be asked at all?
#
# tools/ci/generator-current.sh answers 0 (the tree is current), 1 (it is not, paths named) and 3 (the
# generator could not run). Those three are right for the generator and wrong for a push: the rule's
# question is "is this tree what its build produces", and "I could not build it" is not an answer to it.
# pre-push-consistency.sh counts a 3 as could-not-run rather than a failure - its own self-test enforces
# that, and it is the right rule for a check that measured nothing - so a tree that moved while its
# generator could not run passed every rule that was asked.
#
# Measured 2026-12-22: on a machine without cortex/site-src/node_modules the generator dies with
# "ERR_MODULE_NOT_FOUND: Cannot find package 'esbuild'", the rule exits 3, and commit 0dde373f3 moved
# CORTEX's version from 5.162.21 to 5.162.22 without rebuilding the site. Nothing refused it.
#
# So this wraps the generator for the push path: it installs what the generator needs when it is told
# where, and it turns "the tree changed and the generator could not run" into a failure whose message
# says NOT MEASURED, rather than a could-not-run that a push is allowed to carry.
#
#   bash tools/ci/generated-tree-rule.sh cortex/site-src/public --range origin/main..HEAD \
#     --install cortex/site-src --mask-key version.json:source_commit -- \
#     sh -c 'cd cortex/site-src && node build.mjs'
#
#   0  the tree is what its generator produces
#   1  it is not, or it changed and the generator could not run - the message says which
#   3  nothing under the tree changed in the range, so there was nothing to regenerate
set -uo pipefail

tree=${1:-}
[ -n "$tree" ] && shift
range=
install=
mask_specs=()
while [ "$#" -gt 0 ]; do
  case "$1" in
    --range) range=${2:-}; shift 2 ;;
    --install) install=${2:-}; shift 2 ;;
    --mask-key) mask_specs+=("${2:-}"); shift 2 ;;
    --) shift; break ;;
    *) break ;;
  esac
done

if [ -z "$tree" ] || [ -z "$range" ] || [ "$#" -eq 0 ]; then
  echo "COULD-NOT-RUN: usage is generated-tree-rule.sh <tree> --range <range> [--install <dir>] [--mask-key f:k]... -- <generator...>"
  exit 3
fi

changed=$(git diff --name-only "$range" -- "$tree" 2>/dev/null)
rc_git=$?
if [ "$rc_git" -ne 0 ]; then
  echo "COULD-NOT-RUN: git could not list what changed under $tree in $range, so whether it needs regenerating was not measured"
  exit 3
fi
if [ -z "$changed" ]; then
  echo "nothing under $tree changed in $range, so there was nothing to regenerate"
  exit 3
fi
echo "$tree changed in $range: $(printf '%s\n' "$changed" | wc -l | tr -d ' ') file(s), so the generator must run"

# What the generator needs, installed rather than assumed. A rule that reports "not measured" because a
# dependency was never installed is a rule that only works on the machine that installed it by hand.
install_note=
if [ -n "$install" ]; then
  if ! ( cd "$install" && npm ci --no-audit --no-fund > /tmp/generated-tree-npm.log 2>&1 ); then
    install_note="; npm ci in $install failed, and its last line was: $(tail -1 /tmp/generated-tree-npm.log 2>/dev/null | cut -c1-200)"
  fi
fi

mask_args=()
for m in "${mask_specs[@]:-}"; do
  [ -n "$m" ] && mask_args+=(--mask-key "$m")
done

out=$(bash tools/ci/generator-current.sh "$tree" "${mask_args[@]:-}" -- "$@" 2>&1)
rc=$?
printf '%s\n' "$out"

case "$rc" in
  0) exit 0 ;;
  1) exit 1 ;;
  3)
    echo "FAIL: NOT MEASURED - $tree changed in $range and its generator could not run, so whether the tree is what its build produces was never answered. A tree nobody could build is not a tree that passed: install the generator's dependencies and run it, or do not ship the change.$install_note"
    exit 1 ;;
  *)
    echo "FAIL: NOT MEASURED - the generator exited $rc, which is not one of 0/1/3, so the tree was not judged$install_note"
    exit 1 ;;
esac
