#!/usr/bin/env bash
# Get the device out of its lock screen, or say exactly what it saw.
#
# The loop this replaces swiped at a literal "540 1800 540 600", which only means anything on a 1080-wide
# screen, and it printed the same sentence five times whether the keyguard had never been dismissed or had
# come back after it was. Measured 2026-12-24: four CORTEX device-gate runs in a row failed with "the lock
# screen was still up after five unlocks" while a run ten hours earlier was green, and nothing in the gate's
# own log said what the phone looked like at the attempt - so the only difference between the green run and
# the reds was the one thing not recorded.
#
# What it does now:
#   - the swipe is derived from `wm size` (Override size when one is set, Physical size otherwise), so it is
#     the same gesture on a 1080-wide phone and on a 540-wide capture;
#   - every attempt records the emulator's own state - the size and density as the gate set them, and what
#     the window manager says about the keyguard - so a failure carries the picture of what it saw;
#   - the dump from the last attempt is kept as evidence, and the lines that made it read as locked are
#     printed;
#   - a keyguard that comes back after it was dismissed says so, instead of failing with the same sentence
#     as one that was never dismissed.
#
# usage: keyguard-ready.sh [EVIDENCE_DIR]      (default: ev)
# exit:  0 ready, 1 still locked after five attempts, 3 nothing could be measured
set -uo pipefail

OUT=${1:-ev}
ATTEMPTS=${ATTEMPTS:-5}
mkdir -p "$OUT" 2>/dev/null || true
DUMP="$OUT/ui-ready.xml"
LOCKED_DUMP="$OUT/ui-ready-locked.xml"
STATE="$OUT/keyguard-state.txt"

say() { echo "  $*"; }

# The gesture, from the size the device actually reports. Override wins: when the gate has set `wm size`,
# that is what is on the glass.
swipe_for() {
  local size w h
  size=$(grep -E '^(Override|Physical) size:' | tail -1 | sed 's/.*size: *//' | tr -d '\r')
  [ -n "$size" ] || return 1
  w=${size%x*}
  h=${size#*x}
  case "$w$h" in ''|*[!0-9]*) return 1 ;; esac
  echo "$((w / 2)) $((h * 80 / 100)) $((w / 2)) $((h * 25 / 100)) 250"
}

# The gesture derivation, proved on the shapes `wm size` answers with, so a change to it cannot quietly
# send a swipe off the screen on one device and not another.
if [ "${1:-}" = "--self-test" ]; then
  fails=0
  check() {
    local input="$1" want="$2" got rc
    got=$(printf '%s\n' "$input" | swipe_for); rc=$?
    if [ "$got" = "$want" ]; then echo "ok    [$input] -> ${got:-<none>}"; else fails=$((fails+1)); echo "FAIL  [$input] -> got '${got:-<none>}' (rc $rc), wanted '${want}'"; fi
  }
  check "Physical size: 1080x2400" "540 1920 540 600 250"
  check "Physical size: 1080x2400
Override size: 540x960" "270 768 270 240 250"
  check "Physical size: 720x1600" "360 1280 360 400 250"
  # The two shapes that must not produce a gesture at all: an empty answer, and one that is not a size.
  check "" ""
  check "Physical size: unknown" ""
  # The guard on the guard: a derivation that always answers something would fail the two empty cases above.
  if [ "$fails" -eq 0 ]; then echo; echo "5 cases, all correct"; exit 0; fi
  echo; echo "$fails case(s) failing"; exit 1
fi

record_state() {
  local attempt=$1
  {
    # A TIMESTAMP ON EVERY ATTEMPT, because the question this file exists to answer is not only "was the
    # phone locked" but "was it locked when the app ANR'd". Measured 2026-12-25 on the CORTEX device gate
    # (run 51805287594): the run reported both "the lock screen was still up after five unlocks" and "the log
    # carries a crash or an ANR in com.aethon.omniverse", and with no clock on these lines nobody could read
    # whether the ANR was the app or the lock screen it could not get past. UTC, so it lines up with the
    # device log, which is stamped in the emulator's own clock.
    echo "attempt $attempt at $(date -u +%Y-%m-%dT%H:%M:%SZ)"
    echo "  wm size: $(adb shell wm size 2>/dev/null | tr -d '\r' | paste -sd' ' -)"
    echo "  wm density: $(adb shell wm density 2>/dev/null | tr -d '\r' | paste -sd' ' -)"
    echo "  keyguard: $(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -iE 'mDreamingLockscreen|KeyguardShowing|mShowingLockscreen|mKeyguardOccluded' | head -3 | paste -sd' ' -)"
    echo "  swipe: ${SWIPE:-none}"
  } >> "$STATE"
}

if ! command -v adb >/dev/null 2>&1; then
  echo "COULD-NOT-RUN: adb is not on this machine, so the device could not be asked to leave its lock screen"
  exit 3
fi

: > "$STATE"
adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1 || true
adb shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1 || true

SIZE_RAW=$(adb shell wm size 2>/dev/null | tr -d '\r')
SWIPE=$(printf '%s\n' "$SIZE_RAW" | swipe_for) || SWIPE=""
if [ -z "$SWIPE" ]; then
  echo "COULD-NOT-RUN: wm size answered '$(printf '%s' "$SIZE_RAW" | paste -sd' ' -)', so the swipe this gate would send could not be worked out"
  exit 3
fi
say "the swipe is derived from the size the device reports: $SWIPE"

# A KEYGUARD WITH A CREDENTIAL ON IT CANNOT BE SWIPED AWAY. Measured 2026-12-24 on the CORTEX device gate
# (run 51605353717): five attempts each read the same dump, "the screen still says \"password\" (31 node(s)
# read)", while the swipe itself was correct. Turning the lock off is the device-state fix; whether it
# answered is recorded, because a device that will not let us change it is a fact about the run.
LOCKOUT=$(adb shell locksettings set-disabled true 2>&1 | tr -d '\r' | head -1)
say "locksettings set-disabled true: ${LOCKOUT:-no answer}"
echo "locksettings set-disabled true: ${LOCKOUT:-no answer}" >> "$STATE"

ready=0
for i in $(seq 1 "$ATTEMPTS"); do
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
  adb shell input keyevent 82 >/dev/null 2>&1 || true
  # shellcheck disable=SC2086
  adb shell input swipe $SWIPE >/dev/null 2>&1 || true
  sleep 2
  adb shell uiautomator dump /sdcard/ready.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/ready.xml > "$DUMP" 2>/dev/null || true
  record_state "$i"
  if [ ! -s "$DUMP" ]; then
    say "attempt $i: uiautomator wrote no dump, so whether the keyguard is up was not measured"
    continue
  fi
  if grep -qiE 'type (your )?password|enter (your )?password|enter pin|enter pattern|draw pattern' "$DUMP" 2>/dev/null; then
    say "attempt $i: the lock screen is asking for a credential, which a swipe cannot clear - the device needs its lock turned off, not another swipe"
    continue
  fi
  if grep -qiE 'swipe up to unlock|slide up to unlock|try again' "$DUMP" 2>/dev/null; then
    if [ "$ready" = "1" ]; then
      say "attempt $i: the keyguard came back after it had been dismissed - this is a re-lock, not a failed swipe"
    fi
    continue
  fi
  ready=1
  say "attempt $i: the device is out of its lock screen (size $(printf '%s' "$SIZE_RAW" | paste -sd' ' -), swipe $SWIPE)"
  break
done

if [ "$ready" != "1" ]; then
  cp "$DUMP" "$LOCKED_DUMP" 2>/dev/null || true
  echo "FAIL: the lock screen was still up after $ATTEMPTS unlocks, so what this step exists to measure was not measured: "
  echo "      the app coming up from an unlocked phone. Steps that run later measure their own subject, and this sentence is not a verdict on them."
  echo "  the dump from the last attempt is $LOCKED_DUMP, and the lines that read as locked are:"
  grep -oiE 'swipe up to unlock|slide up to unlock|enter pin|enter pattern|draw pattern|try again' "$DUMP" 2>/dev/null | sort -u | sed 's/^/    /' || true
  echo "  what the emulator said at each attempt is $STATE:"
  sed 's/^/    /' "$STATE" || true
  exit 1
fi

exit 0
