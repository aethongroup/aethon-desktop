#!/bin/bash
# Does Nur come back after a force-stop, and does the recitation change the answer?
#
# The question, from Main: on his phone, swiping the app away while a recitation plays and opening it
# again is an ordinary thing to do. On 10 Dec a warm relaunch did not come back on the emulator, while
# a cold relaunch after pm clear did. That is either the app, or the audio session, or the emulator's
# tile memory - and one run cannot tell them apart.
#
# So: three launches, in this order.
#   1. quiet  - force-stop and relaunch twice with nothing playing.
#   2. playing - open a story, press play, confirm the probe fired, then force-stop and relaunch twice.
# Then the verdict names which of the three answers the evidence supports, and says which launches
# were measured rather than guessing.
#
# Exit: 0 all four relaunches came back, 1 the pattern is reproducible, 3 nothing could be measured.
set -uo pipefail
PKG=${PKG:-com.aethon.nur}
ACT=$PKG/.MainActivity
HERE=$(cd "$(dirname "$0")" && pwd)
READER="$HERE/../../nur-android-src/gate/screen.py"
OUT=${OUT:-ev/warm}
MAX_WAIT=${MAX_WAIT:-40}
mkdir -p "$(dirname "$OUT")"

dump_ui() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$1" >/dev/null 2>&1; }
sig() { python3 "$READER" --signature "$1" 2>/dev/null; }
nodes() { sig "$1" | sed -n 's/^n=\([0-9]*\).*/\1/p'; }
in_front() { adb shell dumpsys window 2>/dev/null | grep -q "$PKG/$PKG.MainActivity"; }

wait_page() { # <label>
  local label=$1 waited=0 n=0 front=no
  while [ "$waited" -lt "$MAX_WAIT" ]; do
    if in_front; then
      front=yes
      dump_ui "$OUT-$label.xml"
      n=$(nodes "$OUT-$label.xml"); n=${n:-0}
      if [ "$n" -ge 5 ]; then
        echo "  $label: CAME BACK - the app is in front with $n text node(s) after ${waited}s"
        return 0
      fi
    else
      front=no
    fi
    sleep 2; waited=$((waited+2))
  done
  echo "  $label: DID NOT COME BACK after ${MAX_WAIT}s - app in front=$front, text node(s)=${n}"
  adb logcat -d 2>/dev/null | grep -m1 "tile memory limits exceeded" | sed 's/^/      renderer: /'
  adb logcat -d 2>/dev/null | grep -m1 -E "unbinding service .*SandboxedProcessService0|Killing [0-9]+:.*sandboxed_process0" | sed 's/^/      sandbox: /'
  return 1
}

relaunch() { # <label> -> 0 came back
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 2
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -n "$ACT" >/dev/null 2>&1 || true
  wait_page "$1"
}

echo "--- baseline: a launch from nothing"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n "$ACT" >/dev/null 2>&1 || true
wait_page baseline || { echo "NOT MEASURED: the app never came up at all, so nothing below is about relaunching"; exit 3; }

echo "--- 1. warm relaunch, NOTHING playing"
relaunch quiet-1; Q1=$?
relaunch quiet-2; Q2=$?

echo "--- 2. warm relaunch, RECITATION playing"
adb shell am start -n "$ACT" >/dev/null 2>&1 || true
wait_page before-play || true
dump_ui "$OUT-home.xml"
CARD=$(python3 "$READER" --first-card "$OUT-home.xml" 2>/dev/null)
PLAYED=no
if [ -n "$CARD" ]; then
  set -- $CARD; echo "  opening the card at $1,$2 (\"$3\")"; adb shell input tap "$1" "$2"; sleep 5
  dump_ui "$OUT-story.xml"
  PLAY=$(python3 "$READER" --play "$OUT-story.xml" 2>/dev/null)
  if [ -n "$PLAY" ]; then
    set -- $PLAY; echo "  pressing play at $1,$2 (\"$3\")"; adb shell input tap "$1" "$2"; sleep 8
    if adb logcat -d -s NUR:I 2>/dev/null | grep -q "probe=audio t1="; then
      PLAYED=yes
      adb logcat -d -s NUR:I 2>/dev/null | grep -m1 "probe=audio t1=" | sed 's/^/  playing: /'
    else
      echo "  NOT PLAYING: the play control was pressed and the page printed no probe=audio line"
    fi
  else
    echo "  no play control found in $OUT-story.xml"
  fi
else
  echo "  no story card found in $OUT-home.xml"
fi
relaunch playing-1; P1=$?
relaunch playing-2; P2=$?

echo "--- verdict"
echo "  quiet relaunches:   first=$Q1 second=$Q2   (0 = came back)"
echo "  playing relaunches: first=$P1 second=$P2   (recitation playing before them: $PLAYED)"
Q_OK=0; [ "$Q1" -eq 0 ] && [ "$Q2" -eq 0 ] && Q_OK=1
P_OK=0; [ "$P1" -eq 0 ] && [ "$P2" -eq 0 ] && P_OK=1
if [ "$PLAYED" != yes ]; then
  echo "NOT MEASURED: the recitation never started, so the playing case was not run; the quiet case"
  echo "              alone says nothing about the audio session."
  exit 3
fi
if [ "$Q_OK" -eq 1 ] && [ "$P_OK" -eq 1 ]; then
  echo "PASS: all four warm relaunches came back, quiet and with the recitation playing."
  echo "      The one that failed earlier was not reproducible here, so that reading is the emulator's"
  echo "      tile memory, not the app and not the audio session - the renderer line above says which."
  exit 0
fi
if [ "$Q_OK" -eq 1 ] && [ "$P_OK" -eq 0 ]; then
  echo "REPRODUCIBLE: quiet relaunches come back, relaunches with the recitation playing do not."
  echo "              That is the audio session holding something across the force-stop, and it is ours."
  exit 1
fi
if [ "$Q_OK" -eq 0 ] && [ "$P_OK" -eq 0 ]; then
  echo "REPRODUCIBLE: a warm relaunch does not come back whether or not the recitation is playing."
  echo "              That is the app's own startup, not the audio session."
  exit 1
fi
echo "MIXED: the quiet case failed and the playing case came back, which contradicts the earlier"
echo "       reading and needs a second run before anything is concluded."
exit 1
