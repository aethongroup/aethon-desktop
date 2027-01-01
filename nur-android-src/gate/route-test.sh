#!/usr/bin/env bash
# Planted cases for route.sh: the reader that answers, the reader that fails, and the comparison that must
# not care which one answered.
#
# The fault this proves is fixed: run 49483791635 read 0 route lines for a session in which a story had
# opened, and the row called its own blindness the story. Every case below is a state the two readers can
# really be in, and each asserts what the row will say, not merely that a function returned.
#
#   bash nur-android-src/gate/route-test.sh      exit 0 all cases pass, 1 a case did not
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.." 2>/dev/null || true
. "$(dirname "${BASH_SOURCE[0]}")/route.sh"

FAILS=0; CASES=0
case_() { CASES=$((CASES+1)); }
ok()   { echo "PASS: $1"; }
bad()  { echo "FAIL: $1"; FAILS=$((FAILS+1)); }

# 1. The page answers: its hash is the route, and it is reported as the page's reading.
case_
page_route() { echo "hash=#/s/7 len=2"; }
log_route()  { echo "history=https://app.local/#/ canBack=false"; }
R=$(route_now)
case "$R" in
  "page hash=#/s/7 len=2") [ "$(route_id "$R")" = "#/s/7" ] && [ "$(route_source "$R")" = "page" ] \
      && ok "the page's hash is the route, and the reading says the page answered" \
      || bad "the page answered but the route or its source was read wrong ($R)" ;;
  *) bad "the page answered and the log was read instead ($R)" ;;
esac

# 2. The page cannot be asked and the app's log has a line: the log answers, and its hash is the identity.
case_
page_route() { :; }
log_route()  { echo "history=https://app.local/#/s/7 canBack=true"; }
R=$(route_now)
case "$R" in
  "log history=https://app.local/#/s/7 canBack=true") [ "$(route_id "$R")" = "#/s/7" ] \
      && ok "with the page silent the log answers, and its hash is the same identity" \
      || bad "the log answered but the hash was not pulled out of it ($R -> $(route_id "$R"))" ;;
  *) bad "the log carried a route and it was not used ($R)" ;;
esac

# 3. Neither reader answers: nothing is invented, and the row is told so.
case_
page_route() { :; }
log_route()  { :; }
R=$(route_now)
[ -z "$R" ] && ok "both readers silent is an empty reading, not a route" || bad "an empty session produced a route ($R)"

# 4. The page returned something that is not a route object: a failed reader, never a route.
case_
for junk in 'exception: Error: no page' '"#/s/7"' '{"nothash":1}' ''; do
  G=$(printf '%s' "$junk" | route_from_json)
  [ -z "$G" ] || bad "a non-route answer ($junk) was read as a route ($G)"
done
case_ ; ok "a page that answers with anything but its route object reads as nothing"

# 5. The comparison is on identity, not on which reader answered: home from the page and home from the log
#    are the same route, so a story that never opened cannot be read as one.
case_
route_same "page hash=#/ len=1" "log history=https://app.local/#/ canBack=false" \
  && ok "home read by the page and home read by the log are the same route" \
  || bad "two readings of home were called different routes"
case_
route_same "page hash=#/s/7 len=2" "page hash=#/ len=1" \
  && bad "a story route and the home route were called the same" \
  || ok "a story route differs from home"
case_
route_same "" "page hash=#/ len=1" \
  && bad "an unreadable reading was treated as matching a route" \
  || ok "an unreadable reading matches nothing"
case_
route_same "page hash=#/q/109 len=2" "log history=https://app.local/#/q/109?verse=2 canBack=true" \
  && ok "a query string is not part of the route's identity" \
  || bad "the same route with a query string was called a different screen"

# 6. A route that is not a story is not a story. Run 53111999860 round 1 read `#/q/1` - correctly, from the
#    page - and the row passed, because the condition only asked whether the route differed from the home.
case_
route_is_story "page hash=#/s/adam len=2" && ok "a story route is a story route" \
  || bad "a story route was not recognised as one"
case_
route_is_story "page hash=#/q/1 len=2" && bad "the Quran was called a story" \
  || ok "the Quran is not a story route"
case_
route_is_story "log history=https://app.local/#/s/adam canBack=true" && ok "a story route read from the log is a story route" \
  || bad "a story route read from the log was not recognised"
case_
for r in "page hash=#/ len=1" "page hash=(empty) len=2" "" "page hash=#/prayer len=2"; do
  route_is_story "$r" && bad "a non-story reading ($r) was called a story"
done
case_ ; ok "home, an empty hash, an unreadable reading and another screen are none of them a story"

echo
if [ "$FAILS" != 0 ]; then echo "FAIL: $FAILS case(s) did not behave as they say they do"; exit 1; fi
echo "PASS: $CASES planted case(s)"
