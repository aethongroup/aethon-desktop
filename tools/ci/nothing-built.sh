#!/usr/bin/env bash
# A run that ends green with its build skipped is a lie told by the shape of the report.
#
# Measured 2026-12-19: run 50484431720 (PRISM desktop, release event for prism-web-vce948db) concluded
# success with prepare, build and publish all SKIPPED and only resolve having run. Nothing was built, and
# every surface that reads run conclusions - the lane's own watch, the release chain, a person looking at
# the list - read that as "the desktop leg is done". It was not; the leg had not started.
#
# The rule this enforces, in the owner's words: every required job either runs, or is skipped with a
# declared reason this check recognises. Anything else is red. The declarations are deliberately narrow -
# two of them, both of which are facts the run itself writes - so a new skip has to be declared here, in
# the open, rather than being absorbed.
#
#   tools/ci/nothing-built.sh --resolve R --prepare R --build R --publish R --go true|false --publish-requested true|false
#
# Exit: 0 everything required ran, or the skip is one of the declared ones (and it SAYS which).
#       1 a required job skipped with no declared reason.
#       2 usage.
set -uo pipefail

if [ "${1:-}" = "--self-test" ]; then
  fails=0
  run() { # <name> <want rc> <want text> <args...>
    name=$1; want=$2; text=$3; shift 3
    out=$(bash "$0" "$@" 2>&1); rc=$?
    if [ "$rc" = "$want" ] && printf '%s' "$out" | grep -qF "$text"; then echo "ok   $name"
    else echo "FAIL $name: rc=$rc (want $want), out=$(printf '%s' "$out" | tr '\n' ' ' | cut -c1-170)"; fails=$((fails+1)); fi
  }
  run "every job ran: green, and it says so" 0 "every required job ran" \
      --resolve success --prepare success --build success --publish success --go true --publish-requested true
  run "declared skip: the release event is not this product's payload" 0 "NOTHING BUILT" \
      --resolve success --prepare skipped --build skipped --publish skipped --go false --publish-requested false
  run "declared skip: an artifact-only run publishes nothing" 0 "declared skip" \
      --resolve success --prepare success --build success --publish skipped --go true --publish-requested false
  run "undeclared skip: build skipped while resolve said go" 1 "no declared reason" \
      --resolve success --prepare success --build skipped --publish skipped --go true --publish-requested true
  run "undeclared skip: prepare skipped while resolve said go" 1 "no declared reason" \
      --resolve success --prepare skipped --build skipped --publish skipped --go true --publish-requested false
  [ "$fails" = 0 ] || { echo "SELF-TEST FAILED: $fails case(s)"; exit 1; }
  echo "SELF-TEST PASSED: 5 case(s)"
  exit 0
fi

resolve= prepare= build= publish= go= pubreq=
while [ $# -gt 0 ]; do
  case "$1" in
    --resolve) resolve=$2; shift 2 ;;
    --prepare) prepare=$2; shift 2 ;;
    --build) build=$2; shift 2 ;;
    --publish) publish=$2; shift 2 ;;
    --go) go=$2; shift 2 ;;
    --publish-requested) pubreq=$2; shift 2 ;;
    *) echo "usage: nothing-built.sh --resolve R --prepare R --build R --publish R --go true|false --publish-requested true|false" >&2; exit 2 ;;
  esac
done
[ -n "$resolve" ] && [ -n "$prepare" ] && [ -n "$build" ] && [ -n "$publish" ] || { echo "usage: nothing-built.sh --resolve R --prepare R --build R --publish R --go true|false --publish-requested true|false" >&2; exit 2; }
echo "resolve=$resolve prepare=$prepare build=$build publish=$publish go=$go publish-requested=$pubreq"

# A resolve that did not succeed means nothing downstream could run; that is its own red, not a skip.
if [ "$resolve" != "success" ]; then
  echo "FAIL: resolve ended '$resolve', so no job downstream could run and this run proves nothing"
  exit 1
fi

# DECLARED SKIP 1: this run was not for this product. The resolve job writes go=false, and every build job
# skips on it. Named, because a green run that built nothing must say that it built nothing.
if [ "$go" = "false" ]; then
  if [ "$prepare" = "skipped" ] && [ "$build" = "skipped" ] && [ "$publish" = "skipped" ]; then
    echo "NOTHING BUILT: declared skip - resolve said go=false, so this event was not a payload this workflow builds and nothing was prepared, built or published. This run is not a green publish."
    exit 0
  fi
  echo "FAIL: resolve said go=false and yet prepare=$prepare build=$build publish=$publish, so the run disagrees with its own resolve"
  exit 1
fi

# DECLARED SKIP 2: an artifact-only run. The build ran; publishing was not asked for.
if [ "$prepare" = "success" ] && [ "$build" = "success" ] && [ "$publish" = "skipped" ] && [ "$pubreq" != "true" ]; then
  echo "declared skip: this run was asked for artifacts only (publish not requested), so publish skipping is the answer and not a gap"
  exit 0
fi

for pair in "prepare=$prepare" "build=$build" "publish=$publish"; do
  case "${pair#*=}" in
    skipped) echo "FAIL: ${pair%%=*} ended skipped with no declared reason (go=$go publish-requested=$pubreq), so this run proves nothing about it - and a green run that skipped its build is read as a finished release by everything downstream"
             exit 1 ;;
  esac
done
echo "every required job ran: prepare=$prepare build=$build publish=$publish"
exit 0
