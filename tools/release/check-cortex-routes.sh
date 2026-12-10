#!/usr/bin/env bash
# What the download route says about a CORTEX desktop release, read after it is published.
#
# Why this is not inside one platform's job: /version/cortex/<os> is what an installed CORTEX asks to
# find its update, and a release is only really out when all three answer for it. This reads the route,
# not the release page, because those two disagreed once already today (the feed described the previous
# file while the door served the new one).
#
# Usage: check-cortex-routes.sh <tag> <version> [allow_missing]
#
# The missing-platform case is checked too, and it is the point of the whole note: when the release goes
# out without macOS, the mac route must NOT report this version - the note says a Mac user stays on the
# previous one, and this is what makes that sentence a fact rather than a promise.
set -euo pipefail
TAG="${1:-}"; VERSION="${2:-}"; ALLOW="${3:-}"
test -n "$TAG" -a -n "$VERSION" || { echo "FAIL: usage: check-cortex-routes.sh <tag> <version> [allow_missing]"; exit 1; }
# No default host: the caller names the route it wants read. Falling back to the live Worker would make a
# check aimed at a fixture, or called with the variable forgotten, quietly measure production.
H="${ROUTE_HOST:-}"
test -n "$H" || { echo "FAIL: ROUTE_HOST is not set. The caller names the route host; there is no default, so nothing is read from production by accident."; exit 1; }
# The route caches its release list for 600s, so a fresh publish is not on it the second it happens.
# Poll rather than call the first stale answer a failure; a bound, not a guarantee.
TRIES="${ROUTE_TRIES:-20}"; SLEEP="${ROUTE_SLEEP:-30}"

read_route() {  # os -> the route's JSON on stdout, empty when it does not answer
  curl -fsS -m 20 "$H/version/cortex/$1" 2>/dev/null || true
}

# Windows publishes one tag per build, so its route says "<version>-r<N>" on cortex-desktop-v<version>-r<N>.
# WIN_TAG is the exact tag the gate verified; an older -r build of the same version is not accepted.
WIN_TAG="${WIN_TAG:-}"
test -n "$WIN_TAG" || { echo "FAIL: WIN_TAG is required: the route check has to know which Windows build the gate verified"; exit 1; }
WIN_VERSION="$VERSION-r${WIN_TAG##*-r}"
fail=0
for os in windows linux mac; do
  want_v="$VERSION"; want_t="$TAG"
  [ "$os" = windows ] && { want_v="$WIN_VERSION"; want_t="$WIN_TAG"; }
  expect="present"
  [ "$os" = "$ALLOW" ] && expect="absent"
  got=""; ok=0
  for i in $(seq 1 "$TRIES"); do
    got=$(read_route "$os")
    v=$(echo "$got" | jq -r '.version // empty' 2>/dev/null || true)
    t=$(echo "$got" | jq -r '.tag // empty' 2>/dev/null || true)
    f=$(echo "$got" | jq -r '.file // empty' 2>/dev/null || true)
    if [ "$expect" = "present" ]; then
      if [ "$v" = "$want_v" ] && [ "$t" = "$want_t" ] && [ -n "$f" ]; then ok=1; break; fi
      echo "$os check $i: $H/version/cortex/$os -> ${v:-<no answer>} ${t:-} ${f:-}"
    else
      # Absent: settled as soon as the route answers something that is not this version.
      if [ -n "$v" ] && [ "$v" != "$VERSION" ]; then ok=1; break; fi
      echo "$os check $i: $H/version/cortex/$os -> ${v:-<no answer>} ${t:-} ${f:-}"
    fi
    [ "$i" -lt "$TRIES" ] && sleep "$SLEEP"
  done
  if [ "$expect" = "present" ]; then
    if [ "$ok" = 1 ]; then
      echo "PASS: /version/cortex/$os hands out $f for $want_v ($want_t)"
    else
      echo "FAIL: /version/cortex/$os never reported $want_v on $want_t; last answer was ${v:-<none>} ${t:-} ${f:-}"
      fail=1
    fi
  else
    if [ "$ok" = 1 ]; then
      echo "PASS: /version/cortex/$os reports $v, not $VERSION - which is what the note says a $os user gets"
    else
      echo "FAIL: allow_missing=$ALLOW, so the note says a $os user stays on the previous version, but /version/cortex/$os reports ${v:-<no answer>} for ${t:-<no tag>}. Either the build did publish or the route is serving a draft that cannot be served."
      fail=1
    fi
  fi
done
[ "$fail" = 0 ] || { echo "FAIL: the routes do not agree with what was published"; exit 1; }
echo "all three routes agree with $TAG"
