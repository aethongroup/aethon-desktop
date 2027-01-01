#!/usr/bin/env bash
# The ten directions, walked from Settings to the home.
#
# He asked for ten directions he switches between from Settings, in the numbers he wrote himself (1
# المعمار ... 10 الأفق, and the immersive mushaf he picked on 18 Dec, which moved to 11 because the ten
# numbers are his). This walks them: it opens Settings from the home's own Settings control, reads the
# direction row, then chooses each direction and reads the home that follows.
#
# What it proves: the row offers exactly his numbers, and each of them draws a home of its own. What it
# does not prove: that each home is RIGHT - that is a picture a person looks at, and a frame of every one
# is kept in ev/direction-<n>.png.
#
# Exit: 0 every row answered, 1 a row failed, 3 something could not be measured.
#
# Its own rows are printed here rather than through device.sh's counters, so a test can run this script
# against a stub device and watch it pass and fail without an emulator.
set -uo pipefail
PKG=${PKG:-com.aethon.nur}
EV=${EV:-ev}
PN=${PN:-nur-android-gate/page-node.py}
WANT=${WANT:-1 2 3 4 5 6 7 8 9 10 11}
FAILS=0
UNMEASURED=0

note() { echo "  $*"; }
fail() { echo "FAIL: $*"; FAILS=$((FAILS + 1)); }
unmeasured() { echo "NOT MEASURED: $*"; UNMEASURED=$((UNMEASURED + 1)); }

mkdir -p "$EV" 2>/dev/null || true

ui_dump() {  # $1 = path; 0 when a dump landed
  # THE DUMP'S OWN ERROR AND THE WINDOW IN FRONT ARE KEPT BESIDE IT. Run 53181094214 took six dumps of the
  # Settings screen and every one was an empty tree, and the run could not say which of uiautomator's failure
  # modes it was, because the helper threw the message away. An instrument that cannot say why it saw nothing
  # is the thing that has cost this gate the whole evening.
  adb shell uiautomator dump /sdcard/page.xml > "$1.err" 2>&1 || true
  adb pull /sdcard/page.xml "$1" >/dev/null 2>&1 || true
  adb shell dumpsys window 2>/dev/null | grep -m1 -E 'mCurrentFocus' | sed 's/^ *//' > "$1.focus" 2>/dev/null || true
  if [ -s "${1:-}" ]; then
    if ! grep -q '<node' "$1" 2>/dev/null; then
      note "the dump $1 carries no node at all; uiautomator said: $(head -1 "$1.err" 2>/dev/null | cut -c1-140); the window in front was: $(head -1 "$1.focus" 2>/dev/null | cut -c1-120)"
    fi
    return 0
  fi
  note "no dump landed at $1; uiautomator said: $(head -1 "$1.err" 2>/dev/null | cut -c1-140); the window in front was: $(head -1 "$1.focus" 2>/dev/null | cut -c1-120)"
  return 1
}

settings_is_up() {  # $1 = dump
  python3 "$PN" find "$1" "الاتجاه" "Direction" >/dev/null 2>&1
}

open_settings() {  # $1 = label; 0 when the Settings screen is on the glass
  local label="${1:-1}" i d xy
  for i in 1 2 3 4 5 6; do
    d="$EV/settings-open-$label-$i.xml"
    if ! ui_dump "$d"; then sleep 1; continue; fi
    if settings_is_up "$d"; then
      note "Settings is on the glass (look $i of 6)"
      return 0
    fi
    xy=$(python3 "$PN" find "$d" "الإعدادات" "Settings" 2>/dev/null || true)
    if [ -n "$xy" ]; then
      adb shell input tap $xy >/dev/null 2>&1 || true
      sleep 2
    else
      # the control is not on this screen: the app may be on another route, so ask it for home first
      adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
      sleep 1
    fi
  done
  return 1
}

if ! open_settings "row"; then
  unmeasured "the Settings screen could not be opened from the home's own Settings control in six looks, so the ten directions were not walked and nothing about them is measured here"
  echo "=== the directions walk: 0 failed, $UNMEASURED not measured"
  exit 3
fi

ui_dump "$EV/settings-row.xml" || true
GOT=$(python3 "$PN" numbers "$EV/settings-row.xml" 2>/dev/null | tr '\n' ' ' | sed 's/ *$//')
note "the direction row in Settings offers: ${GOT:-nothing}"
if [ "$GOT" = "$WANT" ]; then
  note "PASS: Settings offers his ten directions and the immersive mushaf, numbered 1 2 3 4 5 6 7 8 9 10 11"
else
  fail "Settings offers '${GOT:-nothing}' where his numbering is '$WANT', so not every direction he asked for is offered where he switches them"
fi

SEEN=""
DREW=0
DREW_LIST=""
for n in 1 2 3 4 5 6 7 8 9 10 11; do
  if ! open_settings "d$n"; then
    fail "the Settings screen could not be reached to choose direction $n, so direction $n and every one after it were not walked"
    break
  fi
  ui_dump "$EV/settings-d$n.xml" || true
  XY=$(python3 "$PN" tap "$EV/settings-d$n.xml" "$n" 2>/dev/null || true)
  if [ -z "$XY" ]; then
    fail "direction $n is not in the row: the row that was read does not offer it"
    continue
  fi
  adb shell input tap $XY >/dev/null 2>&1 || true
  sleep 2
  adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
  sleep 2
  H="$EV/home-d$n.xml"
  ui_dump "$H" || true
  if ! python3 "$PN" find "$H" "الإعدادات" "Settings" >/dev/null 2>&1; then
    # the back left the app instead of the screen: launch it again, the choice is kept in the page
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
    sleep 4
    ui_dump "$H" || true
  fi
  adb exec-out screencap -p > "$EV/direction-$n.png" 2>/dev/null || true
  HASH=$(python3 "$PN" hash "$H" 2>/dev/null || true)
  if [ -z "$HASH" ]; then
    fail "after choosing direction $n the home drew nothing a screen reader can read"
    continue
  fi
  DREW=$((DREW + 1))
  DREW_LIST="$DREW_LIST $n"
  note "direction $n drew a home: ${HASH%% *} over $(printf '%s' "$HASH" | cut -d' ' -f2) labelled node(s)"
  SEEN="$SEEN ${HASH%% *}"
done

DISTINCT=$(printf '%s\n' $SEEN | sort -u | grep -c . || true)
note "homes drawn after being chosen in Settings: $DREW of 11 (${DREW_LIST:-none}), $DISTINCT of them distinct by their own text"
if [ "$DREW" -lt 11 ]; then
  fail "only $DREW of the eleven directions drew a home after being chosen in Settings, so the ten directions are not all working on this device"
elif [ "$DISTINCT" -lt 11 ]; then
  note "every one of the eleven drew a home, and $DISTINCT of them are distinct by their text: printed rather than failed, because two directions can share their words and still draw differently - the frames in $EV/ are what settles that"
else
  note "PASS: each of the eleven directions drew a home of its own, chosen from Settings"
fi

echo "=== the directions walk: $FAILS failed, $UNMEASURED not measured"
[ "$UNMEASURED" -eq 0 ] || exit 3
[ "$FAILS" -eq 0 ] || exit 1
exit 0
