#!/usr/bin/env bash
# Replay captured dumps through the row that reads them.
#
# A planted string tests the matcher you wrote. A captured dump tests the row you shipped, and only the
# second would have caught any of the three instrument defects the Nur back row had on 10 Dec without
# burning an emulator run each time - the last of them printed the app in front in its own evidence and
# then said the app had gone.
#
# The dumps in fixtures/ are the real output shape from run 48458918430, where the row was wrong. The
# functions under test are lifted out of gate.sh rather than copied, so the test cannot drift from the row.
#
#   bash nur-android-src/gate/focus-fixture-test.sh    exit 0 only if every replay reads right
set -uo pipefail
here=$(dirname "${BASH_SOURCE[0]}")
PKG=com.aethon.nur
FOCUS_READ=yes; FOCUS_WHY=""
# Lift the real in_front out of the gate.
eval "$(sed -n '/^in_front() {/,/^}/p' "$here/gate.sh")"
[ "$(type -t in_front)" = function ] || { echo "FAIL: in_front was not lifted out of gate.sh"; exit 1; }

FIX=""
adb() { if [ -n "$FIX" ]; then cat "$FIX"; else return 1; fi; }

bad=0
check() { # <fixture> <want: in|out|unread> <why>
  local f=$1 want=$2 why=$3 got
  FIX="$here/fixtures/$f"
  FOCUS_READ=yes; FOCUS_WHY=""
  if in_front; then got=in; else
    if [ "${FOCUS_READ:-yes}" = no ]; then got=unread; else got=out; fi
  fi
  if [ "$got" = "$want" ]; then
    printf '  ok    %-34s -> %s (%s)\n' "$f" "$got" "$why"
  else
    printf '  FAIL  %-34s -> %s, wanted %s (%s)\n' "$f" "$got" "$want" "$why"; bad=$((bad+1))
  fi
}
check focus-app-real.txt            in     "the dump from 48458918430 that the row called 'left' - the app was in front"
check focus-app-other-activity.txt  in     "the same app in a different activity is still the app in front"
check focus-other-app.txt           out    "another app in front is not this app"
check focus-permission-dialog.txt   out    "a permission dialog in front is not this app"
check focus-empty.txt               unread "no window list read is not 'left' - it is nothing decided"

if [ "$bad" -gt 0 ]; then echo "FAIL: $bad replay(s) read wrong"; exit 1; fi
echo "VERDICT PASS [focus fixture] every captured dump reads the way the evidence shows, including the one that was wrong"
