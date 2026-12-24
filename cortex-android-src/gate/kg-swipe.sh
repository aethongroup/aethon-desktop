#!/usr/bin/env bash
# The unlock gesture, derived from the size the device reports.
#
# The loop used a literal "input swipe 540 1800 540 600", which is a 1080-wide gesture. On 2026-12-24 four
# CORTEX device-gate runs in a row failed with "the lock screen was still up after five unlocks" while the
# same gate was green ten hours earlier, and nothing in the run said what size the phone was or what the
# keyguard reported - so the one difference between the green run and the reds was the one thing not written
# down. Deriving the gesture from `wm size` makes it the same gesture on a 1080-wide phone and on a 540-wide
# capture, and recording the state makes the next failure say what it saw.
#
# kg_swipe_from_size takes `wm size` output on stdin and prints "x y1 x y2 250", or nothing when the answer
# is not a size. Override size wins: when the gate has set one, that is what is on the glass.
kg_swipe_from_size() {
  local size w h
  size=$(grep -E '^(Override|Physical) size:' | tail -1 | sed 's/.*size: *//' | tr -d '\r')
  [ -n "$size" ] || return 1
  w=${size%x*}; h=${size#*x}
  case "$w$h" in ''|*[!0-9]*) return 1 ;; esac
  echo "$((w / 2)) $((h * 80 / 100)) $((w / 2)) $((h * 25 / 100)) 250"
}

# kg_record_state <attempt> <swipe>: what the emulator says at this attempt, appended to the run's evidence.
kg_record_state() {
  local attempt=$1 swipe=${2:-none} out=${KG_STATE:-ev/keyguard-state.txt}
  mkdir -p "$(dirname "$out")" 2>/dev/null || true
  {
    echo "attempt $attempt"
    echo "  wm size: $(adb shell wm size 2>/dev/null | tr -d '\r' | paste -sd' ' -)"
    echo "  wm density: $(adb shell wm density 2>/dev/null | tr -d '\r' | paste -sd' ' -)"
    echo "  keyguard flags: $(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -iE 'mDreamingLockscreen|KeyguardShowing|mShowingLockscreen' | head -2 | paste -sd' ' -)"
    echo "  swipe: $swipe"
  } >> "$out"
}

# A self-test so the derivation is proved without a device, and so a change to it cannot send a swipe off the
# screen on one size and not another.
if [ "${BASH_SOURCE[0]}" = "${0}" ]; then
  if [ "${1:-}" = "--self-test" ]; then
    fails=0
    check() { local got; got=$(printf '%s\n' "$1" | kg_swipe_from_size); if [ "$got" = "$2" ]; then echo "ok    [$1] -> ${got:-<none>}"; else fails=$((fails+1)); echo "FAIL  [$1] -> '${got:-<none>}', wanted '$2'"; fi; }
    check "Physical size: 1080x2400" "540 1920 540 600 250"
    check "Physical size: 1080x2400
Override size: 540x960" "270 768 270 240 250"
    check "Physical size: 720x1600" "360 1280 360 400 250"
    check "" ""
    check "Physical size: unknown" ""
    [ "$fails" -eq 0 ] && { echo; echo "5 cases, all correct"; exit 0; }
    echo; echo "$fails case(s) failing"; exit 1
  fi
  echo "usage: kg-swipe.sh --self-test (it is a library: source it to use kg_swipe_from_size)"
  exit 3
fi
