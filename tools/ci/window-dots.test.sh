#!/usr/bin/env bash
# THE THREE DOTS, PROVED IN BOTH DIRECTIONS.
#
# Until 2026-12-25 the check that judges the window dots expected red, yellow and green in Mac order, and no
# product has painted that since the trio was settled. A rule that cannot pass anything is a rule nobody
# reads: the same shape as the false red that held a push at 05:52. So this fixture drives the rule's own
# decision code - tools/desktop/window-dots-rule.mjs, no browser in it - with bars built here, and it insists
# the verdict flips for every departure: a moved colour, two exchanged, the other platform's order, a colour
# that cannot be read, a glyph, a missing dot.
#
# Then, when a browser is here, it renders one good bar and one bar with a single dot repainted and runs the
# real checker over both, so the browser path is proved too rather than assumed. No browser is a skip that
# says so, never a pass.
#
# Fourteen cases: ten drive the decision code directly, four render a bar through the checker. The four need a
# browser; when none is here they are skipped and the run says how many of the fourteen it measured, so a short
# run is visible rather than counted as a full one.
CASES_DECLARED=14
#
# exit 0 all cases hold / 1 a case failed / 3 the fixture could not be built.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
RULE="$ROOT/tools/desktop/window-dots-rule.mjs"
CHECK="$ROOT/tools/desktop/check-window-dots.mjs"
[ -r "$RULE" ] || { echo "COULD-NOT-RUN: $RULE is not readable"; exit 3; }
command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: node is not here, so the rule could not run"; exit 3; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ran=0
ok()  { ran=$((ran+1)); echo "PASS: $*"; }
bad() { ran=$((ran+1)); fails=$((fails+1)); echo "FAIL: $*"; }

# bar <file> <os> <colour> <colour> <colour> [labelled|bare]
bar() {
  local f=$1 os=$2 c1=$3 c2=$4 c3=$5 how=${6:-labelled}
  if [ "$how" = bare ]; then
    printf '{"os":"%s","controls":[{"color":"%s"},{"color":"%s"},{"color":"%s"}]}' "$os" "$c1" "$c2" "$c3" > "$f"
  else
    local l1 l2 l3
    case "$os" in
      darwin) l1=Close; l2=Minimize; l3=Maximize ;;
      *)      l1=Minimize; l2=Maximize; l3=Close ;;
    esac
    printf '{"os":"%s","controls":[{"color":"%s","label":"%s"},{"color":"%s","label":"%s"},{"color":"%s","label":"%s"}]}' \
      "$os" "$c1" "$l1" "$c2" "$l2" "$c3" "$l3" > "$f"
  fi
}

# want_pass <name> <file>
want_pass() {
  local out; out=$(node "$RULE" --judge "$2" 2>&1); local rc=$?
  if [ $rc -eq 0 ]; then ok "$1"; else bad "$1 - the rule refused a bar that is the rule: $out"; fi
}
# want_fail <name> <file> <text the refusal must name>
want_fail() {
  local out; out=$(node "$RULE" --judge "$2" 2>&1); local rc=$?
  if [ $rc -ne 1 ]; then bad "$1 - expected a refusal, got exit $rc: $out"; return; fi
  case "$out" in
    *"$3"*) ok "$1" ;;
    *) bad "$1 - refused, but not for the named reason; wanted \"$3\" in: $out" ;;
  esac
}

V=#6c5bff; B=#5b8cff; C=#5bceff

echo "== the rule's own decisions =="
bar "$TMP/w.json"  win32  "$V" "$B" "$C";   want_pass "1. win32: violet, blue, cyan from the inline start, minimise first" "$TMP/w.json"
bar "$TMP/m.json"  darwin "$V" "$B" "$C";   want_pass "2. darwin: the same three colours in Mac's order, close first" "$TMP/m.json"
bar "$TMP/w2.json" win32  "$B" "$B" "$C";   want_fail "3. one dot's colour moved: minimise painted blue" "$TMP/w2.json" "control 1 from the left (min)"
bar "$TMP/w3.json" win32  "$V" "$C" "$B";   want_fail "4. two exchanged: maximise and close" "$TMP/w3.json" "control 2 from the left (max)"
# Mac's arrangement on Windows: close first, then minimise, then maximise, colours in place.
printf '{"os":"win32","controls":[{"color":"%s","label":"Close"},{"color":"%s","label":"Minimize"},{"color":"%s","label":"Maximize"}]}' "$V" "$B" "$C" > "$TMP/w4.json"
want_fail "5. Mac's order on win32, with the colours in place" "$TMP/w4.json" "on win32 the order is min, max, close"
bar "$TMP/w5.json" win32  "transparent" "$B" "$C"; want_fail "6. a colour that cannot be read is not a colour that matched" "$TMP/w5.json" "could not be read"
printf '{"os":"win32","controls":[{"color":"%s","label":"Minimize","glyphs":"hover: text \\"x\\""},{"color":"%s","label":"Maximize"},{"color":"%s","label":"Close"}]}' "$V" "$B" "$C" > "$TMP/w6.json"
want_fail "7. a glyph drawn on hover" "$TMP/w6.json" "a glyph where the rule has none"
printf '{"os":"win32","controls":[{"color":"%s","label":"Minimize"},{"color":"%s","label":"Maximize"}]}' "$V" "$B" > "$TMP/w7.json"
want_fail "8. two dots where the rule has three" "$TMP/w7.json" "2 control(s) found"
bar "$TMP/w8.json" win32  "$V" "$B" "$C" bare; want_pass "9. an unlabelled bar with the right colours passes, and says the order was not checked" "$TMP/w8.json"
out=$(node "$RULE" --judge "$TMP/w8.json" 2>&1)
case "$out" in *"not checked"*) ok "9b. the unlabelled bar reports the order as not checked, not as passed" ;;
  *) bad "9b. an unchecked order was not named: $out" ;; esac

echo "== the checker itself, over a rendered bar =="
CHROME_BIN=${AETHON_CHROME:-google-chrome}
if ! command -v "$CHROME_BIN" >/dev/null 2>&1; then
  echo "SKIPPED: no browser ($CHROME_BIN) here, so the rendering path was not measured this run - the decisions above were."
else
  # A bar in the tree's own shape: labelled buttons, gated rules, the trio painted on non-darwin.
  cat > "$TMP/bar.html" <<HTML
<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:#0b0d12}
.bar{display:flex;gap:8px;padding:12px}
button{width:12px;height:12px;border:0;border-radius:50%;padding:0;cursor:pointer;background:#222}
html:not([data-os="darwin"]) #mn{order:1;background:#6c5bff}
html:not([data-os="darwin"]) #mx{order:2;background:#5b8cff}
html:not([data-os="darwin"]) #x{order:3;background:#5bceff}
html[data-os="darwin"] #x{order:1;background:#6c5bff}
html[data-os="darwin"] #mn{order:2;background:#5b8cff}
html[data-os="darwin"] #mx{order:3;background:#5bceff}
</style></head><body>
<div class="bar"><button id="x" aria-label="Close"></button><button id="mn" aria-label="Minimize"></button><button id="mx" aria-label="Maximize"></button></div>
<script>document.documentElement.setAttribute('data-os', new URLSearchParams(location.search).get('os') || 'win32');</script>
</body></html>
HTML
  out=$(node "$CHECK" --file "$TMP/bar.html" --os win32 2>&1); rc=$?
  if [ $rc -eq 0 ]; then ok "10. the checker passes a correct win32 bar"; else bad "10. the checker refused a correct bar (exit $rc): $out"; fi
  # One dot repainted: maximise goes cyan, which is the exact drift this rule exists to catch.
  sed 's/#5b8cff/#5bceff/g' "$TMP/bar.html" > "$TMP/bar-bad.html"
  out=$(node "$CHECK" --file "$TMP/bar-bad.html" --os win32 2>&1); rc=$?
  if [ $rc -eq 1 ]; then ok "11. the checker fails when one dot's colour moves, and names it"; else bad "11. a repainted dot was not refused (exit $rc): $out"; fi
  case "$out" in *"control 2 from the left (max)"*) ok "11b. the refusal names the dot that moved" ;;
    *) bad "11b. the refusal did not name the moved dot: $out" ;; esac
  out=$(node "$CHECK" --file "$TMP/bar.html" --os darwin 2>&1); rc=$?
  if [ $rc -eq 0 ]; then ok "12. the same bar passes on darwin, in Mac's order"; else bad "12. darwin refused the Mac arrangement (exit $rc): $out"; fi
fi

echo
if [ "$ran" -ne "$CASES_DECLARED" ]; then
  echo "CASES RUN: $ran of $CASES_DECLARED - $((CASES_DECLARED - ran)) not run on this machine (the browser cases need a browser)"
else
  echo "CASES RUN: $ran of $CASES_DECLARED"
fi
if [ "$fails" -eq 0 ]; then echo "PASS: every case that ran holds - the rule passes the trio and refuses each departure"; exit 0; fi
echo "FAIL: $fails case(s)"; exit 1
