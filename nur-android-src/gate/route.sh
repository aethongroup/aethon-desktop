#!/usr/bin/env bash
# Which screen is the app showing, and can it go back? One reader, asked of the app itself.
#
# Why this is not the app's log line any more. The row was reading the route out of
# `history=<url> canBack=<bool>`, which the wrapper prints from doUpdateVisitedHistory. Run 49483791635
# then reported "0 route line(s) in the whole session" for a session in which a story had plainly opened
# (the screen signature changed): the WebView does not call doUpdateVisitedHistory for every in-page
# navigation, so the log is a partial account of the app's routing, and a row that can only read the log
# reports the instrument as the defect. What the row needs is the app's own router state, and the page
# will answer that directly: location.hash is the route the app is on, and history.length is its stack.
#
# So the page is asked first and the log is the fallback, and every reading says which reader answered.
# A row that cannot tell "the page would not answer" from "the app never navigated" is the row this
# replaces; both are still named, in their own words, in gate.sh.
#
# The identity of a route is its hash. The two readers write it differently - the page returns
# `hash=#/s/7 len=2`, the log returns `history=https://<origin>/#/s/7 canBack=true` - so route_id pulls
# the hash out of either, and route_same compares identities rather than the readers' wording.

# The page's answer, parsed. Reads one line of JSON on stdin and prints `hash=<hash|(empty)> len=<n>`,
# or nothing at all when what came back is not that object: a page that returns an exception string is a
# reader that failed, not a route.
route_from_json() {
  python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
except Exception:
    raise SystemExit
if not isinstance(d, dict) or "hash" not in d:
    raise SystemExit
h = d.get("hash") or ""
print("hash=%s len=%s" % (h if h else "(empty)", d.get("len")))
' 2>/dev/null
}

page_route() {
  local raw
  raw=$(python3 "$(dirname "${BASH_SOURCE[0]}")/page-probe.py" --pkg "${PKG:-com.aethon.nur}" eval \
        "JSON.stringify({hash:location.hash||'',len:history.length})" 2>/dev/null | tail -1)
  printf '%s' "$raw" | route_from_json
}

log_route() { adb logcat -d 2>/dev/null | grep -oE 'history=[^ ]+ canBack=[a-z]+' | tail -1; }

# `<source> <reading>`, e.g. `page hash=#/s/7 len=2` or `log history=https://x/#/s/7 canBack=true`.
# Empty means neither reader could say, which gate.sh reports as the instrument and not as the app.
route_now() {
  local p l
  p=$(page_route)
  if [ -n "${p:-}" ]; then printf 'page %s' "$p"; return 0; fi
  l=$(log_route)
  if [ -n "${l:-}" ]; then printf 'log %s' "$l"; return 0; fi
  return 0
}

route_source() { case "${1:-}" in page\ *) echo "page" ;; log\ *) echo "app's log" ;; *) echo "nothing" ;; esac; }

# The route's identity, whichever reader answered: the hash, with the origin and any query kept off the
# comparison. An empty hash is a route (`#/`, home), so it is returned as `(empty)` rather than dropped.
route_id() {
  local s=${1:-}
  case "$s" in
    page\ hash=*) s=${s#page hash=}; printf '%s' "${s%% *}" ;;
    log\ history=*)
      s=${s#log history=}; s=${s%% *}
      case "$s" in
        *'#'*) s=${s#*#}; printf '#%s' "${s%%\?*}" ;;
        *) printf '(empty)' ;;
      esac ;;
    *) printf '' ;;
  esac
}

# Same screen, judged on identity and never on which reader answered: a home reading from the page and a
# home reading from the log are the same route, and a row that compared the readings' wording would call
# them different and report a story that never opened.
route_same() {
  local a b
  a=$(route_id "${1:-}"); b=$(route_id "${2:-}")
  [ -n "$a" ] && [ -n "$b" ] && [ "$a" = "$b" ]
}

# A story route, and nothing else. This row used to accept any route that differed from the home as a
# story, and on 1 Jan round 1 passed on `#/q/1`: the tap opened the Quran, the route was read correctly,
# and the row called it a story. A story in this app is `#/s/<id>` and nothing else is evidence that one
# opened, however different it looks from the home.
route_is_story() {
  case "$(route_id "${1:-}")" in
    '#/s/'*) return 0 ;;
    *) return 1 ;;
  esac
}

# Whether this row can see routes in the app's log at all. With the page as the first reader this is no
# longer the difference between a measurement and a could-not-run, but it is still what the row prints
# when neither reader answered, so a run says which one was blind.
routes_seen() { adb logcat -d 2>/dev/null | grep -c 'history=.* canBack=' 2>/dev/null || true; }
