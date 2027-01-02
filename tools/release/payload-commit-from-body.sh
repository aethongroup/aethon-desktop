#!/usr/bin/env bash
# Which commit a payload release was packed from, read from the release body.
#
# WHY THIS IS ITS OWN FILE. Two writers publish a payload and they say it in two different sentences:
#   tools/release/payload-release.mjs        "Built from <40 hex>."
#   tools/release/publish-web-release.mjs    "provenance: published from commit <40 hex>"
# The APK legs' preflight read only the first, so on 2027-01-01 the LUCID Android build refused a payload that
# named its commit perfectly well in the second - run 53151612864, step "The payload was packed from this tree,
# or this stops here in one line". A check that greps one writer's prose is a check that fails the day the other
# writer is used, and the failure reads as "the payload names no commit", which is not true.
#
# So the prose is parsed in one place, both writers are named explicitly, and the answer is a bare sha on stdout.
# A body that names a commit twice with different values is refused rather than guessed at.
#
# usage: payload-provenance.sh < body.txt        prints the commit, exit 0; or a refusal on stderr, exit 1
#        payload-provenance.sh --self-test       four cases, none of them needing the network
set -uo pipefail

parse() {
  local body
  body=$(cat)
  local found
  found=$(printf '%s\n' "$body" | grep -oE '(Built from [0-9a-f]{40}|published from commit [0-9a-f]{40})' \
    | grep -oE '[0-9a-f]{40}' | sort -u)
  local n
  n=$(printf '%s' "$found" | grep -c . || true)
  if [ "$n" = "0" ]; then
    echo "REFUSED: this body names no commit - neither \"Built from <40 hex>\" (payload-release.mjs) nor \"provenance: published from commit <40 hex>\" (publish-web-release.mjs) is in it, so which tree it was packed from is unknown" >&2
    return 1
  fi
  if [ "$n" != "1" ]; then
    echo "REFUSED: this body names $n different commits ($(printf '%s' "$found" | tr '\n' ' ')), so which tree it was packed from is not one answer" >&2
    return 1
  fi
  printf '%s\n' "$found"
  return 0
}

selftest() {
  local bad=0 got
  # 1. payload-release.mjs's sentence
  got=$(printf 'LUCID payload 1.10.188: notes\n\nBuilt from 4f19%s.\n' "$(printf 'a%.0s' $(seq 36))" | parse)
  if [ "$got" = "4f19$(printf 'a%.0s' $(seq 36))" ]; then echo "PASS a payload-release body is read"; else echo "FAIL a payload-release body: got '$got'"; bad=$((bad+1)); fi  # empty-read-ok: a self-test fixture whose expected value is the literal it was written to expect, so an empty answer fails the case
  # 2. publish-web-release.mjs's sentence - the one the LUCID payload actually carries
  got=$(printf 'Payload for lucid 1.10.188.\n\nprovenance: published from commit cf32ecbcdbae654b2013b32d3c71b6a97928242d; the payload holds the tree at cf32ecbcdbae654b2013b32d3c71b6a97928242d\n' | parse)
  if [ "$got" = "cf32ecbcdbae654b2013b32d3c71b6a97928242d" ]; then echo "PASS a publish-web-release body is read"; else echo "FAIL a publish-web-release body: got '$got'"; bad=$((bad+1)); fi
  # 3. prose that names no commit
  if printf 'Built from zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz.\n' | parse >/dev/null 2>&1; then echo "FAIL a non-hex commit was accepted"; bad=$((bad+1)); else echo "PASS a body whose commit is not forty hex characters is refused"; fi
  # 4. two different commits named in one body is not one answer
  if printf 'Built from 4f19%s.\nprovenance: published from commit cf32ecbcdbae654b2013b32d3c71b6a97928242d\n' "$(printf 'a%.0s' $(seq 36))" | parse >/dev/null 2>&1; then echo "FAIL a body naming two commits was accepted"; bad=$((bad+1)); else echo "PASS a body naming two different commits is refused"; fi
  if [ "$bad" -gt 0 ]; then echo "payload-commit-from-body self-test: $bad case(s) failed"; return 1; fi
  echo "payload-commit-from-body self-test: 4 cases behaved"
  return 0
}

if [ "${1:-}" = "--self-test" ]; then selftest; exit $?; fi
parse
