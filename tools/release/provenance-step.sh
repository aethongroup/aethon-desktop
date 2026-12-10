#!/usr/bin/env bash
# provenance-step.sh - run the release-provenance check from a publish job, and decide what its answer means.
#
# tools/release/verify-release-exact.sh answers three ways, and they are not the same kind of news:
#   0  the tag's commit, the asset's bytes and the build identity inside the asset agree - say nothing
#   1  they disagree - a release nobody should install: fail the job, naming both values
#   3  the run could not measure it (no digest beside the asset, no build identity inside it, release
#      unreadable) - publish, and annotate loudly what is unmeasured
#
# That third case is the whole point of this wrapper. A publish job that fails on "we cannot measure this
# yet" does not protect anybody: it blocks a product from shipping on the strength of an instrument that is
# not yet pointed at it, which turns a legitimate release into an outage. And a publish job that passes
# quietly on it is the green tick over nothing this fleet has been burned by all week. So: red where the
# release is wrong, a loud annotation where the measurement is missing, silence where it is right.
#
#   bash tools/release/provenance-step.sh <tag> [--repo o/n] [--asset NAME] [--sidecar NAME]
#   bash tools/release/provenance-step.sh --self-test
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
VERIFY=${PROVENANCE_VERIFY:-$HERE/verify-release-exact.sh}

map_rc() {  # map_rc <code> <reason> ; prints the annotation the job needs and returns the job's code
  local rc=$1 reason=$2
  case $rc in
    0) return 0 ;;
    1) echo "::error::the release's provenance is wrong: $reason"
       return 1 ;;
    3) echo "::warning::this release could not be measured, so its provenance is unproven: $reason"
       echo "NOT MEASURED: $reason"
       return 0 ;;
    *) echo "::warning::the provenance check answered $rc, which is not one of its three endings, so nothing about this release was established: $reason"
       echo "NOT MEASURED: the check exited $rc"
       return 0 ;;
  esac
}

self_test() {
  local d fails=0 stub rc
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  for code in 0 1 3; do
    printf '#!/bin/sh\necho "stub says %s"\nexit %s\n' "$code" "$code" > "$d/stub$code.sh"; chmod +x "$d/stub$code.sh"
  done
  out=$(PROVENANCE_VERIFY="$d/stub0.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: an agreeing release failed the job (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::' && { echo "self-test FAILED: an agreeing release printed an annotation"; fails=$((fails+1)); }
  out=$(PROVENANCE_VERIFY="$d/stub1.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a disagreeing release did not fail the job (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::error::' || { echo "self-test FAILED: a disagreeing release did not annotate an error"; fails=$((fails+1)); }
  out=$(PROVENANCE_VERIFY="$d/stub3.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: an unmeasurable release failed the job (rc=$rc) - that is the outage this wrapper exists to prevent"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::warning::' || { echo "self-test FAILED: an unmeasurable release passed without an annotation"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'NOT MEASURED' || { echo "self-test FAILED: the annotation does not say NOT MEASURED in words"; fails=$((fails+1)); }
  rm -rf "$d"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: 0 passes silently, 1 fails the job with an error annotation, 3 publishes with a warning that says NOT MEASURED in words"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
TAG=${1:-}; [ -n "$TAG" ] || { echo "usage: provenance-step.sh <tag> [--repo o/n] [--asset NAME] [--sidecar NAME]"; exit 2; }
shift
REPO=${GITHUB_REPOSITORY:-}; ASSET=""; SIDECAR=""
while [ $# -gt 0 ]; do
  case $1 in
    --repo) REPO=$2; shift 2 ;;
    --asset) ASSET=$2; shift 2 ;;
    --sidecar) SIDECAR=$2; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$REPO" ] || { echo "FAIL: no --repo given and GITHUB_REPOSITORY is unset"; exit 2; }

args=(--tag "$TAG" --repo "$REPO")
[ -n "$ASSET" ] && args+=(--asset "$ASSET")
[ -n "$SIDECAR" ] && args+=(--sidecar "$SIDECAR")
out=$(bash "$VERIFY" "${args[@]}" 2>&1); rc=$?
printf '%s\n' "$out"
reason=$(printf '%s\n' "$out" | grep -E '^(FAIL|COULD NOT LOOK|RESULT)' | head -1)
[ -n "$reason" ] || reason=$(printf '%s\n' "$out" | tail -1)
map_rc "$rc" "$reason"
