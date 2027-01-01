#!/usr/bin/env bash
# The settle row's rule, on planted focused-window lines: a frame is the app's home screen only when the app
# is the window in front.
#
# The defect this exists for: on run 53181094214 the row called the launcher's wallpaper "the home screen on
# the glass", because a stable frame four times the splash's size was the whole of the test. The frame was
# real and large and it was somebody else's screen. The line below is the one that run's device printed.
#
#   bash nur-android-gate/settle-row-test.sh     exit 0 the rule answers both ways, 1 it did not
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG=com.aethon.nur
FAILS=0
CASES=0
ok() { echo "PASS: $1"; }
bad() { echo "FAIL: $1"; FAILS=$((FAILS + 1)); }

# pull the rule out of device.sh rather than copying it: a copy would drift
eval "$(sed -n '/^frame_is_app() {/,/^}/p' "$HERE/device.sh")"

check() {  # $1 = line, $2 = want (app|other)
  CASES=$((CASES + 1))
  local line="$1" want="$2" rc=0
  frame_is_app "$line" || rc=$?
  if [ "$want" = "app" ] && [ "$rc" = "0" ]; then ok "the app's own window is accepted: $line"; return; fi
  if [ "$want" = "other" ] && [ "$rc" != "0" ]; then ok "refused as the app's screen: $line"; return; fi
  bad "wrong answer for: $line (want $want, got rc=$rc)"
}

# the line the failing run printed while the launcher was on the glass
check "mCurrentFocus=Window{2b0e0e2 u0 com.google.android.apps.nexuslauncher/com.android.quickstep.RecentsActivity}" other
check "mCurrentFocus=Window{3af9beb u0 com.aethon.nur/com.aethon.nur.MainActivity}" app
check "mFocusedApp=ActivityRecord{1de94da u0 com.aethon.nur/.MainActivity} t11}" app
check "mCurrentFocus=Window{9f1c2d3 u0 com.android.systemui/StatusBar}" other
check "" other
# a package whose name merely starts with ours is not ours
check "mCurrentFocus=Window{1111111 u0 com.aethon.nurbeta/com.aethon.nurbeta.MainActivity}" other

echo
if [ "$FAILS" != 0 ]; then echo "FAIL: $FAILS of $CASES case(s) did not behave"; exit 1; fi
echo "PASS: $CASES planted case(s)"
