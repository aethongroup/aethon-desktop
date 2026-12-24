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
  local i kg_out kg_rc dump=${KG_DUMP:-ev/ui-ready.xml}
  for i in 1 2 3 4 5; do
    adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
    adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
    adb shell input keyevent 82 >/dev/null 2>&1 || true
    adb shell input swipe 540 1800 540 600 250 >/dev/null 2>&1 || true
    sleep "${KG_SLEEP:-2}"
    ui_dump ready
    # Contract 4: the screen is asked, not the window manager. A dump that still says "Swipe up to unlock" is
    # a locked phone whatever the flags say; a dump that cannot be read is not an unlocked one either.
    kg_out=$(python3 "$(dirname "${BASH_SOURCE[0]}")/keyguard-verdict.py" "$dump" 2>&1); kg_rc=$?
    case "$kg_rc" in
      0) note "the lock screen is still up (attempt $i): $kg_out"; continue ;;
      1) note "the device is out of its lock screen after $i attempt(s)"; return 0 ;;
      *) note "the screen could not be read (attempt $i): $kg_out"; continue ;;
    esac
  done
  fail "the lock screen was still up after five unlocks, so nothing measured after this is the app"
  return 1
}
