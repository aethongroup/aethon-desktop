#!/usr/bin/env bash
# The backward-deploy guard's five meanings, planted. Exit 5 (SUPERSEDED) is only ever exercised by luck in
# production - it needs a later generation of a different commit to publish while an earlier run is still
# working - so it is exercised here, together with the two cases that must still refuse.
#
#   bash tools/release/refuse-backwards-deploy.selftest.sh
#
# Exit 0 all cases pass, 1 a case disagreed, 3 no temp dir or no git.
set -uo pipefail
G=$(cd "$(dirname "$0")" && pwd)/refuse-backwards-deploy.mjs
command -v git >/dev/null || { echo "COULD-NOT-RUN: git is not on PATH, so descendancy cannot be planted"; exit 3; }
W=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
trap 'rm -rf "$W"' EXIT
mkdir -p "$W/repo"; cd "$W/repo" || exit 3
git init -q .; git config user.email t@t; git config user.name t
echo a > f; git add f; git commit -qm A; A=$(git rev-parse HEAD)
echo b >> f; git commit -qam B; B=$(git rev-parse HEAD)
git checkout -q -b side "$A"; echo c > g; git add g; git commit -qm C; C=$(git rev-parse HEAD)
git checkout -q - 2>/dev/null || true
mkdir -p "$W/incA" "$W/incB"
printf '{"generated":"2026-12-19T12:01:45.576Z","commit":"%s"}\n' "$A" > "$W/incA/build.json"
printf '{"generated":"2026-12-19T12:01:45.576Z","commit":"%s"}\n' "$B" > "$W/incB/build.json"
printf '{"generated":"2026-12-19T12:04:01.461Z","commit":"%s"}\n' "$A" > "$W/liveA.json"
printf '{"generated":"2026-12-19T12:04:01.461Z","commit":"%s"}\n' "$B" > "$W/liveB.json"
printf '{"generated":"2026-12-19T12:04:01.461Z","commit":"%s"}\n' "$C" > "$W/liveC.json"
printf '{"generated":"2026-12-19T12:04:01.461Z","commit":"deadbeefdeadbeefdeadbeefdeadbeefdeadbeef"}\n' > "$W/liveX.json"
fails=0
case_run() { # <name> <incoming dir> <live json> <want rc> <want text>
  out=$(node "$G" "$2" --live "$3" 2>&1); rc=$?
  if [ "$rc" = "$4" ] && printf '%s' "$out" | grep -qF "$5"; then echo "ok   $1"
  else echo "FAIL $1: rc=$rc (want $4), out=$(printf '%s' "$out" | tr '\n' ' ' | cut -c1-200)"; fails=$((fails+1)); fi
}
case_run "a later generation of a descendant commit is SUPERSEDED, not a failure" "$W/incA" "$W/liveB.json" 5 "SUPERSEDED"
case_run "a live commit that is NOT a descendant still refuses"                     "$W/incB" "$W/liveC.json" 1 "REFUSING TO DEPLOY"
case_run "a live commit this clone does not have refuses rather than assuming"      "$W/incA" "$W/liveX.json" 1 "REFUSING TO DEPLOY"
case_run "the same commit is still ALREADY COVERED"                                 "$W/incA" "$W/liveA.json" 4 "ALREADY COVERED"
# THE CASE THAT GOT THROUGH ON 2026-12-22, planted: a run that sat in the queue generates its tree LATE from
# an OLD commit, so its stamp is the newest on the site and the tree under it is the oldest. Run 51044818773
# did exactly this over 919d94520 and took the orbit digest alias off the site for a quarter of an hour.
# Ordered by stamps this is "newer, allow"; ordered by commits it is a deploy going backwards.
mkdir -p "$W/incA-late"
printf '{"generated":"2026-12-19T12:09:59.000Z","commit":"%s"}\n' "$A" > "$W/incA-late/build.json"
case_run "a stale run whose stamp is NEWER than live still cannot deploy an older tree" "$W/incA-late" "$W/liveB.json" 5 "SUPERSEDED"
[ "$fails" = 0 ] || { echo "SELF-TEST FAILED: $fails case(s)"; exit 1; }
echo "SELF-TEST PASSED: 5 case(s)"
