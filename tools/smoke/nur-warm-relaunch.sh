#!/bin/bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install python3 \
  || { echo "FAIL: this gate cannot measure anything without python3"; exit 3; }
# Does Nur come back after a force-stop, and does the recitation change the answer?
#
# The question, from Main: on his phone, swiping the app away while a recitation plays and opening it
# again is an ordinary thing to do. On 10 Dec a warm relaunch did not come back on the emulator, while
# a cold relaunch after pm clear did. That is either the app, or the audio session, or the emulator's
# tile memory - and one run cannot tell them apart.
#
# So: three launches, in this order.
#   1. quiet   - force-stop and relaunch twice with nothing playing.
#   2. playing - force-stop and relaunch into the app, open a story, press play, confirm the page
#                printed probe=audio, then force-stop and relaunch twice.
# Then the verdict names which of the three answers the evidence supports, and says which launches
# were measured rather than guessing.
#
# A relaunch has three outcomes, not two. The first run of this experiment showed the app coming back,
# drawing the page with 101 text nodes, and then leaving the screen again a few seconds later - which a
# "did it come back" check would have recorded as a pass. So each launch is watched after it comes back,
# and "came back then left" is its own result. Every launch gets its own logcat window, cleared at its
# own start, so the renderer and process lines printed for a failure belong to that launch.
#
# Exit: 0 every relaunch came back and stayed, 1 a relaunch failed, 3 nothing could be measured.
set -uo pipefail
# defaulted-input-ok: this script exists for Nur and names its package; the value is printed as the
# first row below, so a caller who meant a different package sees the one that was measured.
PKG=${PKG:-com.aethon.nur}
ACT=$PKG/.MainActivity
HERE=$(cd "$(dirname "$0")" && pwd)
READER="$HERE/../../nur-android-src/gate/screen.py"
OUT=${OUT:-ev/warm}
MAX_WAIT=${MAX_WAIT:-40}
# How long a launch is watched after it comes back. A duration, and one that fails closed: too short
# and a death that happened after the watch is not seen, which is why it is printed on the verdict row.
STAY_SECS=${STAY_SECS:-6}
mkdir -p "$(dirname "$OUT")"

dump_ui() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$1" >/dev/null 2>&1; }
# A dump taken straight after another comes back as an empty hierarchy, and 0 text nodes on a page
# that has 183 is not "there is no card". Re-take a stub instead of reading it as an answer.
dump_page() { # <path> -> 0 a page with text, 1 nothing after four tries
  local i=0 n=0
  while [ "$i" -lt 4 ]; do
    dump_ui "$1"
    # defaulted-input-ok: an unreadable dump gives 0 text nodes, which fails the "is the page there" comparison and re-takes the dump rather than passing it - the only direction this default can be wrong in is the safe one.
    n=$(sig "$1" | sed -n 's/^n=\([0-9]*\).*/\1/p'); n=${n:-0}
    [ "$n" -ge 5 ] && return 0
    sleep 2; i=$((i+1))
  done
  return 1
}
sig() { python3 "$READER" --signature "$1" 2>/dev/null; }
# defaulted-input-ok: an unreadable dump gives 0 text nodes, which fails the "is the page there"
# comparison rather than passing it - the one direction this default can be wrong in is the safe one.
nodes() { sig "$1" | sed -n 's/^n=\([0-9]*\).*/\1/p'; }
in_front() { adb shell dumpsys window 2>/dev/null | grep -q "$PKG/$PKG.MainActivity"; }
focus() { adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | sed 's/^ *//'; }

why_gone() { # <label> - the lines that say who took the app away, from this launch's own logcat
  adb logcat -d > "$OUT-$1.logcat.txt" 2>/dev/null || true
  adb logcat -d 2>/dev/null | grep -m1 "tile memory limits exceeded" | sed 's/^/      renderer: /'
  adb logcat -d 2>/dev/null | grep -m1 -E "unbinding service .*SandboxedProcessService0|Killing [0-9]+:.*sandboxed_process0" | sed 's/^/      sandbox: /'
  # "FATAL EXCEPTION" names no package, so on its own it can be another process's crash printed as this
  # app's. The patterns that name $PKG stay; the unscoped exception is looked for in the app's own lines.
  . "$(dirname "$0")/../release/gate/logcat-attribution.sh"
  app_lines "$OUT-$1.logcat.txt" "$OUT-$1.app-lines.txt" "$PKG" "${ADB:-adb}"
  { grep -m1 -E "Killing [0-9]+:$PKG|ANR in $PKG|lowmemorykiller|am_kill.*$PKG" "$OUT-$1.logcat.txt" 2>/dev/null \
      || grep -m1 -E "FATAL EXCEPTION" "$OUT-$1.app-lines.txt" 2>/dev/null; } | sed 's/^/      killed: /'
  echo "      focus at that point: $(focus)"
}

# wait_back <label> -> 0 came back, 1 never came back
wait_back() {
  local label=$1 waited=0 n=0
  while [ "$waited" -lt "$MAX_WAIT" ]; do
    if in_front; then
      dump_ui "$OUT-$label.xml"
      # defaulted-input-ok: an unreadable dump gives 0 text nodes, which fails the "is the page there"
      # comparison below rather than passing it.
      n=$(nodes "$OUT-$label.xml"); n=${n:-0}
      if [ "$n" -ge 5 ]; then
        echo "  $label: CAME BACK - the app is in front with $n text node(s) after ${waited}s"
        return 0
      fi
    fi
    sleep 2; waited=$((waited+2))
  done
  echo "  $label: DID NOT COME BACK after ${MAX_WAIT}s - text node(s)=${n}"
  why_gone "$label"
  return 1
}

# stays <label> -> 0 still in front after STAY seconds, 2 it came back and then left
stays() {
  local label=$1 waited=0
  while [ "$waited" -lt "$STAY_SECS" ]; do
    sleep 2; waited=$((waited+2))
    if ! in_front; then
      echo "  $label: CAME BACK AND THEN LEFT - gone ${waited}s after it was drawing"
      why_gone "$label-gone"
      return 2
    fi
  done
  echo "  $label: still in front ${STAY_SECS}s later"
  return 0
}

relaunch() { # <label> -> 0 came back and stayed, 1 never came back, 2 came back then left
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 2
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -n "$ACT" >/dev/null 2>&1 || true
  wait_back "$1" || return 1
  stays "$1"
}

echo "--- package under test: $PKG${PKG_GIVEN:+ (given)}, activity $ACT, watching each launch for ${STAY_SECS}s"
echo "--- baseline: a launch from nothing"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n "$ACT" >/dev/null 2>&1 || true
wait_back baseline || { echo "NOT MEASURED: the app never came up at all, so nothing below is about relaunching"; exit 3; }
stays baseline || true

echo "--- 1. warm relaunch, NOTHING playing"
relaunch quiet-1; Q1=$?
relaunch quiet-2; Q2=$?

echo "--- 2. warm relaunch, RECITATION playing"
# Into the app the same way every other launch gets there: a real relaunch, so the story screen below
# is this app's and not whatever the launcher happened to be showing.
relaunch into-app; R0=$?
PLAYED=no
if [ "$R0" -ne 0 ]; then
  echo "  the app did not stay up long enough to open a story (result $R0), so play was never pressed"
else
  dump_page "$OUT-home.xml"
  CARD=$(python3 "$READER" --first-card "$OUT-home.xml" 2>/dev/null)
  if [ -z "$CARD" ]; then
    echo "  no story card found in $OUT-home.xml"
  else
    set -- $CARD; echo "  opening the card at $1,$2 (\"$3\")"
    before=$(sig "$OUT-home.xml")
    adb shell input tap "$1" "$2"; sleep 5
    dump_page "$OUT-story.xml"
    after=$(sig "$OUT-story.xml")
    if [ "$before" = "$after" ]; then
      echo "  the tap did not open a story: the screen is unchanged ($after)"
    elif ! in_front; then
      echo "  the app left the screen while opening the story"
      why_gone story
    else
      PLAY=$(python3 "$READER" --play "$OUT-story.xml" 2>/dev/null)
      if [ -z "$PLAY" ]; then
        echo "  the story screen opened but carries no play control in $OUT-story.xml"
      else
        set -- $PLAY; echo "  pressing play at $1,$2 (\"$3\")"; adb shell input tap "$1" "$2"; sleep 8
        if adb logcat -d -s NUR:I 2>/dev/null | grep -q "probe=audio t1="; then
          PLAYED=yes
          adb logcat -d -s NUR:I 2>/dev/null | grep -m1 "probe=audio t1=" | sed 's/^/  playing: /'
          in_front || { echo "  the app left the screen after play was pressed"; why_gone after-play; PLAYED=no; }
        else
          echo "  NOT PLAYING: the play control was pressed and the page printed no probe=audio line"
        fi
      fi
    fi
  fi
fi
relaunch playing-1; P1=$?
relaunch playing-2; P2=$?

echo "--- verdict"
echo "  quiet relaunches:   first=$Q1 second=$Q2   (0 = came back and stayed, 2 = came back then left)"
echo "  playing relaunches: first=$P1 second=$P2   (recitation playing before them: $PLAYED)"
ok() { [ "$1" -eq 0 ]; }
Q_OK=0; ok "$Q1" && ok "$Q2" && Q_OK=1
P_OK=0; ok "$P1" && ok "$P2" && P_OK=1
if [ "$PLAYED" != yes ]; then
  echo "NOT MEASURED: the recitation never started, so the playing case was not run; the quiet case"
  echo "              alone says nothing about the audio session. What the quiet launches did is above."
  exit 3
fi
if [ "$Q_OK" -eq 1 ] && [ "$P_OK" -eq 1 ]; then
  echo "PASS: all four warm relaunches came back and stayed, quiet and with the recitation playing."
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
