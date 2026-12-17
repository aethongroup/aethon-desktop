#!/usr/bin/env bash
# style-shots.sh - one APK, as many looks as there are token sets.
#
# Why this exists: twenty looks should not cost twenty builds. Theme.java answers every colour through a
# token, and a debuggable build reads a token file at launch, so the same APK can be photographed in
# every look a person might choose. This script is the photographing half of that: for each token set it
# writes the file into the app's own files directory, relaunches, and captures the first screen.
#
#   bash stash-android-gate/style-shots.sh [token-set directory, default stash-android-gate/styles]
#
# A frame is only named after a style when the app itself said it read that style. The app logs
# "style: <name>, N token(s)" on every launch; a frame with no such line is written as
# ev/style-UNPROVEN-<name>.png and counted as unproven, because a picture whose tokens may never have
# been read is a picture of the default look with a hopeful file name. The default look is shot first,
# with no token file at all, so every other frame has something to be compared against - and a token set
# that produces pixels identical to the default is reported as one that changed nothing.
#
# This runs on the booted emulator inside the emulator action's script, so it must be called from there
# (the action tears the emulator down when its step ends). Nothing here decides a gate verdict: it
# writes frames and prints what it measured.
set -uo pipefail

DIR="${1:-stash-android-gate/styles}"
OUT=ev
mkdir -p "$OUT"

say() { printf '%s\n' "$*"; }

# The package and its launchable activity are read from the installed APK rather than assumed: a wrong
# package here would photograph nothing and read as "the app ignored the token file".
PKG=$(adb shell dumpsys package com.aethon.stash 2>/dev/null | tr -d '\r' | sed -n 's/^ *Package \[\(.*\)\].*/\1/p' | head -1)
[ -n "${PKG:-}" ] || PKG=com.aethon.stash
ACT=$(adb shell "cmd package resolve-activity --brief $PKG" 2>/dev/null | tr -d '\r' | tail -1)
case "${ACT:-}" in
  */*) : ;;
  *) ACT="$PKG/.MainActivity" ;;
esac
say "=== style shots: $PKG/$ACT, token sets from $DIR"

shot() { # $1 = label -> ev/style-<label>.png, and the app's own line about what it read
  local label="$1"
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
  sleep 6
  adb exec-out screencap -p > "$OUT/style-$label.png" 2>/dev/null
  local sz
  sz=$(stat -c%s "$OUT/style-$label.png" 2>/dev/null || echo 0)
  if [ "${sz:-0}" -lt 1000 ]; then
    say "NOT MEASURED: the frame for '$label' came back $sz bytes, so there is no photograph of that look" >&2
    return 1
  fi
  adb logcat -d -s STASH:I 2>/dev/null | tr -d '\r' | grep -m1 'style:' || true
  return 0
}

# The default look first, with no token file: the thing every other frame is compared against.
adb shell "run-as $PKG rm -f files/style.json" >/dev/null 2>&1 || true
say "--- default (no token file)"
shot default || exit 0
DEFAULT_SHA=$(sha256sum "$OUT/style-default.png" | cut -d' ' -f1)
say "default frame: $DEFAULT_SHA"

THEME=stash-android-src/app/src/com/aethon/stash/Theme.java
CAPTURED=0; UNPROVEN=0; UNCHANGED=0; REJECTED=0; TOTAL=0
for f in "$DIR"/*.json; do
  [ -f "$f" ] || continue
  TOTAL=$((TOTAL + 1))
  name=$(basename "$f" .json)
  # Readability first, because a look that cannot be read is not a look: the pairs the tokens produce are
  # measured in both modes before anything is photographed, and a set that takes any of them below its floor
  # is photographed for the record but never counted as proven.
  CONTRAST=$(python3 stash-android-gate/style-contrast.py "$THEME" "$f" 2>&1)
  CRC=$?
  say "--- $name"
  printf '%s\n' "$CONTRAST" | grep -E 'PASS:|REJECTED:|COULD-NOT-MEASURE:' | sed 's/^/  /'
  if ! adb shell "run-as $PKG sh -c 'cat > files/style.json'" < "$f" >/dev/null 2>&1; then
    say "NOT MEASURED: '$name' could not be written into $PKG's files directory (run-as refused), so that look was not photographed"
    continue
  fi
  LINE=$(shot "$name" | tail -1)
  if [ -z "${LINE:-}" ]; then
    # The app never said it read a style. Either the build has no token layer or the file did not reach
    # it; both are "the frame is not that look", so it is renamed rather than published under the name.
    mv "$OUT/style-$name.png" "$OUT/style-UNPROVEN-$name.png" 2>/dev/null || true
    say "UNPROVEN: '$name' produced a frame and the app never said it read a style, so it is kept as style-UNPROVEN-$name.png and is not that look"
    UNPROVEN=$((UNPROVEN + 1))
    continue
  fi
  say "the app says: $LINE"
  case "$LINE" in
    *"$name"*) : ;;
    *) say "UNPROVEN: the app read a style and named it '$(printf '%s' "$LINE" | sed 's/^.*style: //')', not '$name', so this frame is not filed as '$name'"
       mv "$OUT/style-$name.png" "$OUT/style-UNPROVEN-$name.png" 2>/dev/null || true
       UNPROVEN=$((UNPROVEN + 1)); continue ;;
  esac
  if [ "$CRC" -ne 0 ]; then
    mv "$OUT/style-$name.png" "$OUT/style-CONTRAST-$name.png" 2>/dev/null || true
    say "  kept as style-CONTRAST-$name.png: the tokens were applied and the screen is not readable"
    REJECTED=$((REJECTED + 1))
    continue
  fi
  SHA=$(sha256sum "$OUT/style-$name.png" | cut -d' ' -f1)
  if [ "$SHA" = "$DEFAULT_SHA" ]; then
    say "NOT MEASURED: '$name' produced pixels identical to the default look ($SHA), so those tokens changed nothing on this screen"
    UNCHANGED=$((UNCHANGED + 1))
    continue
  fi
  say "PASS: '$name' is $SHA, which is not the default frame"
  CAPTURED=$((CAPTURED + 1))
done
adb shell "run-as $PKG rm -f files/style.json" >/dev/null 2>&1 || true

# --- the button treatment, at rest and under a held press, in both themes, at phone width -------------
# He chose this treatment by looking at it, so the photograph is the deliverable: the same primary button
# at rest and held down, in the dark look and the light one. "Held down" is not taken on the harness's
# word - the two frames the gesture produced are compared inside the button's own rectangle by
# button-frame.py, and a press that changed nothing is reported as a press that changed nothing.
BTN_MEASURED=0; BTN_FAILED=0; BTN_SKIPPED=0
SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*: *//p' | tail -1)
WIDTH=${SIZE%x*}
PHONE=1
case "${WIDTH:-}" in
  ''|*[!0-9]*) say "NOT MEASURED: the device did not report its width (wm size said '${SIZE:-nothing}'), so phone width cannot be checked"; PHONE=0;;
  *) [ "$WIDTH" -le 1200 ] || { say "NOT MEASURED: the device is ${SIZE}, wider than a phone; the button frames are taken at phone width or not at all"; PHONE=0; };;
esac
if [ "$PHONE" -eq 0 ]; then
  BTN_SKIPPED=$((BTN_SKIPPED + 2))
else
  for MODE in dark light; do
    case "$MODE" in dark) NIGHT=yes;; *) NIGHT=no;; esac
    if ! adb shell cmd uimode night "$NIGHT" >/dev/null 2>&1; then
      say "NOT MEASURED: could not put the device in $MODE mode (cmd uimode night $NIGHT), so there is no $MODE button frame"
      BTN_SKIPPED=$((BTN_SKIPPED + 1)); continue
    fi
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
    sleep 6
    adb shell uiautomator dump /sdcard/ui-btn.xml >/dev/null 2>&1 || true
    adb pull /sdcard/ui-btn.xml "$OUT/ui-btn-$MODE.xml" >/dev/null 2>&1 || true
    BOUNDS=$(python3 stash-android-gate/button-frame.py bounds "$OUT/ui-btn-$MODE.xml" 2>/dev/null | tail -1)
    set -- ${BOUNDS:-0 0 0 0 none}
    BX1=$1; BY1=$2; BX2=$3; BY2=$4; BLABEL=$5
    if [ "${BX2:-0}" -le "${BX1:-0}" ]; then
      say "NOT MEASURED: no primary button on the screen this launch landed on (looked for 'Get formats' and 'هات الصيغ'), so there is no $MODE frame to take"
      BTN_SKIPPED=$((BTN_SKIPPED + 1)); continue
    fi
    CX=$(( (BX1 + BX2) / 2 )); CY=$(( (BY1 + BY2) / 2 ))
    adb exec-out screencap -p > "$OUT/button-$MODE-rest.png" 2>/dev/null
    adb exec-out screencap > "$OUT/button-$MODE-rest.raw" 2>/dev/null
    if ! adb shell input motionevent DOWN "$CX" "$CY" >/dev/null 2>&1; then
      say "NOT MEASURED: this device has no 'input motionevent', so a press cannot be held for a frame"
      BTN_SKIPPED=$((BTN_SKIPPED + 1)); continue
    fi
    sleep 1
    adb exec-out screencap -p > "$OUT/button-$MODE-down.png" 2>/dev/null
    adb exec-out screencap > "$OUT/button-$MODE-down.raw" 2>/dev/null
    adb shell input motionevent UP "$CX" "$CY" >/dev/null 2>&1 || true
    MEAS=$(python3 stash-android-gate/button-frame.py "$OUT/button-$MODE-rest.raw" "$OUT/button-$MODE-down.raw" "$BX1" "$BY1" "$BX2" "$BY2" 2>&1)
    MRC=$?
    printf '%s\n' "$MEAS" | sed 's/^/  /'
    if [ "$MRC" -ne 0 ]; then
      say "NOT MEASURED: the $MODE press could not be measured ($(printf '%s' "$MEAS" | head -1))"
      BTN_SKIPPED=$((BTN_SKIPPED + 1)); continue
    fi
    CH=$(printf '%s\n' "$MEAS" | sed -n 's/^CHANGED //p')
    LU=$(printf '%s\n' "$MEAS" | sed -n 's/^DARKENED //p')
    REST_L=${LU%% *}; DOWN_L=${LU##* }
    if awk -v c="$CH" 'BEGIN{exit !(c + 0 >= 0.02)}'; then
      say "PASS: $MODE - the press changed $(awk -v c="$CH" 'BEGIN{printf "%.1f", c * 100}')% of the button's own pixels, so the face moved or darkened under the gesture"
      BTN_MEASURED=$((BTN_MEASURED + 1))
    else
      say "FAIL: $MODE - the button's face is the same while held as at rest ($(awk -v c="$CH" 'BEGIN{printf "%.1f", c * 100}')% of its pixels changed), so the frame is not a pressed button"
      BTN_FAILED=$((BTN_FAILED + 1))
    fi
    if awk -v a="$REST_L" -v b="$DOWN_L" 'BEGIN{exit !(b + 0 < a + 0)}'; then
      say "  and it darkened: mean luminance ${REST_L} at rest, ${DOWN_L} held"
    else
      say "  but it did not darken: mean luminance ${REST_L} at rest, ${DOWN_L} held"
      BTN_FAILED=$((BTN_FAILED + 1))
    fi
  done
  adb shell cmd uimode night yes >/dev/null 2>&1 || true
  if [ -s "$OUT/button-dark-rest.png" ] && [ -s "$OUT/button-light-rest.png" ]; then
    if [ "$(sha256sum "$OUT/button-dark-rest.png" | cut -d' ' -f1)" = "$(sha256sum "$OUT/button-light-rest.png" | cut -d' ' -f1)" ]; then
      say "FAIL: the dark and the light button frames are the same picture, so one of the two themes was never applied"
      BTN_FAILED=$((BTN_FAILED + 1))
    else
      say "PASS: the dark and the light frames are different pictures, so both themes were applied"
      BTN_MEASURED=$((BTN_MEASURED + 1))
    fi
  fi
fi
say "=== button frames: $BTN_MEASURED measured and proven, $BTN_FAILED failed, $BTN_SKIPPED not measured; ev/button-<theme>-rest.png and -down.png"

say "=== style shots: $CAPTURED of $TOTAL token set(s) photographed and proven, $REJECTED rejected for contrast, $UNPROVEN unproven, $UNCHANGED unchanged, plus the default frame"
say "=== frames are in ev/style-*.png; the private evidence step hands them over"
[ "$UNPROVEN" -eq 0 ] && [ "$UNCHANGED" -eq 0 ] && [ "$REJECTED" -eq 0 ] && [ "$BTN_FAILED" -eq 0 ] && [ "$BTN_SKIPPED" -eq 0 ]
