#!/usr/bin/env bash
# Proves the fit judge refuses what it cannot measure, and still judges what it can.
#
# The fixture is a real reading: ev/fit-full-844x390.json from run 49396710418 (ORION 0.5.2,
# sha 16889b32d), the file that reported lastTileReachable false while its own numbers said the
# last row was reachable - 352 px of content in a 210 px box is exactly the 142 px it had scrolled,
# and the rect behind the false was the tile's position BEFORE the scroll, 354..418 against a box
# ending at 276. The judge answered false on its own arithmetic, which is worse than answering
# nothing: this file makes that reading refuse, and makes each neighbouring reading fail for its own
# reason, so the three outcomes can never be confused again.
set -uo pipefail
cd "$(dirname "$0")"
# The verdict codes come from tools/gate/codes.json rather than being typed here: a test that
# hard-codes the contract goes red when the contract moves while the judge is right.
. ../../tools/gate/verdict.sh || { echo "COULD-NOT-RUN: tools/gate/codes.json could not be read, so this test does not know the verdict codes"; exit 3; }
FIX=fit-844x390-2026-12-15.json
[ -f "$FIX" ] || { echo "COULD-NOT-RUN: the fixture $FIX is not here, so the fit judge was not tested"; exit 3; }
RC=0

mutate() { # mutate <json-patch> [<key to delete>...]  -> /tmp/fit-case.json
  python3 - "$FIX" "$1" "${@:2}" > /tmp/fit-case.json <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
d.update(json.loads(sys.argv[2]))
for k in sys.argv[3:]:
    d.pop(k, None)
json.dump(d, sys.stdout)
PY
}

expect() { # expect <want-exit> <label> <must-say> [patch] [delete...]
  local want=$1 label=$2 must=$3 out got
  shift 3
  mutate "$@" || { echo "FAIL: the fixture could not be mutated for: $label"; RC=1; return; }
  out=$(python3 fit.py < /tmp/fit-case.json 2>&1)
  got=$?
  if [ "$got" = "$want" ] && printf '%s' "$out" | grep -qF -- "$must"; then
    echo "PASS: $label -> exit $got, and it says: $(printf '%s' "$out" | grep -F -- "$must" | head -1 | cut -c1-120)"
  else
    echo "FAIL: $label -> exit $got (wanted $want), and it does not say \"$must\":"
    printf '%s\n' "$out" | sed 's/^/    /'
    RC=1
  fi
}

# 1. The reading that started this, unaltered: it carries no evidence that the tiles moved when the
#    grid was scrolled, so the judge refuses instead of answering false.
#    The artifact predates the probe that records the dock skin, so the look is supplied here: the
#    refusal this case is about is the scroll one, and a missing look would refuse first.
expect "$GATE_COULD_NOT_RUN" \
  "the 15 Dec reading, which answered false on a pre-scroll rect" \
  "no evidence that the tiles moved" \
  '{"look":"1"}'

# 2. The same reading with what the fixed probe records on a scroll that landed: the tiles moved by
#    the scroll, and the last tile sits inside the box. A state that is genuinely fine passes.
expect "$GATE_PASS" \
  "the same grid with the scroll confirmed and the last tile inside the box" \
  "PASS: at 844x364" \
  '{"look":"1","scrollConfirmed":true,"scrollMovedPx":142,"lastTile":"About ORION","lastTileRectAfter":[212,276],"lastTileAfter":"About ORION 212..276","lastTileReachable":true}'

# 3. A real failure: the scroll landed and the last tile is still below the box. The message carries
#    the rect, so a reader can check the arithmetic instead of trusting the verdict.
expect "$GATE_FAIL" \
  "the scroll confirmed and a tile still below the box" \
  "cannot be brought into view" \
  '{"look":"1","scrollConfirmed":true,"scrollMovedPx":142,"lastTileReachable":false,"bottom_foldBottomN":1,"bottom_foldBottom":["Store 282..346"]}'

# 3b. Tonight's real run: the DOM-last tile is REDLINE, which the grid's CSS order puts at the TOP of the
# scrolled view, and nothing sits below the box. The first version read its verdict from that one element and
# called the grid unreachable; reachability is about the grid, so this is a pass and it must stay one.
expect "$GATE_PASS" \
  "the DOM-last tile above the box and nothing below it" \
  "PASS: at 844x364" \
  '{"look":"1","scrollConfirmed":true,"scrollMovedPx":142,"lastTile":"REDLINE","lastTileRectAfter":[-4,60],"lastTileReachable":true}'

# 4. The probe scrolled, the offset read 142, and the tiles did not move: not a verdict on the page.
expect "$GATE_COULD_NOT_RUN" \
  "a scroll whose offset moved and whose tiles did not" \
  "planted: the tiles never moved" \
  '{"look":"1","scrollConfirmed":false,"scrollMovedPx":0,"lastTileReachable":null,"lastTileWhy":"planted: the tiles never moved"}'

BASE='{"look":"1","scrollConfirmed":true,"scrollMovedPx":142,"lastTile":"About ORION","lastTileRectAfter":[212,276],"lastTileReachable":true}'
PATCH_ICON=$(python3 -c "import json;b=json.loads('''$BASE''');b.update({'top_partialN':1,'top_partial':['Files icon 10..20x4..40 outside its own tile 12..30x6..44']});print(json.dumps(b))")
PATCH_BELOW=$(python3 -c "import json;b=json.loads('''$BASE''');b.update({'bottom_foldBottomN':1,'bottom_foldBottom':['Store 282..346']});print(json.dumps(b))")
PATCH_ABOVE=$(python3 -c "import json;b=json.loads('''$BASE''');b.update({'top_foldTopN':1,'top_foldTop':['Files -30..10']});print(json.dumps(b))")

# 5. An icon outside its own tile is a cut and still fails, and the sentence now names that and not
#    "cut at the grid edge", which read as a claim about the fold.
expect "$GATE_FAIL" \
  "an icon outside its own tile" \
  "outside their own tile" \
  "$PATCH_ICON"

# 6. A tile below the box with the grid scrolled to its end is content the scroll cannot reach: a
#    defect, and named by edge, where until 15 Dec it was one entry in a fold list that meant nothing.
expect "$GATE_FAIL" \
  "a tile below the box at the end of the scroll" \
  "cannot reach them" \
  "$PATCH_BELOW"

# 7. A tile above the box at scroll top is the same defect on the other edge.
expect "$GATE_FAIL" \
  "a tile above the box at scroll top" \
  "above the grid box" \
  "$PATCH_ABOVE"

# 8-11. Each of the four facts a height, a fold count or a boundary verdict belongs to. A reading that
# omits one is refused rather than judged, because two readings that do not name the same four cannot
# be compared - 12 px came from an unstated renderer and 8 against 39 px from an unstated pin set.
expect "$GATE_COULD_NOT_RUN" "a reading with no renderer" "which renderer laid it out" "$BASE" ua
expect "$GATE_COULD_NOT_RUN" "a reading with no pinned app set" "which pinned app set" "$BASE" tiles
expect "$GATE_COULD_NOT_RUN" "a reading with no dock size" "which dock size" "$BASE" dockRow dockPins
expect "$GATE_COULD_NOT_RUN" "a reading with no dock skin" "which dock skin" "$BASE" look

rm -f /tmp/fit-case.json
if [ "$RC" = "0" ]; then echo "PASS: the fit judge refuses what it cannot measure and judges what it can"; fi
exit "$RC"
