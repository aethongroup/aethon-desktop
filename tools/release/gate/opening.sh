#!/usr/bin/env bash
bash "$(dirname "$0")/../../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# The opening proof, for any of our APKs: does the app's opening read as one screen, or does the mark move
# or redraw between the platform splash and the app's own opening?
#
# The complaint this answers, in his words: «شاشة الفتح بيتكرر اول ما افتح التطبيق» - the opening screen
# repeats when the app opens. The two surfaces are Android's splash (drawn by the system before any of our
# code runs, from values-v31/styles.xml) and the app's own opening (the window background / cover). If they
# are the same screen the mark never moves; if the mark changes size or comes back after vanishing, a person
# sees the opening twice.
#
# env: PKG (required), ACT (required), FILL (#rrggbb of the app's fill), FRAMES (default 30),
#      CAPTURE_SIZE (default 540x960), CAPTURE_DENSITY (default 240), APK (default: the only *.apk here)
set -uo pipefail
: "${PKG:?opening.sh needs PKG}"
: "${ACT:?opening.sh needs ACT}"
  # defaulted-input-ok: empty means no fill colour, which is a supported mode: the fill checks below only run when it is set
FILL=${FILL:-}
FRAMES=${FRAMES:-30}
CAPTURE_SIZE=${CAPTURE_SIZE:-540x960}
CAPTURE_DENSITY=${CAPTURE_DENSITY:-240}
HERE=$(cd "$(dirname "$0")" && pwd)
FAILS=0
UNMEAS=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
# A check that could not be measured is not a failure of the app, so it is counted apart and leaves as 3.
# While both shared one counter, this gate ended every unmeasured run with "RESULT: N check(s) failed",
# exit 1 - the same sentence for "the opening is wrong" and "nothing was measured".
unmeasured() { echo "NOT MEASURED: $1"; UNMEAS=$((UNMEAS+1)); }
note() { echo "  $*"; }
mkdir -p ev

  # defaulted-input-ok: the glob is a convenience; the guard on the next line stops the run when it finds nothing
APK=${APK:-$(ls ./*.apk 2>/dev/null | head -1)}
[ -n "${APK:-}" ] || { echo "FAIL: no APK in the workspace"; exit 1; }
echo "=== the file"
ls -l "$APK"; sha256sum "$APK"

if [ -z "$FILL" ]; then
  unmeasured "no FILL was given, so 'the fill is the same on both surfaces' cannot be measured"
fi

ORIG_SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/Physical size: //p' | tail -1 || true)
ORIG_DENS=$(adb shell wm density 2>/dev/null | tr -d '\r' | sed -n 's/Physical density: //p' | tail -1 || true)
restore() {
  [ -n "${ORIG_SIZE:-}" ] && adb shell wm size "$ORIG_SIZE" >/dev/null 2>&1 || true
  [ -n "${ORIG_DENS:-}" ] && adb shell wm density "$ORIG_DENS" >/dev/null 2>&1 || true
}
trap restore EXIT

# Awake, unlocked, out of Android's own overlays, and awake for the whole run. A lock screen photographs as
# a lock screen and every verdict after it is a verdict about a phone.
#
# The gesture and the evidence live in keyguard-ready.sh: it derives the swipe from the size the device
# reports instead of a literal 1080-wide coordinate, records what the emulator said at each attempt, keeps
# the dump that read as locked, and tells a re-lock apart from a swipe that never landed. Four runs in a row
# on 2026-12-24 failed this loop while the same gate was green ten hours earlier, and nothing in the log
# said what the phone looked like - which is what that helper now writes down.
# A LOCKED PHONE IS NOT ONE FINDING AMONG MANY, AND THIS IS WHERE THAT WAS LEARNED. fail() counts and carries
# on, which is right for checks that each measure their own subject - and wrong for this one, because every
# step below installs, launches and reads the app, and on a locked device each of them measures the lock
# screen. Measured 2026-12-25 on the CORTEX device gate, run 51805287594: this check failed, the run went on
# anyway, and the app - never reaching the foreground - was ANR'd by the system and reported as a second,
# independent finding: "the log carries a crash or an ANR in com.aethon.omniverse". Two verdicts, one cause,
# and no way from the log to tell which was which. So the run stops here.
# Exit 3 from the helper is not a locked phone: it is a device that could not be asked (no adb, or wm size
# unreadable), and that is NOT MEASURED, not a failure of the app.
KG_RC=0
bash "$HERE/keyguard-ready.sh" ev || KG_RC=$?
if [ "$KG_RC" -eq 3 ]; then
  unmeasured "the device could not be asked to leave its lock screen, so the app's opening was not measured and nothing below this line ran"
  echo "RESULT: the lock screen could not be measured, so no verdict about the app was reached"
  exit 3
fi
if [ "$KG_RC" -ne 0 ]; then
  fail "the lock screen was still up after five unlocks, so this run measures a locked phone - the app was never launched and nothing below this line ran"
  echo "RESULT: the device never left its lock screen, so no verdict about the app was reached"
  exit 1
fi

echo "=== a fresh install, so the launch below is a real cold start"
adb uninstall "$PKG" >/dev/null 2>&1 || true
# The install's own word is the proof. This line used to print whatever adb said and move on, so a
# refused install (wrong signature, lower versionCode, no space) left the gate measuring whatever was
# already on the phone and reporting its verdicts as if they were about the file named above.
INSTALL=$(adb install -r "$APK" 2>&1 | tail -1)
echo "  $INSTALL"
case "$INSTALL" in
  *Success*) ;;
  *)
    fail "the install did not report Success ('$INSTALL'), so nothing below would measure the file named above"
    exit 1;;
esac
# And the phone has to answer with the version that file carries: an install that said Success and a
# package that reports another version is a phone running a different build.
#
# python3 is asserted before a number is read out of it. Without the assertion the line below prints
# nothing when python3 is missing, the empty-WANT_VER branch further down calls that "could not be read",
# and the reason - the tool was never there - is the one thing the row would not say.
command -v python3 >/dev/null 2>&1 \
  || note "python3 is not on this runner, so the versionName inside the APK cannot be read here"
WANT_VER=$(python3 "$HERE/../apk-version.py" "$APK" 2>/dev/null | sed -n 's/.*versionName //p' | head -1)
GOT_VER=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | sed -n 's/^ *versionName=//p' | head -1)
# Two readings a second apart. One dumpsys call can catch the package list mid-write, and the row
# would then say the phone is running a different build; the row speaks only when the two agree.
sleep 1
GOT_VER2=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | sed -n 's/^ *versionName=//p' | head -1)
adb shell dumpsys package "$PKG" | tr -d '\r' | grep -E "versionCode|versionName" | head -2 | sed 's/^/  /'
echo "  the APK file says versionName ${WANT_VER:-<unread>}; the phone says ${GOT_VER:-<unread>} then ${GOT_VER2:-<unread>}"
if [ -z "${WANT_VER:-}" ] || [ -z "${GOT_VER:-}" ] || [ -z "${GOT_VER2:-}" ]; then
  unmeasured "the version in the APK or on the phone could not be read, so 'the phone is running the file named above' is not proved"
elif [ "$GOT_VER" != "$GOT_VER2" ]; then
  unmeasured "the phone answered two different versionNames a second apart ('$GOT_VER' then '$GOT_VER2'), so which build is installed was not measured"
elif [ "$WANT_VER" != "$GOT_VER" ]; then
  fail "the phone answers versionName $GOT_VER and the APK is $WANT_VER, so the launch below is not the file named above"
  exit 1
fi

# A smaller screen makes the on-device screencap faster, which is the only lever on the cadence: this
# emulator writes about one frame a second at 1080x2220, and the launch surface is up for a few hundred ms.
adb shell wm size "$CAPTURE_SIZE" >/dev/null 2>&1 || true
adb shell wm density "$CAPTURE_DENSITY" >/dev/null 2>&1 || true
echo "$CAPTURE_DENSITY" > ev/capture-density.txt
echo "=== the launch, frame by frame, at $CAPTURE_SIZE / ${CAPTURE_DENSITY} dpi"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell rm -rf /sdcard/open >/dev/null 2>&1 || true
adb shell mkdir -p /sdcard/open >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
# The loop is running before `am start`: a capture started next to the launch lands after it.
adb shell "i=0; while [ \$i -lt $FRAMES ]; do screencap -p /sdcard/open/f\$i.png; i=\$((i+1)); done" >/dev/null 2>&1 &
LOOP=$!
sleep 0.4
START=$(adb shell am start -W -n "$ACT" --ez aethon_console_probe true 2>&1)
echo "  am start: $(echo "$START" | grep -E "Status|TotalTime|WaitTime" | tr '\n' ' ')"
# `Status: ok` is the launch's own word. Without this check a launch that never started - a wrong
# activity, a crash on the splash - reads as "the opening mark never painted", which is a verdict about
# the product drawn from an instrument that never looked.
case "$START" in
  *"Status: ok"*) ;;
  *) fail "am start did not report Status: ok ('$(echo "$START" | tr '\n' ' ' | cut -c1-160)'), so the app never launched and the frames below are not an opening" ;;
esac
wait $LOOP 2>/dev/null || true
rm -rf /tmp/open
adb pull /sdcard/open /tmp/open >/dev/null 2>&1 || true
GOT=$(ls /tmp/open/f*.png 2>/dev/null | wc -l | tr -d ' ')
echo "  frames: $GOT of $FRAMES asked for"
# defaulted-input-ok: a count of frames found; zero is the fail-closed reading and the check below refuses fewer than four
if [ "${GOT:-0}" -lt 4 ]; then
  unmeasured "only $GOT frames came back, so the opening was not photographed"
fi
cp /tmp/open/f*.png ev/ 2>/dev/null || true

echo "=== what the app itself reported"
adb logcat -d -s "${LOG_TAG:-ALMAHDY}:I" > ev/logcat-tag.txt 2>/dev/null || true
HELD=$(grep -c "splash held until the page draws" ev/logcat-tag.txt 2>/dev/null || true)
adb logcat -d > ev/logcat.txt 2>/dev/null || true
grep -E "firstframe|pagepaint|page shown|splash|opening" ev/logcat.txt 2>/dev/null | head -10 | sed 's/^/  /' || true

echo "=== every frame, measured against the app's own fill"
# defaulted-input-ok: a count of frames found; zero is the fail-closed reading and the check refuses fewer than four
if [ -n "$FILL" ] && [ "${GOT:-0}" -ge 4 ]; then
  ( cd . && python3 "$HERE/opening-frames.py" "$FILL" ev/f*.png ) | tee ev/opening-frames.txt | sed 's/^/  /'
else
  # No fill, or too few frames: the frames are never measured against the app's own surface, and the
  # checks below read a file that was never written. Saying "not measured" in a note and then
  # reporting a verdict is the shape that lets a run nobody measured print a RESULT line.
  echo "NOT A PASS: FILL is not set (or only ${GOT:-0} frames came back), so the frames were never measured against the app's own fill" >&2
  exit 3
fi

echo "=== does the mark ever move or redraw"
if [ -s ev/opening-frames.txt ]; then
  MARKS=$(grep -E "  mark  " ev/opening-frames.txt | wc -l | tr -d ' ')
  echo "  frames that carry a mark on the app's fill: $MARKS"
  if [ "${MARKS:-0}" -lt 2 ]; then
    if [ "${HELD:-0}" -ge 1 ]; then
      # The platform splash was held until the page painted, so the wrapper draws nothing between
      # them and there is no second mark to compare. The opening is then one screen by construction,
      # and what can still go wrong is the page redrawing or moving after it appears.
      echo "  the app logged that the platform splash was held until the page painted"
      PAGE_INKS=$(grep -E "  page  " ev/opening-frames.txt | grep -o "ink=[0-9]*dp" | sort -u | tr '\n' ' ')
      PAGE_C=$(grep -E "  page  " ev/opening-frames.txt | grep -o "centre=[0-9]*,[0-9]*" | sort -u | tr '\n' ' ')
      ORDER=$(awk '/  mark  /{print "M"} /  page  /{print "P"} /  no mark/{print "G"}' ev/opening-frames.txt | tr -d '\n')
      echo "  frame order: ${ORDER:-none}"
      case "$ORDER" in
        *P*M*) fail "a mark came back after the page was on screen (frame order $ORDER), which reads as the opening repeating" ;;
      esac
      if [ "$(echo $PAGE_INKS | wc -w | tr -d ' ')" -gt 1 ]; then
        fail "the page redraws after it appears ($PAGE_INKS)"
      fi
      if [ "$(echo $PAGE_C | wc -w | tr -d ' ')" -gt 1 ]; then
        fail "the page content moves after it appears ($PAGE_C)"
      fi
      if [ "$FAILS" -eq 0 ]; then
        echo "PASS: the platform splash was held until the page painted, no wrapper mark appeared between them, and the page did not move or redraw after it appeared (frame order $ORDER)"
      fi
    else
      unmeasured "fewer than two frames carried the mark, so there was nothing to compare: the opening was photographed but the mark was not in it, and the app did not log that the splash was held"
    fi
  else
    INKS=$(grep -E "  mark  " ev/opening-frames.txt | grep -o "ink=[0-9]*dp" | sort -u | tr '\n' ' ')
    CENTRES=$(grep -E "  mark  " ev/opening-frames.txt | grep -o "centre=[0-9]*,[0-9]*" | sort -u | tr '\n' ' ')
    FILLS=$(grep -E "  mark  " ev/opening-frames.txt | grep -o "fill=#[0-9a-f]*" | sort -u | tr '\n' ' ')
    echo "  ink sizes seen: ${INKS:-none}"
    echo "  centres seen:   ${CENTRES:-none}"
    echo "  fills seen:     ${FILLS:-none}"
    INK_N=$(echo "$INKS" | wc -w | tr -d ' ')
    CENTRE_N=$(echo "$CENTRES" | wc -w | tr -d ' ')
    FILL_N=$(echo "$FILLS" | wc -w | tr -d ' ')
    if [ "${INK_N:-0}" -gt 1 ]; then
      fail "the mark changes size during the opening ($INKS): a person sees the opening screen twice, which is what he reported"
    fi
    if [ "${CENTRE_N:-0}" -gt 1 ]; then
      fail "the mark moves during the opening ($CENTRES): the second surface is not where the first one was"
    fi
    if [ "${FILL_N:-0}" -gt 1 ]; then
      fail "the fill changes during the opening ($FILLS): the hand-over is visible as a colour change"
    fi
    # A mark that vanishes and comes back reads as the opening repeating, even at the same size.
    GAP=$(awk '/  mark  /{print "M"} /  no mark|page/{print "G"}' ev/opening-frames.txt | tr -d '\n')
    case "$GAP" in
      M*G*M*) fail "the mark disappears and comes back during the opening (frame order $GAP), which reads as the opening repeating" ;;
    esac
    if [ "$FAILS" -eq 0 ]; then
      echo "PASS: one uninterrupted opening: the mark is ${INKS% } at ${CENTRES% } on ${FILLS% } in every frame that carries it, and it never vanishes and returns"
    fi
  fi
else
  unmeasured "no measured frames, so nothing is claimed about the opening"
fi

echo "=== summary"
echo "  failures: $FAILS, not measured: $UNMEAS, frames: $(ls ev/f*.png 2>/dev/null | wc -l | tr -d ' ')"
if [ "$FAILS" -gt 0 ]; then echo "RESULT: $FAILS check(s) failed"; exit 1; fi
if [ "$UNMEAS" -gt 0 ]; then echo "RESULT: COULD-NOT-RUN - $UNMEAS check(s) could not be measured, so nothing is claimed about the opening"; exit 3; fi
echo "RESULT: the opening is one screen"
