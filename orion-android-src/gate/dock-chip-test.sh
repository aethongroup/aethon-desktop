#!/usr/bin/env bash
# The +N chip's verdict, fed readings it did not have to go to a phone for.
#
# The case that matters is the pair: a dock that holds every pin must draw no chip, and a dock that does not
# must draw one whose number is exactly the pins it is not showing. The old row asked the grid's chevron and
# could not reach it once the grid became the app list, so this is the row that replaced it.
set -u
G=$(cd "$(dirname "$0")" && pwd)
J="$G/dock-chip.py"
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

# The control: every pin fits.
case_run "a dock that fits draws no chip" \
  '{"present":false,"text":null,"visible":false,"hit":null,"dock":4,"pins":4,"overflow":{"sw":194,"cw":194}}' 0 \
  "draws no chip"

# A chip on a dock that fits is the control failing: it offers a way to see pins already on screen.
case_run "a chip on a dock that fits is a FAIL" \
  '{"present":true,"text":"+1","visible":true,"hit":true,"dock":4,"pins":4,"overflow":{"sw":194,"cw":194}}' 1 \
  "still draws a +1 chip"

# The real case: 24 pins, six drawn, +18 for the rest, on a dock that says it overflows.
case_run "an overflowing dock with a chip that adds up" \
  '{"present":true,"text":"+18","visible":true,"hit":true,"dock":6,"pins":24,"overflow":{"sw":520,"cw":242}}' 0 \
  "offers +18 for the rest"

case_run "a chip whose number is not the pins it is hiding is a FAIL" \
  '{"present":true,"text":"+12","visible":true,"hit":true,"dock":6,"pins":24,"overflow":{"sw":520,"cw":242}}' 1 \
  "is not the number they are missing"

case_run "an overflowing dock with no chip is a FAIL" \
  '{"present":false,"text":null,"visible":false,"hit":null,"dock":6,"pins":24,"overflow":{"sw":520,"cw":242}}' 1 \
  "draws no +N chip"

case_run "a chip that is not drawn is a FAIL" \
  '{"present":true,"text":"+18","visible":false,"hit":false,"dock":6,"pins":24,"overflow":{"sw":520,"cw":242}}' 1 \
  "not drawn"

case_run "a chip a press cannot land on is a FAIL" \
  '{"present":true,"text":"+18","visible":true,"hit":false,"dock":6,"pins":24,"overflow":{"sw":520,"cw":242}}' 1 \
  "lands on something else"

case_run "no pin count is a could-not-run" \
  '{"present":false,"dock":6,"overflow":{"sw":520,"cw":242}}' 3 "no pin count"
case_run "no dock measurements is a could-not-run" \
  '{"present":false,"pins":24,"dock":6}' 3 "no dock row measurements"
case_run "a page that could not read its dock is a could-not-run" \
  '{"err":"there is no dock on this screen"}' 3 "could not read its own dock"
case_run "an empty reading is a could-not-run" \
  '' 3 "no dock reading was passed"

[ "$RC" -eq 0 ] && echo "dock-chip: every case answered as it should"
exit "$RC"
