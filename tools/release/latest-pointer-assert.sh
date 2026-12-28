#!/usr/bin/env bash
# THE DOWNLOAD LINK MUST HAND PEOPLE THIS RELEASE, NOT THE ONE BEFORE IT.
#
# Measured 2026-12-27: alhayat-room-desktop-v1.5.318 went public at 21:19 and /latest/alhayat-room/windows
# kept serving the 1.5.315 installer until the feed rebuild landed at about 21:32. Nothing failed in those
# thirteen minutes - the feed poke that runs after a publish ends `exit 0` on purpose, because a queued
# regeneration is the schedule's business - so a published release and a pointer handing out the previous
# build were both "green". That is the defect this asserts against.
#
# The rule, for every platform the release actually carries: /latest/<slug>/<os> must resolve to this tag.
# A platform the release does not carry is NAMED in the output rather than quietly left pointing at an
# older build, because "macOS is not built" and "macOS is two versions behind" are different facts and the
# second one is a lie when nobody says it.
#
# IT WAITS, AND THE WAIT HAS A CEILING THAT IS NAMED HERE. Main, 2026-12-27: an assertion that tells you
# afterwards that you lied to whoever clicked is better than nothing and still worse than not lying. So the
# pointer is asked again every POLL_SECONDS for up to CEILING_SECONDS, and the run says how long it waited:
#   - it moves inside the ceiling: the release continues, and the line says "after Ns";
#   - the ceiling passes: the assertion decides, with the same sentence naming the build a person got;
#   - the pointer document cannot be read at all: COULD-NOT-RUN, its own line, never green.
# THE CEILING IS PATIENCE PER GENERATION, NOT A STOPWATCH. The feed's own `generated` stamp is read on every ask;
# when a NEW generation appears the wait starts again from zero, because that is the event that moves a pointer.
# --ceiling is therefore "how long to give a generation to take effect", and --total-ceiling is the bound that
# keeps a feed which never converges from hanging the job (default 1800s, and tripping it is could-not-measure
# naming how many generations were watched, never a red). Measured 2026-12-28 on 1.5.329: with a flat 900s the
# windows row went COULD-NOT-MEASURE while linux passed at 410s - the same release, one side of a generation apart.
# A caller must pass --ceiling: it is a decision at the call site, not a default nobody read.
#
#   latest-pointer-assert.sh --slug alhayat-room --tag <tag> --version <version> --ceiling SECONDS [--base URL]
#   latest-pointer-assert.sh --self-test
#
# A POINTER THAT IS BEHIND IS NOT ALWAYS A FAULT. Under the one-writer design a release publishes, marks the
# feed, and waits for the writer: between those two moments the pointer is CORRECTLY still on the previous
# build, because no generation has run yet. So the ceiling passing has two different meanings and they need
# opposite answers, decided by the feed's own stamp:
#   - the feed has NOT regenerated since this release published: nothing has failed. The link moves on the
#     next generation, which this release marked. That is COULD-NOT-MEASURE, exit 3, and the line names both
#     times so a reader can see which clock it is waiting on.
#   - the feed HAS regenerated since the release published and the pointer still names the old build: that is
#     a real fault in the generation, and it is the red. A red that fires on every release landing between
#     generations would train everyone to ignore this row, which is how a real one gets missed.
#
# THE CHAIN IS FOLLOWED, AND IT IS NOT ASSUMED TO BE ONE HOP. Measured 2026-12-28 on alhayat-room 1.5.322:
# /latest/<slug>/<os> answered 302 to datum-dl.pages.dev/dl/<slug>/<os>, which answered 302 to
# aethon-dl.aethongroup.workers.dev/dl/<slug>/<os>, which answered 302 to the release asset under the tag. This
# script read the first hop only - it was written when the router answered the tag directly, and reading only
# the first hop was correct then - so it saw the slug, reported "hands people alhayat-room", and refused a
# release whose pointer was fine. A chain has a length nobody promised; the script follows it to a bound and
# says which hop carried the tag and how many it walked.
#
# Exit: 0 every carried platform resolves to this tag; 1 the feed regenerated since this release and the
#       pointer still names another build (both versions printed, with the hop it was read at); 3 could not
#       measure - the pointer did not answer inside the ceiling, no hop in the chain named a tag at all (a CDN
#       may legitimately end somewhere without one), the feed has not regenerated since the release published,
#       or its stamp could not be read.
set -uo pipefail

BASE_DEFAULT="https://datum-dl.pages.dev"
POLL_SECONDS=${POLL_SECONDS:-5}
# How far a pointer's redirect chain may be followed. Not a number anybody measured a chain to need: it is a
# bound on a loop, and the script reports the hop it read so a chain longer than this shows up as could-not-
# measure naming the chain rather than as a red about a build.
MAX_HOPS=${MAX_HOPS:-6}

resolve() {  # $1 url -> prints "<http code> <effective url>", or "<code or nothing> " when nothing answered
  # RESOLVE_CMD exists for one reason: the wait is a behaviour, and a behaviour cannot be proved by a fixture
  # that only checks a string comparison. The self-test sets it to a fixture that moves the pointer, or refuses
  # to, and then measures what this loop actually does with that.
  if [ -n "${RESOLVE_CMD:-}" ]; then
    sh -c "$RESOLVE_CMD" "$1" 2>/dev/null || true
    return 0
  fi
  # THE FIRST HOP, NOT THE LAST. Measured 2026-12-27 on this very script: with -L the effective URL is the
  # signed release-assets.githubusercontent.com URL, which carries no tag at all, so a correct pointer was read
  # as "hands people 1475921676" and refused - a red on every good release. The tag is in the Location the
  # router answers, so that is what is read, and the asset host is never visited.
  curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 20 "$1" 2>/dev/null || true
}

# THE CHAIN, NOT THE FIRST HOP. One line per hop: "<n> <code> <location>". It stops when a hop's Location names
# the tag, when the chain stops redirecting, or at MAX_HOPS. The caller decides what the chain means; this only
# walks it, so the decision has one place and the walk has one place.
walk_chain() {  # $1 url, $2 tag (may be empty)
  local url="$1" tag="$2" n=0 out code loc
  while [ "$n" -lt "$MAX_HOPS" ]; do
    n=$((n + 1))
    out=$(resolve "$url"); code=${out%% *}; loc=${out#* }
    printf '%s %s %s\n' "$n" "${code:-}" "${loc:-}"
    case "$code" in
      301|302|303|307|308) ;;
      *) return 0 ;;
    esac
    [ -n "${loc:-}" ] || return 0
    if [ -n "$tag" ] && printf '%s' "$loc" | grep -q -- "/$tag/"; then return 0; fi
    url="$loc"
  done
  return 0
}

# The feed's own stamp, read the same way the pointer is: a stub for the fixture, curl otherwise.
read_feed_generated() {
  if [ -n "${FEED_CMD:-}" ]; then sh -c "$FEED_CMD" "$1" 2>/dev/null || true; return 0; fi
  curl -sS --max-time 20 "$1/versions.json?cb=$(date +%s%N)" 2>/dev/null \
    | python3 -c 'import json,sys;print(json.load(sys.stdin).get("generated",""))' 2>/dev/null || true
}

assert_pointer() {  # $1 base, $2 slug, $3 os, $4 tag, $5 ceiling seconds
  local url="$1/latest/$2/$3" waited=0 total=0 chain hops taghop hopurl code1 other otherhop prev gen gen_n pub_n gen_now last_gen generations=0
  # WAIT ON THE EVENT, NOT ON THE CLOCK. The pointer moves when the feed regenerates, and a generation runs on the
  # feed's own schedule - so a fixed ceiling is a guess at somebody else's timer. Measured 2026-12-28 on 1.5.329:
  # linux moved at 410s and windows had not moved at 900s, not because anything was wrong with windows but because
  # it landed on the wrong side of a generation. So the loop reads the feed's own generated stamp and, every time
  # a NEW generation appears, starts its patience again - the ceiling is then "how long to wait after the last
  # generation", which is a question with an answer, rather than "how long a release should take".
  # The total ceiling is the bound that keeps a feed which never converges from hanging the job: past it the line
  # says how many generations it watched and how long, and it is could-not-measure, never a red.
  last_gen=$(read_feed_generated "$1" | tr -d '\r')
  while :; do
    if [ "$total" -ge "$TOTAL_CEILING" ]; then
      echo "COULD-NOT-MEASURE: /latest/$2/$3 did not name $4 within ${total}s and ${generations} feed generation(s), so this was not measured - the wait watched the feed's own stamp and the pointer had not moved at the total ceiling. This is the feed's schedule, not this release's build."
      return 3
    fi
    chain=$(walk_chain "$url" "$4")
    hops=$(printf '%s\n' "$chain" | grep -c . || true)
    taghop=$(printf '%s\n' "$chain" | grep -n -- "/$4/" | head -1 | cut -d: -f1)
    code1=$(printf '%s\n' "$chain" | head -1 | cut -d' ' -f2)
    if [ -n "$taghop" ]; then
      hopurl=$(printf '%s\n' "$chain" | sed -n "${taghop}p" | cut -d' ' -f3-)
      if [ "$waited" -gt 0 ]; then
        echo "PASS: /latest/$2/$3 hands people $4 after ${waited}s - read at hop ${taghop} of ${hops} in the chain, inside the ${5}s ceiling ($hopurl)"
      else
        echo "PASS: /latest/$2/$3 hands people $4 - read at hop ${taghop} of ${hops} in the chain ($hopurl)"
      fi
      return 0
    fi
    # A GENERATION JUST RAN, SO THE WAIT STARTS AGAIN. Only a generation can move the pointer, so the useful
    # question is "has one run since we last looked", and the answer is the stamp, not the elapsed time.
    gen_now=$(read_feed_generated "$1" | tr -d '\r')
    if [ -n "$gen_now" ] && [ "$gen_now" != "$last_gen" ]; then
      generations=$((generations + 1))
      last_gen="$gen_now"
      if [ "$waited" -gt 0 ]; then
        echo "note: /latest/$2/$3 had not moved after ${waited}s and the feed regenerated at $gen_now, so the wait starts again from zero - generation $generations since this assertion began"
      fi
      waited=0
    fi
    case "$code1" in
      200|301|302|303|307|308) ;;
      *)  if [ "$waited" -ge "$5" ]; then
            echo "COULD-NOT-RUN: /latest/$2/$3 answered '${code1:-nothing}' on every ask for ${waited}s, so whether the pointer names $4 was not measured"
            return 3
          fi
          sleep "$POLL_SECONDS"; waited=$((waited + POLL_SECONDS)); total=$((total + POLL_SECONDS)); continue ;;
    esac
    # NO HOP NAMED THIS TAG. Two different things can be true, and they are not the same red:
    #   - some hop names another build of this product: the pointer is measurably on the previous build, and
    #     whether that is a fault depends on whether a generation has run since this release published;
    #   - no hop names a tag at all: the pointer resolves through a CDN and ends somewhere without one, so
    #     nothing here says which build a person gets. That is could-not-measure, naming the chain.
    other=$(printf '%s\n' "$chain" | grep -o -- "/$2-desktop-v[0-9][0-9.]*" | head -1 | sed 's#^/##')
    if [ -z "$other" ]; then
      if [ "$waited" -ge "$5" ]; then
        echo "COULD-NOT-MEASURE: /latest/$2/$3 was followed ${hops} hop(s) over ${waited}s and no hop in the chain named a tag, so which build the pointer hands people - and therefore whether it hands them $4 - was not measured. A pointer that resolves through a CDN may end somewhere without a tag in it. The chain it followed: $(printf '%s' "$chain" | tr '\n' '|')"
        return 3
      fi
      sleep "$POLL_SECONDS"; waited=$((waited + POLL_SECONDS)); total=$((total + POLL_SECONDS)); continue
    fi
    if [ "$waited" -ge "$5" ]; then
      otherhop=$(printf '%s\n' "$chain" | grep -n -- "/$other/" | head -1 | cut -d: -f1)
      # WHICH CLOCK IS THIS WAITING ON. Only a generation that has RUN since the release published can move
      # the pointer, so before one has, a pointer on the previous build is the design working, not a fault.
      if [ -n "${PUBLISHED:-}" ]; then
        gen=$(read_feed_generated "$1" | tr -d '\r')
        gen_n=$(printf '%s' "$gen" | sed 's/\.[0-9]*Z$/Z/')
        pub_n=$(printf '%s' "${PUBLISHED:-}" | sed 's/\.[0-9]*Z$/Z/')
        if [ -z "$gen_n" ]; then
          echo "COULD-NOT-MEASURE: /latest/$2/$3 still hands people ${other} after ${waited}s (read at hop ${otherhop} of ${hops}), and the feed's own generated stamp could not be read - so whether a generation has run since $4 published at $PUBLISHED was not measured. Nothing here says the release failed."
          return 3
        fi
        if [ "$gen_n" \< "$pub_n" ]; then
          echo "COULD-NOT-MEASURE: /latest/$2/$3 still hands people ${other} after ${waited}s (read at hop ${otherhop} of ${hops}), because the feed has not regenerated since $4 published at $PUBLISHED - its document was generated ${gen_n}, which is before that. The download link moves on the next generation, which this release marked; nothing has failed."
          return 3
        fi
      fi
      echo "FAIL: /latest/$2/$3 hands people ${other}, and this release is $4 - a published release whose download link serves the build before it, and the feed HAS regenerated since it published (${gen_n:-no stamp read}). Read at hop ${otherhop} of ${hops} in the chain. It was asked every ${POLL_SECONDS}s for ${waited}s. Resolves to: $(printf '%s\n' "$chain" | sed -n "${otherhop}p" | cut -d' ' -f3-)"
      return 1
    fi
    sleep "$POLL_SECONDS"; waited=$((waited + POLL_SECONDS)); total=$((total + POLL_SECONDS))
  done
}

if [ "${1:-}" = "--self-test" ]; then
  rc=0
  # THE DECISION, as a function of the resolved URL.
  decides() { printf '%s' "$1" | grep -q -- "/$2/"; }
  decides "https://x/gh/o/r/alhayat-room-desktop-v1.5.318/f.exe" "alhayat-room-desktop-v1.5.318" && echo "PASS self-test: this release's tag is accepted" || { echo "FAIL self-test: this release's tag was refused"; rc=1; }
  decides "https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe" "alhayat-room-desktop-v1.5.318" && { echo "FAIL self-test: the previous release's tag was accepted"; rc=1; } || echo "PASS self-test: the previous release's tag is refused"
  prev=$(printf '%s' "https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe" | sed -n 's#.*/\([^/]*\)/[^/]*$#\1#p')
  [ "$prev" = "alhayat-room-desktop-v1.5.315" ] && echo "PASS self-test: the sentence can name the build a person actually got" || { echo "FAIL self-test: the previous tag was not extracted ('$prev')"; rc=1; }

  # THE WAIT ITSELF, proved against tonight's pair and the case that will actually happen: a pointer that
  # never moves inside the ceiling. The fixture is a counter in a file, so each ask reads a different answer.
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  POLL_SECONDS=1
  # (a) already this release - no wait, and the line says nothing about waiting.
  out=$(RESOLVE_CMD='printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.318/f.exe"' assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 5); r=$?
  [ "$r" = 0 ] && ! printf '%s' "$out" | grep -q after && echo "PASS self-test: a pointer already at this release passes without waiting" || { echo "FAIL self-test: a matching pointer did not pass cleanly ($r: $out)"; rc=1; }
  # (a2) THE CHAIN'S LENGTH IS NOT ASSUMED, IN EITHER DIRECTION. Tonight's shape, hop for hop: /latest answers
  # the slug path, that answers the other host's slug path, and only the third hop names the tag. Until
  # 2026-12-28 this script read the first hop and refused a release whose pointer was fine - so a one-hop
  # chain, a three-hop chain, and a chain that never names a tag are three different cases, not one.
  out=$(RESOLVE_CMD='case "$0" in
      https://x/latest/alhayat-room/windows) printf "302 https://x/dl/alhayat-room/windows" ;;
      https://x/dl/alhayat-room/windows) printf "302 https://cdn/dl/alhayat-room/windows" ;;
      https://cdn/dl/alhayat-room/windows) printf "302 https://x/gh/o/r/alhayat-room-desktop-v1.5.318/f.exe" ;;
      *) printf "nothing " ;;
    esac' POLL_SECONDS=1 assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 2); r=$?
  [ "$r" = 0 ] && printf '%s' "$out" | grep -q "read at hop 3 of 3" && echo "PASS self-test: a three-hop chain is followed to the hop that names the tag, and the line says which hop it read" || { echo "FAIL self-test: the three-hop chain was not read to its tag ($r: $out)"; rc=1; }
  out=$(RESOLVE_CMD='printf "302 https://x/gh/o/r/alhayat-room-desktop-v1.5.318/f.exe"' POLL_SECONDS=1 assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 2); r=$?
  [ "$r" = 0 ] && printf '%s' "$out" | grep -q "read at hop 1 of 1" && echo "PASS self-test: a one-hop chain says it read hop 1 of 1" || { echo "FAIL self-test: the one-hop chain did not name its hop ($r: $out)"; rc=1; }
  out=$(RESOLVE_CMD='case "$0" in
      https://x/latest/alhayat-room/windows) printf "302 https://x/dl/alhayat-room/windows" ;;
      https://x/dl/alhayat-room/windows) printf "302 https://cdn.example/alhayat-room/windows" ;;
      *) printf "200 https://cdn.example/f.exe" ;;
    esac' POLL_SECONDS=1 assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 2); r=$?
  [ "$r" = 3 ] && printf '%s' "$out" | grep -q "COULD-NOT-MEASURE" && printf '%s' "$out" | grep -q "no hop in the chain named a tag" && echo "PASS self-test: a chain that never names a tag is could-not-measure naming the chain, never a red" || { echo "FAIL self-test: the tagless chain was not could-not-measure ($r: $out)"; rc=1; }

  # (b) tonight's case - 1.5.315 for two asks, then 1.5.318: green, and the wait is named.
  printf '0' > "$T/n"
  out=$(RESOLVE_CMD='n=$(cat '"$T"'/n); printf "%s" $((n+1)) > '"$T"'/n; if [ "$n" -lt 2 ]; then printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe"; else printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.318/f.exe"; fi' assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 10); r=$?
  [ "$r" = 0 ] && printf '%s' "$out" | grep -q "after 2s" && echo "PASS self-test: a pointer that moves inside the ceiling passes and says how long it waited" || { echo "FAIL self-test: the moving pointer was not measured as a wait ($r: $out)"; rc=1; }
  # (c) the pointer never moves: red, the previous build named, the wait named.
  printf '0' > "$T/n"
  out=$(RESOLVE_CMD='n=$(cat '"$T"'/n); printf "%s" $((n+1)) > '"$T"'/n; printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe"' assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 2); r=$?
  [ "$r" = 1 ] && printf '%s' "$out" | grep -q "1.5.315" && printf '%s' "$out" | grep -q "for 2s" && echo "PASS self-test: a pointer that never moves is red, naming the build a person got and the wait" || { echo "FAIL self-test: the stuck pointer was not decided as a red ($r: $out)"; rc=1; }
  # (d2) THE TWO MEANINGS OF A CEILING THAT PASSES. The feed's stamp decides, and both directions matter:
  # a pointer that is behind because no generation has run is not a failure, and a pointer that is behind
  # after one HAS run is.
  printf '0' > "$T/n"
  out=$(RESOLVE_CMD='printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe"' FEED_CMD='printf "2026-12-28T02:24:48.997Z"' bash "$0" --slug alhayat-room --tag alhayat-room-desktop-v1.5.318 --version 1.5.318 --base https://x --ceiling 1 --published 2026-12-28T03:02:14Z 2>&1); r=$?
  [ "$r" = 3 ] && printf '%s' "$out" | grep -q "COULD-NOT-MEASURE" && printf '%s' "$out" | grep -q "has not regenerated since" && echo "PASS self-test: a pointer behind a feed that has not regenerated is could-not-measure, not a red" || { echo "FAIL self-test: the not-yet-regenerated case was not could-not-measure ($r: $out)"; rc=1; }
  out=$(RESOLVE_CMD='printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe"' FEED_CMD='printf "2026-12-28T03:20:00.000Z"' bash "$0" --slug alhayat-room --tag alhayat-room-desktop-v1.5.318 --version 1.5.318 --base https://x --ceiling 1 --published 2026-12-28T03:02:14Z 2>&1); r=$?
  [ "$r" = 1 ] && printf '%s' "$out" | grep -q "FAIL" && printf '%s' "$out" | grep -q "HAS regenerated" && echo "PASS self-test: a pointer still behind AFTER a generation is the red" || { echo "FAIL self-test: the regenerated-but-behind case was not a red ($r: $out)"; rc=1; }
  out=$(RESOLVE_CMD='printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe"' FEED_CMD='printf ""' bash "$0" --slug alhayat-room --tag alhayat-room-desktop-v1.5.318 --version 1.5.318 --base https://x --ceiling 1 --published 2026-12-28T03:02:14Z 2>&1); r=$?
  [ "$r" = 3 ] && printf '%s' "$out" | grep -q "could not be read" && echo "PASS self-test: an unreadable feed stamp is could-not-measure, never a red" || { echo "FAIL self-test: an unreadable stamp was not could-not-measure ($r: $out)"; rc=1; }

  # (e) THE WAIT IS ON THE GENERATION, NOT THE CLOCK. The pointer is behind and a generation runs while we wait:
  # patience starts again and the pointer moves on the far side of it. With a flat stopwatch this is a red at the
  # ceiling for a release that is fine - which is exactly what 1.5.329's windows row did at 900s on 2026-12-28.
  printf '0' > "$T/n"; printf '0' > "$T/g"
  out=$(RESOLVE_CMD='n=$(cat '"$T"'/n); printf "%s" $((n+1)) > '"$T"'/n; if [ "$n" -lt 3 ]; then printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe"; else printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.318/f.exe"; fi' \
        FEED_CMD='g=$(cat '"$T"'/g); printf "%s" $((g+1)) > '"$T"'/g; if [ "$g" -lt 2 ]; then printf "2026-12-28T03:00:00.000Z"; else printf "2026-12-28T03:20:00.000Z"; fi' \
        POLL_SECONDS=1 assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 3); r=$?
  # Without the reset this fixture is a red: the pointer moves on the fourth ask and a flat 3s stopwatch refuses at
  # that same ask. So r=0 AND the note naming the generation is the proof, not the number of seconds.
  [ "$r" = 0 ] && printf '%s' "$out" | grep -q "regenerated at" && printf '%s' "$out" | grep -q "after " && echo "PASS self-test: a generation during the wait restarts patience and the pointer then passes, naming the generation" || { echo "FAIL self-test: the generation reset did not keep waiting ($r: $out)"; rc=1; }
  # (f) a feed that never converges is bounded: the total ceiling ends the wait as could-not-measure, naming the
  # generations it watched, rather than hanging the job or inventing a red.
  printf '0' > "$T/g"
  out=$(RESOLVE_CMD='printf "200 https://x/gh/o/r/alhayat-room-desktop-v1.5.315/f.exe"' \
        FEED_CMD='g=$(cat '"$T"'/g); printf "%s" $((g+1)) > '"$T"'/g; printf "2026-12-28T03:%02d:00.000Z" "$g"' \
        POLL_SECONDS=1 assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 1 2>&1); r=$?
  [ "$r" = 3 ] && printf '%s' "$out" | grep -q "COULD-NOT-MEASURE" && printf '%s' "$out" | grep -q "generation(s)" && echo "PASS self-test: a feed that never converges stops at the total ceiling as could-not-measure, naming the generations" || { echo "FAIL self-test: the non-converging feed was not bounded ($r: $out)"; rc=1; }

  # (d) the pointer document cannot be read at all: could-not-run, never green.
  out=$(RESOLVE_CMD='printf "nothing "' assert_pointer "https://x" alhayat-room windows alhayat-room-desktop-v1.5.318 1); r=$?
  [ "$r" = 3 ] && printf '%s' "$out" | grep -q "COULD-NOT-RUN" && echo "PASS self-test: a pointer that never answers is could-not-run, not a pass" || { echo "FAIL self-test: an unreadable pointer was not could-not-run ($r: $out)"; rc=1; }
  exit $rc
fi

SLUG=""; TAG=""; VERSION=""; BASE="$BASE_DEFAULT"; CEILING=""; PUBLISHED=""; TOTAL_CEILING="${TOTAL_CEILING:-1800}"
while [ $# -gt 0 ]; do
  case "$1" in
    --slug) SLUG=$2; shift 2 ;;
    --tag) TAG=$2; shift 2 ;;
    --version) VERSION=$2; shift 2 ;;
    --base) BASE=$2; shift 2 ;;
    --ceiling) CEILING=$2; shift 2 ;;
    --published) PUBLISHED=$2; shift 2 ;;
    --total-ceiling) TOTAL_CEILING=$2; shift 2 ;;
    --wait) echo "--wait is gone: the ceiling is a decision the caller makes, and a default here is how a wait nobody chose becomes a red nobody understands. Pass --ceiling SECONDS."; exit 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$SLUG" ] && [ -n "$TAG" ] && [ -n "$VERSION" ] || { echo "COULD-NOT-RUN: --slug, --tag and --version are required; nothing was read"; exit 3; }
case "${CEILING:-}" in ''|*[!0-9]*) echo "COULD-NOT-RUN: --ceiling SECONDS is required and must be a whole number; without it this would wait for a length of time nobody chose, so nothing was read"; exit 3 ;; esac
case "${TOTAL_CEILING:-}" in ''|*[!0-9]*) echo "COULD-NOT-RUN: --total-ceiling SECONDS must be a whole number; without it a feed that never converges would hang this job, so nothing was read"; exit 3 ;; esac

worst=0
for os in ${OSES:-windows linux mac}; do
  case "$os" in
    mac)   [ "${CARRY_MAC:-}" = "1" ] || { echo "note: macOS: not built on $TAG - declared missing rather than asserted, and the release body names it"; continue; } ;;
    windows) [ "${CARRY_WINDOWS:-1}" = "1" ] || { echo "note: windows: not carried on $TAG - not asserted"; continue; } ;;
    linux) [ "${CARRY_LINUX:-1}" = "1" ] || { echo "note: linux: not carried on $TAG - not asserted"; continue; } ;;
  esac
  assert_pointer "$BASE" "$SLUG" "$os" "$TAG" "$CEILING" || { r=$?; [ "$r" -gt "$worst" ] && worst=$r; }
done
exit "$worst"
