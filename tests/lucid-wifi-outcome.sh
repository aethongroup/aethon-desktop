#!/usr/bin/env bash
# The Wi-Fi ending classifier, taken out of the gate itself rather than copied from it.
#
# The gate used to say "Wi-Fi never came on: the task did not do the thing it says it does" for two
# opposite facts: the app pressed the switch and the state did not move, and the app ended by handing the
# tap to the person. The first is a defect; the second is a design. A gate that cannot tell them apart
# reports a red for a build that did what it says it does, which is how 1.9.95 was read as broken.
#
# This test reads the function out of lucid-android-src/gate/control-gate.sh with sed, so it tests the code
# that ships. A copy here would pass while the gate was wrong.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
GATE="$HERE/../lucid-android-src/gate/control-gate.sh"
FAILS=0
CASES=0

eval "$(sed -n '/^wifi_outcome()/,/^}/p' "$GATE")"
if ! declare -F wifi_outcome >/dev/null; then
  echo "FAIL: wifi_outcome could not be read out of $GATE, so nothing here tested the gate"
  exit 1
fi

check() { # name expected ending_line wifi_on
  local name="$1" want="$2" line="$3" on="$4" got
  CASES=$((CASES+1))
  got=$(wifi_outcome "$line" "$on")
  if [ "$got" = "$want" ]; then
    echo "PASS: $name -> $got"
  else
    echo "FAIL: $name -> $got, wanted $want (line: ${line:-empty}, wifi_on=$on)"
    FAILS=$((FAILS+1))
  fi
}

check "the app pressed it and the Wi-Fi came on" TURNED_ON "task ended done: Wi-Fi is on." 1
check "the app ended done and the Wi-Fi stayed off" PRESSED_NOOP "task ended done: Wi-Fi is on." 0
check "the app handed the tap to the person" FALLBACK "task ended done: The Wi-Fi panel is still open. Tap the switch when you are ready." 0
check "the app handed the tap to the person, at 360" FALLBACK "task ended done: Tap the switch when you are ready." 0
check "the app failed to find the switch" APP_FAILED "task ended failed: Could not find the Wi-Fi switch on this screen." 0
check "the app could not take a press" APP_FAILED "task ended failed: The Wi-Fi switch would not take a press." 0
check "no ending line at all" UNKNOWN "" 0
check "an unreadable ending is not a press that failed" UNKNOWN "task ended unreadable: Could not read the screen, so I could not finish." 0

echo
if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS of $CASES cases do not hold"; exit 1; fi
echo "PASS: all $CASES endings are classified, and the fallback is never counted as a press that failed"
exit 0
