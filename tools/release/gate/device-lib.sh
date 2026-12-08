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

# Tap a coordinate that was measured in CSS pixels.
#
# `input tap` takes device pixels. On the 411-CSS-px emulator the factor is 2.625, so a CSS coordinate
# aimed raw lands at about a third of where it was meant to: the tap misses, the page looks inert, and
# the gate blames the app. The factor is the device's own density, not the density of whichever phone
# the probe was recorded on, so it is read from the device at the moment of the tap.
#
# Use this for any coordinate that came out of the page (getBoundingClientRect, innerWidth, a DOM
# measurement). Coordinates from a uiautomator dump are already device pixels and must not be passed
# through here.
device_tap_css() {
  local x="$1" y="$2" dens dpr dx dy
  if [ -z "$x" ] || [ -z "$y" ]; then
    echo "FAIL: device_tap_css needs both an x and a y in CSS px, got '$x' '$y'"
    return 2
  fi
  dens=$("${ADB:-adb}" shell wm density 2>/dev/null | grep -m1 -oE '[0-9]+' | tr -d '\r')
  case "$dens" in
    ''|*[!0-9]*)
      echo "FAIL: the device did not report its density, so a CSS coordinate cannot be converted to a tap"
      return 1
      ;;
  esac
  dpr=$(awk -v d="$dens" 'BEGIN{printf "%.5f", d/160}')
  dx=$(awk -v v="$x" -v f="$dpr" 'BEGIN{printf "%d", (v*f)+0.5}')
  dy=$(awk -v v="$y" -v f="$dpr" 'BEGIN{printf "%d", (v*f)+0.5}')
  echo "tap: ${x},${y} CSS px -> ${dx},${dy} device px (density ${dens} dpi, factor ${dpr})"
  "${ADB:-adb}" shell input tap "$dx" "$dy"
}
