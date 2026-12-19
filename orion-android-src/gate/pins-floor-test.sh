#!/usr/bin/env bash
# The pin row's floor, fed readings it did not have to go to a phone for.
#
# The case that matters is the third one: the same reading - a launcher that came
# back with 8 tiles out of 24 seeded pins - is a FAIL on a build whose default
# launcher carries eight tiles and a PASS on one whose default carries five. That
# is the floor moving with the default count, and it is the whole reason this
# judge exists: run 50532587544 read 8 tiles against the constant 9, and a build
# whose default set grew to nine would have called the same lost pins a pass.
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

# A launcher that came back carrying its pins.
case_run "pins survived, 24 of 24 on an 8-tile default" \
  '{"late_tiles":24,"soon_tiles":24,"pinned":24,"default":8}' 0 \
  "PASS: a pinned launcher survives the app being killed"

# The reading run 50532587544 produced.
case_run "the same 8 tiles on an 8-tile default is the lost-pin FAIL" \
  '{"late_tiles":8,"soon_tiles":8,"pinned":24,"default":8}' 1 \
  "a pinned launcher does not survive the app being killed"

# The floor moves: one reading, two defaults, two verdicts.
case_run "8 tiles on a 5-tile default passes, because the floor moved" \
  '{"late_tiles":8,"soon_tiles":8,"pinned":24,"default":5}' 0 \
  "floor 6 on a 5-tile default"
case_run "9 tiles on an 8-tile default passes on the next floor up" \
  '{"late_tiles":9,"soon_tiles":9,"pinned":24,"default":8}' 0 \
  "floor 9 on a 8-tile default"
case_run "9 tiles on a 10-tile default fails, because the default grew past it" \
  '{"late_tiles":9,"soon_tiles":9,"pinned":24,"default":10}' 1 \
  "a launcher nobody pinned carries 10"

# The flush window is named, not called a defect.
case_run "late survives and soon does not is a caveat, not a fail" \
  '{"late_tiles":24,"soon_tiles":8,"pinned":24,"default":8}' 0 \
  "PASS with a caveat"

# A missing input is a could-not-run, never a pass.
case_run "no default count is a could-not-run" \
  '{"late_tiles":24,"soon_tiles":24,"pinned":24}' 3 \
  "no default tile count"
case_run "no late reading is a could-not-run" \
  '{"soon_tiles":24,"pinned":24,"default":8}' 3 \
  "no tile count after the 10s wait"
case_run "no seeded pins is a could-not-run" \
  '{"late_tiles":8,"soon_tiles":8,"pinned":0,"default":8}' 3 \
  "seeded no pins"
case_run "a launcher with no tiles at all is a could-not-run" \
  '{"late_tiles":8,"soon_tiles":8,"pinned":24,"default":0}' 3 \
  "no default count to derive a floor from"
case_run "an empty reading is a could-not-run" \
  '' 3 \
  "passed no reading to the pin judge"

[ "$RC" -eq 0 ] && echo "pins-floor: every case answered as it should"
exit "$RC"
