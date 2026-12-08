#!/usr/bin/env bash
# Shared device checks a gate runs before it aims a finger at a page.
#
# Source this from a gate script:
#   source "$(dirname "$0")/device-lib.sh"
#   device_assert_no_cling || exit 1
#
# The immersive-mode confirmation is a system window ("Viewing full screen"), not part of the app. It
# holds focus over the top of the screen, so a tap aimed at the page lands on it and the gate records
# a failure that belongs to Android. device-setup.sh turns it off before the app starts; this proves
# it stayed off before the first tap.
device_assert_no_cling() {
  local focus
  focus=$("${ADB:-adb}" shell dumpsys window 2>/dev/null | grep -m1 -E 'mCurrentFocus|mFocusedApp' | tr -d '\r')
  case "$focus" in
    *ImmersiveModeConfirmation*)
      echo "FAIL: the system cling is holding focus, so no tap below would reach the page: $focus"
      return 1
      ;;
  esac
  return 0
}
