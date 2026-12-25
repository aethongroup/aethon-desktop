#!/usr/bin/env bash
# Contracts 4 and 5, the loop: the screen decides whether the phone is unlocked, and a phone that will not
# unlock fails the run rather than reporting a FAIL verdict about the app.
#
# Why this is a file rather than five lines inside device_ready(). The lines could not be run without a device,
# so nothing could prove them, and the rule they carry was bought twice over - runs 48012173656 and 48013268947
# photographed "Swipe up to unlock" with the app focused and isKeyguardShowing=false, and a later gate
# reported FAIL about CORTEX on a phone it had never unlocked. Here the loop is a function a fixture can drive
# with a fake adb and a real dump file.
#
# keyguard_settle uses the caller's adb, ui_dump, note and fail. It returns 0 as soon as the screen is out of
# the lock screen, and calls fail (so the run exits non-zero through verdict_exit) after five attempts.
keyguard_settle() {
  local i kg_out kg_rc dump=${KG_DUMP:-ev/ui-ready.xml} swipe ready=0
  # THE PHASE THAT RUNS FIRST RUNS BEFORE THE DEVICE IS READY, AND UNTIL IT IS, THE LOCK IS A COIN FLIP.
  # Measured 2026-12-25 (runs 51805287594, 51806669598, 51807543635): in the first phase the same emulator
  # failed all five unlocks, three runs in a row, and one phase later cleared on the FIRST attempt. The first
  # phase starts within seconds of the emulator booting, which is why its dumps all read the same credential
  # screen. So the phase waits, bounded, for boot to complete AND for the screen to be out of its lock before
  # it attempts anything: a bounded wait costs nothing against a five-minute run, and it replaces a guess with
  # a precondition. It falls through rather than failing: a device still locked after the budget gets the
  # ordinary five attempts, and those say what they see.
  local waited=0 budget=${KG_READY_BUDGET:-120} boot="" dis=""
  while [ "$waited" -lt "$budget" ]; do
    boot=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d ' \r')
    if [ "$boot" = "1" ]; then
      # THE LEVER IS THE LOCK SETTING, NOT THE CLOCK. Measured 2026-12-25 (run 51808721763): the wait ran its
      # full 120s, sys.boot_completed was already 1, and the screen still said "password" at every one of the
      # five attempts - while the NEXT phase of the same run, on the same emulator, cleared the lock on its
      # first attempt. Boot time was never the difference. `locksettings set-disabled true` runs once before
      # this loop, and on a device that has only just booted its answer can be a no-op that applies later; so
      # it is re-asserted here, with its answer recorded, instead of being asked once and trusted.
      if [ $((waited % 15)) -eq 0 ]; then
        dis=$(adb shell locksettings set-disabled true 2>&1 | tr -d '\r' | head -1)
        note "locksettings set-disabled true (again, at ${waited}s): ${dis:-no answer}"
      fi
      ui_dump ready
      kg_out=$(python3 "$(dirname "${BASH_SOURCE[0]}")/keyguard-verdict.py" "$dump" 2>&1); kg_rc=$?
      if [ "$kg_rc" = "1" ]; then
        note "the device was ready before any swipe: boot completed and out of its lock screen after ${waited}s"
        return 0
      fi
    fi
    sleep 5
    waited=$((waited + 5))
  done
  note "the device was not ready after ${budget}s (sys.boot_completed=${boot:-unreadable}, locksettings said '${dis:-nothing}'), so the swipe loop below runs"
  # The gesture comes from the size the device reports, not from a literal that only makes sense on a
  # 1080-wide screen - see kg-swipe.sh, and its self-test, for why.
  . "$(dirname "${BASH_SOURCE[0]}")/kg-swipe.sh"
  # A TOOL THIS LOOP READS A NUMBER OUT OF, ASSERTED FIRST. The derivation below swallows its failure on
  # purpose - a device that answers no size is a device the key events still have to unlock - but a runner
  # with no adb is not that case, and it would have arrived here as "the device did not answer wm size".
  command -v adb >/dev/null 2>&1 || fail "adb is not on this runner, so the screen size could not be read and the unlock swipe was not derived"
  swipe=$(adb shell wm size 2>/dev/null | tr -d '\r' | kg_swipe_from_size) || swipe=""
  if [ -z "$swipe" ]; then
    note "the device did not answer wm size with a size, so the unlock swipe was not derived and only the key events are sent"
  else
    note "the unlock swipe is derived from the size the device reports: $swipe"
  fi
  # A KEYGUARD WITH A CREDENTIAL ON IT CANNOT BE SWIPED AWAY. Run 51605353717 read the same dump five times
  # ("the screen still says \"password\"") while the derived swipe was correct: the device had a credential on
  # its lock screen. Turning the lock off is the device-state fix, and its answer is recorded.
  local lockout
  lockout=$(adb shell locksettings set-disabled true 2>&1 | tr -d '\r' | head -1)
  note "locksettings set-disabled true: ${lockout:-no answer}"
  # A CREDENTIAL KEYGUARD THAT IS ALREADY ON THE GLASS IS NOT SWIPED AWAY, AND TURNING THE LOCK OFF ONLY
  # DECIDES WHAT THE NEXT DRAW SHOWS. Measured 2026-12-25 (gate run 51810842886): the perms phase read
  # "the screen still says password" five times, 16:04:17Z to 16:04:34Z, while `locksettings set-disabled
  # true` answered "Lock screen disabled set to true" at every one of the eight times the readiness wait
  # asked it - and then the same phase launched the app and found it focused with 72 nodes and no sheet.
  # So the device was out of its lock a minute later, and none of those five swipes did it. What differs
  # is that the display was drawn again. Each attempt therefore puts the display to sleep and wakes it,
  # which forces that draw, and the answer of each is recorded like every other device call here.
  for i in 1 2 3 4 5; do
    adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_SLEEP >/dev/null 2>&1 || true
    sleep 1
    adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
    adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
    adb shell input keyevent 82 >/dev/null 2>&1 || true
    [ -n "$swipe" ] && adb shell input swipe $swipe >/dev/null 2>&1 || true
    sleep "${KG_SLEEP:-2}"
    ui_dump ready
    kg_record_state "$i" "${swipe:-none}"
    # A CLOCK ON EVERY ATTEMPT, because the question is not only "was it locked" but "was it locked when the
    # app ANR'd". Measured 2026-12-25 (gate run 51806669598): the same emulator failed all five unlocks in one
    # phase and cleared on the first attempt in the next, and with no timestamps nobody could tell whether the
    # ANR logged in the first phase came before or after an unlock. UTC, to line up with the device log.
    note "attempt $i at $(date -u +%Y-%m-%dT%H:%M:%SZ)"
    # Contract 4: the screen is asked, not the window manager. A dump that still says "Swipe up to unlock" is
    # a locked phone whatever the flags say; a dump that cannot be read is not an unlocked one either.
    kg_out=$(python3 "$(dirname "${BASH_SOURCE[0]}")/keyguard-verdict.py" "$dump" 2>&1); kg_rc=$?
    case "$kg_rc" in
      0) if [ "$ready" = "1" ]; then note "the keyguard came back after it had been dismissed (attempt $i) - a re-lock, not a swipe that missed: $kg_out"; else note "the lock screen is still up (attempt $i): $kg_out"; fi; continue ;;
      1) note "the device is out of its lock screen after $i attempt(s)"; ready=1; return 0 ;;
      *) note "the screen could not be read (attempt $i): $kg_out"; continue ;;
    esac
  done
  fail "the lock screen was still up after five unlocks, so what this step exists to measure was not measured: the app coming up from an unlocked phone. Steps that run later measure their own subject, and this sentence is not a verdict on them"
  return 1
}
