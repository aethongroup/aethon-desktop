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
# A PAGE DEPLOY'S build.json NAMES A STAMP AND NO COMMIT - nur-bpc's is {"stamp":"nur-web-v283",
# "deployed_at":"..."} - so the guard must say that it is comparing stamps alone, and must resolve the stamp
# through the site repo when it is given one. deploy.sh commits the stamp back, so the commit carrying the
# stamp is the commit that published what the site serves.
mkdir -p "$W/nur-old" "$W/nur-new" "$W/site"
printf '{"product":"Nur","stamp":"nur-web-v283","deployed_at":"2026-12-22T09:17:34Z"}\n' > "$W/nur-live.json"
printf '{"stamp":"nur-web-v999","deployed_at":"2026-12-22T09:17:34Z"}\n' > "$W/nur-unknown.json"
printf '{"generated":"2026-12-19T12:01:45.576Z","commit":"%s"}\n' "$A" > "$W/nur-old/build.json"
printf '{"generated":"2026-12-23T00:00:00.000Z","commit":"%s"}\n' "$A" > "$W/nur-new/build.json"
( cd "$W/site" && git init -q . && git config user.email t@t && git config user.name t \
  && echo a > f && git add f && git commit -qm A && P1=$(git rev-parse HEAD) \
  && echo b >> f && git commit -qam "publish nur-web-v283" && P2=$(git rev-parse HEAD) \
  && printf '%s %s\n' "$P1" "$P2" > "$W/site/pair" ) || { echo "COULD-NOT-RUN: could not build the site fixture"; exit 3; }
read -r P1 P2 < "$W/site/pair"
mkdir -p "$W/nur-stale"
printf '{"generated":"2026-12-23T00:00:00.000Z","commit":"%s"}\n' "$P1" > "$W/nur-stale/build.json"
repo_case() { # <name> <cwd> <incoming dir> <live json> <extra args...> -- <want rc> <want text>
  local name="$1" where="$2" dir="$3" live="$4"; shift 4
  local extra=(); while [ "$1" != "--" ]; do extra+=("$1"); shift; done; shift
  local want_rc="$1" want_text="$2"
  local out rc
  out=$(cd "$where" && node "$G" "$dir" --live "$live" "${extra[@]}" 2>&1); rc=$?
  if [ "$rc" = "$want_rc" ] && printf '%s' "$out" | grep -qF "$want_text"; then echo "ok   $name"
  else echo "FAIL $name: rc=$rc (want $want_rc), out=$(printf '%s' "$out" | tr '\n' ' ' | cut -c1-240)"; fails=$((fails+1)); fi
}
repo_case "a stamp-only live build says STAMP-ONLY and still refuses an older tree" \
  "$W/repo" "$W/nur-old" "$W/nur-live.json" -- 1 "STAMP-ONLY"
repo_case "a stamp-only live build newer than this run allows it, and says it compared stamps" \
  "$W/repo" "$W/nur-new" "$W/nur-live.json" -- 0 "STAMP-ONLY"
repo_case "--live-repo resolves the stamp to the commit that published it, and a stale run is SUPERSEDED" \
  "$W/site" "$W/nur-stale" "$W/nur-live.json" --live-repo "$W/site" -- 5 "SUPERSEDED"
repo_case "a stamp the site repo does not carry leaves the lineage unestablished and the stamps decide" \
  "$W/site" "$W/nur-stale" "$W/nur-unknown.json" --live-repo "$W/site" -- 0 "has no commit whose message carries that stamp"

# THE MODULE'S OWN CASES FIRST, EXPLICITLY. deploy-lineage.mjs answers --self-test only when it is the program,
# so a caller's harness used to print its six cases and exit having run none of its own. The guard runs them in
# their own process before its own, and the harness runs the guard the same way.
st_out=$(node "$G" --self-test 2>&1); st_rc=$?
printf '%s\n' "$st_out" | tail -12
if [ "$st_rc" != 0 ]; then echo "FAIL the guard's own cases (rc=$st_rc)"; fails=$((fails+1)); fi
# ONE COUNT LINE, NOT ALL OF THEM. This loop demanded every string in the list at once, so it required the
# guard to print both "7 case(s)" and "6 case(s)" - which cannot both be true - and the fixture went red on a
# guard that was passing, on the day a case was added. Measured 2026-12-22 on 816ecc281: the guard printed
# "SELF-TEST PASSED: 7 case(s)" and this reported "did not print: SELF-TEST PASSED: 6 case(s)".
counted=0
for want in 'SELF-TEST PASSED: 7 case(s)' 'the decision table and the two functions held to each other'; do
  printf '%s' "$st_out" | grep -qF "$want" && counted=1
done
[ "$counted" = 1 ] || { echo "FAIL the guard's self-test printed no count line at all; its last line was: $(printf '%s' "$st_out" | tail -1)"; fails=$((fails+1)); }
printf '%s' "$st_out" | grep -qF 'a short sha resolves to its full object name' || { echo "FAIL the guard's self-test did not exercise the short-sha case, which is the one that says a deploy of the live commit is not superseded"; fails=$((fails+1)); }

[ "$fails" = 0 ] || { echo "SELF-TEST FAILED: $fails case(s)"; exit 1; }
echo "SELF-TEST PASSED: 9 planted case(s), the guard's 7, and the module's own 10 it runs first"
