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

# --self-test: the verdicts below, reached against a stub curl and gh. Nothing is read from a route.
if [ "${1:-}" = "--self-test" ]; then
  me="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; mkdir -p "$T/bin"; bad=0
  cat > "$T/bin/curl" <<'STUB'
#!/usr/bin/env bash
for a in "$@"; do last=$a; done
cat "$STUBDIR/${last##*/}.json"
STUB
  cat > "$T/bin/gh" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$STUBDIR/gh.log"
case "$*" in *"--json isDraft"*) if grep -q -- '--draft=true' "$STUBDIR/gh.log"; then echo true; else echo false; fi;; esac
exit 0
STUB
  chmod +x "$T/bin/curl" "$T/bin/gh"
  # ST is the tag the route serves, VT the tag the gate verified. They differ in the case below.
  ST=cortex-desktop-v9.9.9-r4; VT=cortex-desktop-v9.9.9-r4
  scenw() { # scenw <windows tag the route serves> <linux version>
    : > "$T/gh.log"
    # The version field carries no rebuild suffix, because derive-downloads.mjs versionOf() strips it on
    # purpose: the feed is what an app compares, and a route saying "9.9.9" and a feed row saying
    # "9.9.9-r4" are two answers to one question. The build lives in the tag.
    printf '{"version":"9.9.9","tag":"%s","file":"w.exe"}' "$1" > "$T/windows.json"
    printf '{"version":"%s","tag":"cortex-desktop-v9.9.9","file":"l.AppImage"}' "$2" > "$T/linux.json"
    printf '{"version":"9.9.8","tag":"cortex-desktop-v9.9.8","file":"m.dmg"}' > "$T/mac.json"
  }
  scen() { scenw "$ST" "$1"; }
  # FEED_REBUILD_SUSPENDED=0 here so every case below exercises the dispatch it was written for; the suspend
  # has its own case at the foot of this block, and it overrides the value through `env`.
  go() { STUBDIR="$T" PATH="$T/bin:$PATH" ROUTE_HOST=https://route.invalid ROUTE_TRIES=2 ROUTE_SLEEP=0 WIN_TAG="$VT" FEED_REBUILD_SUSPENDED=0 "$@" bash "$me" cortex-desktop-v9.9.9 9.9.9 mac 2>&1; }
  scen 9.9.9
  out=$(go env REDRAFT_ON_FAIL=true) && rc=0 || rc=$?
  if [ "$rc" = 0 ] && grep -q 'all three routes agree' <<<"$out" && ! grep -q -- '--draft=true' "$T/gh.log"; then echo "self-test ok: routes that agree pass, and the release is left public"
  else bad=$((bad+1)); echo "self-test FAIL: agreeing routes (exit $rc): $out"; fi
  # The version alone is not enough: an older rebuild of the same version is not the build the gate
  # verified, so a windows route on -r3 must fail even though it reports 9.9.9.
  ST=cortex-desktop-v9.9.9-r3; scen 9.9.9
  out=$(go env REDRAFT_ON_FAIL=) && rc=0 || rc=$?
  if [ "$rc" = 1 ] && grep -q 'FAIL: /version/cortex/windows never reported 9.9.9 on cortex-desktop-v9.9.9-r4' <<<"$out" && ! grep -q 'FAIL: /version/cortex/linux' <<<"$out"; then
    echo "self-test ok: an older rebuild of the same version on the windows route fails and names the tag the gate verified"
  else bad=$((bad+1)); echo "self-test FAIL: older windows rebuild not handled (exit $rc): $out"; fi
  ST=cortex-desktop-v9.9.9-r4
  scen 9.9.8
  out=$(go env REDRAFT_ON_FAIL=true) && rc=0 || rc=$?
  if [ "$rc" = 1 ] && grep -q 'FAIL: /version/cortex/linux never reported 9.9.9' <<<"$out" && grep -q 'last answer was 9.9.8' <<<"$out" && ! grep -q 'FAIL: /version/cortex/windows' <<<"$out" \
     && grep -q 'release edit cortex-desktop-v9.9.9 .*--draft=true' "$T/gh.log" && grep -q 'set back to draft' <<<"$out" \
     && grep -q 'workflow run dl-worker-deploy.yml' "$T/gh.log" && grep -q 'router deploy requested' <<<"$out" \
     && grep -q 'workflow run downloads-page.yml' "$T/gh.log" && grep -q 'publisher requested' <<<"$out"; then
    echo "self-test ok: a linux route that never moves fails naming linux and both versions, and the release goes back to draft"
  else bad=$((bad+1)); echo "self-test FAIL: stale linux route not handled for its reason (exit $rc): $out"; fi
  scen 9.9.8
  out=$(go env REDRAFT_ON_FAIL=) && rc=0 || rc=$?
  if [ "$rc" = 1 ] && ! grep -q -- '--draft=true' "$T/gh.log" && ! grep -q 'dl-worker-deploy' "$T/gh.log" && ! grep -q 'downloads-page' "$T/gh.log" && grep -q 'was already public before this run' <<<"$out"; then
    echo "self-test ok: a release this run did not undraft is never pulled back, and the output says why"
  else bad=$((bad+1)); echo "self-test FAIL: redraft condition (exit $rc): $out"; fi
  # THE SUSPEND IS A BEHAVIOUR NOW, SO IT GETS A CASE: a suspended run must not ask the publisher at all,
  # and must say why in its own output rather than looking like a publisher that was never reached.
  # The scenario that reaches the publisher is the stale-linux one with REDRAFT_ON_FAIL: that is the run in
  # which the release is pulled back, so the block that asks downloads-page.yml is the one being suppressed.
  scen 9.9.8
  out=$(go env REDRAFT_ON_FAIL=true FEED_REBUILD_SUSPENDED=1) && rc=0 || rc=$?
  if ! grep -q 'workflow run downloads-page.yml' "$T/gh.log" && grep -q 'SUSPENDED: not asking downloads-page.yml' <<<"$out"; then
    echo "self-test ok: while rebuilds are suspended the publisher is not asked, and the line says why"
  else bad=$((bad+1)); echo "self-test FAIL: a suspended run still asked the publisher (exit $rc): $out"; fi
  [ "$bad" = 0 ] && echo "PASS self-test" || echo "FAIL self-test: $bad case(s)"
  exit "$bad"
fi
TAG="${1:-}"; VERSION="${2:-}"; ALLOW="${3:-}"
test -n "$TAG" -a -n "$VERSION" || { echo "FAIL: usage: check-cortex-routes.sh <tag> <version> [allow_missing]"; exit 1; }
# No default host: the caller names the route it wants read. Falling back to the live Worker would make a
# check aimed at a fixture, or called with the variable forgotten, quietly measure production.
H="${ROUTE_HOST:?FAIL: ROUTE_HOST is not set. The caller names the route host; there is no default, so nothing is read from production by accident.}"
# The route's document lagged a publish by about 40 minutes on 2026-12-14 (5.87.3: the Linux row moved
# roughly 40 minutes after the release, and the first window here, 10 minutes, called that a failure).
# 120 x 30s is 60 minutes: longer than the lag seen, a bound and not a guarantee.
TRIES="${ROUTE_TRIES:-120}"; SLEEP="${ROUTE_SLEEP:-30}"
# Set by the workflow to true only when the gate undrafted this tag in this run. On timeout the release goes
# back to draft, so a release the feed cannot hand out is not left public. A release that was public before
# this run is never pulled back by it.
REDRAFT="${REDRAFT_ON_FAIL:-}"

read_route() {  # os -> the route's JSON on stdout, empty when it does not answer
  curl -fsS -m 20 "$H/version/cortex/$1" 2>/dev/null || true
}

# Windows publishes one tag per build, so its route says "<version>-r<N>" on cortex-desktop-v<version>-r<N>.
# WIN_TAG is the exact tag the gate verified; an older -r build of the same version is not accepted.
WIN_TAG="${WIN_TAG:-}"
test -n "$WIN_TAG" || { echo "FAIL: WIN_TAG is required: the route check has to know which Windows build the gate verified"; exit 1; }
# The route's version field carries no rebuild suffix. derive-downloads.mjs versionOf() strips "-r<N>" on
# purpose, because the feed is the document an app compares its own version against, and the build number
# belongs in the tag. This check required "<version>-r<N>" in the version field until 2026-12-15, which the
# route has never served since the feed began stripping it: run 49471694278 polled the windows route 119
# times over its full bound and the job hit its 60-minute timeout, so a release whose gate was fine read as
# a cancelled run. The strictness that mattered is kept - the tag must be the exact build the gate verified,
# so an older -r build of the same version still fails.
WIN_VERSION="$VERSION"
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
if [ "$fail" != 0 ]; then
  echo "FAIL: the routes do not agree with what was published (polled up to $TRIES x ${SLEEP}s per platform)"
  if [ "$REDRAFT" = true ]; then
    gh release edit "$TAG" --draft=true >/dev/null && [ "$(gh release view "$TAG" --json isDraft --jq .isDraft)" = true ] \
      && echo "$TAG was set back to draft: the feed cannot hand out what the release page offers" \
      || echo "FAIL: could not set $TAG back to draft; it is still public and the feed disagrees with it"
    # A pull must ask for the router deploy in the same operation. The router's static /latest rules name a tag
    # on purpose (so the edge answers without a Worker invocation, which is the meter) and they follow the feed
    # only when the router deploy runs. On 2026-12-14 a pulled release stayed named by /latest for about 18-20
    # minutes because nobody asked. The request is made here, where the pull is made, not left to memory.
    if gh workflow run dl-worker-deploy.yml >/dev/null 2>&1; then
      echo "router deploy requested: dl-worker-deploy.yml, so the static /latest rules stop naming $TAG"
    else
      echo "FAIL: the pull could not request the router deploy (dl-worker-deploy.yml); the static /latest rules may keep naming $TAG until someone runs it"
    fi
    # And the publisher, for the same reason one layer up. The feed is what /version and the rules resolve from, and it
    # only changes when downloads-page.yml runs. A pull that leaves the feed naming the pulled tag leaves every /latest
    # for that product 302ing at an asset a draft no longer serves - a 404 for every platform - until something else
    # regenerates it. feed-freshness deliberately waits 45 minutes before treating that as a fault, so waiting for it is
    # waiting for a window that exists to avoid noise, not to fix this. Measured 2026-12-14: ORION and Al-Hayat 404'd on
    # every platform from the pull until the publisher was run by hand.
    if [ "${FEED_REBUILD_SUSPENDED:-1}" = "1" ]; then
      echo "SUSPENDED: not asking downloads-page.yml for a rebuild - every ask is an arrival in one concurrency group and a third arrival cancels the pending generation, so the scheduled generation is the only writer until the one-writer mark lands (tools/release/feed-dirty.sh). Delete this block to restore."
    elif gh workflow run downloads-page.yml >/dev/null 2>&1; then
      echo "publisher requested: downloads-page.yml, so the feed stops naming $TAG"
    else
      echo "FAIL: the pull could not request the publisher (downloads-page.yml); the feed may keep naming $TAG and every download for it may answer 404"
    fi
  else
    echo "$TAG was already public before this run, so this run does not pull it back"
  fi
  exit 1
fi
echo "all three routes agree with $TAG"
