#!/usr/bin/env bash
# The pin row's verdict, fed readings it did not have to go to a phone for.
#
# The case that matters is the fourth one: a launcher that comes back with eight
# tiles - the same count a launcher nobody pinned carries - while the store still
# holds all 24 seeded ids and the dock carries six plus a +18 chip. That reading
# is a PASS, and until 2026-12-19 this row called it lost pins, because it was
# counting tiles. The other cases keep the two failure modes apart: a store that
# lost the ids is the WebView's storage, a store that held them while the dock
# came back short is the dock failing to draw what it was given.
set -u
G=$(cd "$(dirname "$0")" && pwd)
J="$G/pins-floor.py"
RC=0

case_run() {  # <label> <json> <want exit> <must appear in the output>
  local label=$1 json=$2 want=$3 must=$4 got out
  out=$(printf '%s' "$json" | python3 "$J" 2>&1); got=$?
  if [ "$got" -eq "$want" ] && printf '%s' "$out" | grep -qF -- "$must"; then
    echo "PASS: $label -> exit $got, and it says: $(printf '%s' "$out" | grep -F -- "$must" | head -1 | cut -c1-110)"
  else
    echo "FAIL: $label -> exit $got (wanted $want), and it does not say \"$must\":"
    printf '%s\n' "$out" | sed 's/^/    /'
    RC=1
  fi
}

SEEDED24='["files","term","notes","set","mon","calc","about","edit","browser","clock","weather","privacy","product","pdf","img","media","a","b","c","d","e","f","g","h"]'

# The pins came back and the dock draws every one of them.
case_run "every pin back on the dock, no chip needed" \
  "{\"seeded\":$SEEDED24,\"late\":{\"tiles\":24,\"store\":$SEEDED24,\"dock\":$SEEDED24,\"chip\":null},\"soon\":{\"tiles\":24},\"default\":8}" \
  0 "the store still holds all 24 seeded ids"

# The reading run 50532587544 produced, which the old row called lost pins.
case_run "eight tiles, store intact, six pins plus a +18 chip is a PASS" \
  "{\"seeded\":$SEEDED24,\"late\":{\"tiles\":8,\"store\":$SEEDED24,\"dock\":[\"files\",\"term\",\"notes\",\"set\",\"mon\",\"calc\"],\"chip\":\"+18\"},\"soon\":{\"tiles\":8},\"default\":8}" \
  0 "dock draws 6 of them plus +18"

# A store that lost the ids: the WebView's storage, named as such.
case_run "a store that came back empty is a storage failure" \
  "{\"seeded\":$SEEDED24,\"late\":{\"tiles\":8,\"store\":null,\"dock\":[\"files\"],\"chip\":null},\"soon\":{\"tiles\":8},\"default\":8}" \
  1 "the shell's store after the restart"

# The store held them and the dock did not draw them: a different owner.
case_run "a store that held them with a short dock is the dock's failure" \
  "{\"seeded\":$SEEDED24,\"late\":{\"tiles\":8,\"store\":$SEEDED24,\"dock\":[\"files\",\"term\"],\"chip\":null},\"soon\":{\"tiles\":8},\"default\":8}" \
  1 "what did not is the dock drawing them"

# The tile count decides nothing: the same store and dock pass at any tile count.
case_run "the tile count does not decide the row" \
  "{\"seeded\":$SEEDED24,\"late\":{\"tiles\":31,\"store\":$SEEDED24,\"dock\":[\"files\",\"term\",\"notes\",\"set\",\"mon\",\"calc\"],\"chip\":\"+18\"},\"soon\":{\"tiles\":31},\"default\":8}" \
  0 "the 10s restart came back with 31 tiles against a default launcher of 8"

# A missing input is a could-not-run, never a pass.
case_run "no seeded ids is a could-not-run" \
  '{"seeded":[],"late":{"tiles":8,"store":[],"dock":[],"chip":null},"soon":{"tiles":8},"default":8}' 3 \
  "seeded no pins"
case_run "no 10s reading is a could-not-run" \
  "{\"seeded\":$SEEDED24,\"soon\":{\"tiles\":8},\"default\":8}" 3 \
  "the 10s restart gave no reading"
case_run "no 3s reading is a could-not-run" \
  "{\"seeded\":$SEEDED24,\"late\":{\"tiles\":8,\"store\":$SEEDED24,\"dock\":$SEEDED24,\"chip\":null},\"default\":8}" 3 \
  "the 3s restart gave no reading"
case_run "no default count is a could-not-run" \
  "{\"seeded\":$SEEDED24,\"late\":{\"tiles\":8,\"store\":$SEEDED24,\"dock\":$SEEDED24,\"chip\":null},\"soon\":{\"tiles\":8}}" 3 \
  "no default count"
case_run "a page that raised while being read is a could-not-run" \
  "{\"seeded\":$SEEDED24,\"late\":{\"tiles\":8,\"err\":\"pins is not defined\"},\"soon\":{\"tiles\":8},\"default\":8}" 3 \
  "the page raised while the row read the pins"
case_run "an empty reading is a could-not-run" \
  '' 3 \
  "passed no reading to the pin judge"

[ "$RC" -eq 0 ] && echo "pins-floor: every case answered as it should"
exit "$RC"
