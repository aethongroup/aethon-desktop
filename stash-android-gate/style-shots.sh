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

say "=== style shots: $CAPTURED of $TOTAL token set(s) photographed and proven, $REJECTED rejected for contrast, $UNPROVEN unproven, $UNCHANGED unchanged, plus the default frame"
say "=== frames are in ev/style-*.png; the private evidence step hands them over"
[ "$UNPROVEN" -eq 0 ] && [ "$UNCHANGED" -eq 0 ] && [ "$REJECTED" -eq 0 ]
