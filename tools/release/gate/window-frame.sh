#!/usr/bin/env bash
# Does this product's window own the display, and does it say so?
#
#   bash tools/release/gate/window-frame.sh --apk CORTEX-Android-5.162.32-release.apk
#
# The measurement, not the mechanism: install the APK a person would install, launch it, and read the frame the
# window manager gives it against the size the display reports. CORTEX's gate has printed this line since the 63px
# strip was found (run 51818176998: "[0,63][1080,1857] against a 1080x1920 display"), and every other product's
# answer has been a claim about its source rather than a reading - eight trees carry setDecorFitsSystemWindows and
# three carry nothing, and nobody had looked at what any of them draws.
#
# One copy, for every product: a measurement pasted into each gate is a measurement that drifts, and the fleet has
# already paid for that lesson once with the home chooser.
#
# What it answers, and in what words:
#   0  the app window is the whole display: [0,0][W,H]
#   1  the window is inset by something: the line names the frame, the display, and the inset it implies
#   3  could-not-run: the guest, the install or the launch did not cooperate, so nothing here is a verdict
set -uo pipefail

APK=""; PKG=""; ACT=""; EV="${EV:-window-frame-ev}"
while [ $# -gt 0 ]; do
  case "$1" in
    --apk) APK="$2"; shift 2 ;;
    --package) PKG="$2"; shift 2 ;;
    --activity) ACT="$2"; shift 2 ;;
    --ev) EV="$2"; shift 2 ;;
    *) echo "usage: $0 --apk <apk> [--package <id>] [--activity <pkg/activity>] [--ev <dir>]" >&2; exit 2 ;;
  esac
done
# THE EVIDENCE DIRECTORY COMES FIRST, BEFORE ANY REFUSAL. A run that stops at "no APK" or "the guest would not
# answer" is exactly the run whose dumps matter, and a directory created only after the first check is a directory
# that does not exist in the case people most need it. Measured 2026-12-25: five failing jobs uploaded nothing.
mkdir -p "$EV"
[ -n "$APK" ] && [ -f "$APK" ] || { echo "no APK at '${APK:-<none>}', so nothing was measured" > "$EV/apk-missing.txt"; echo "COULD-NOT-RUN: no APK at '${APK:-<none>}', so nothing was measured"; exit 3; }

cnr() { echo "COULD-NOT-RUN: $*"; exit 3; }
# EVERY READING BELOW IS adb's. Without it the dumps answer empty and this gate would report a frame it never saw -
# a verdict about a window it never opened. No device tool is could-not-run, never a verdict about the product.
command -v adb >/dev/null 2>&1 || cnr "no adb on this machine, so no frame was read: nothing here is a verdict about the product"

echo "=== the file"; ls -l "$APK"; sha256sum "$APK"

# THE PACKAGE AND THE ACTIVITY COME OUT OF THE APK, not from the caller: a caller that types them is a caller that
# can type the wrong one, and the fleet has shipped that bug too (a "$PKG/.MainActivity" that expanded to a class
# the full edition does not have).
AAPT=$(ls "${ANDROID_HOME:-/usr/local/lib/android/sdk}"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1)
if [ -n "$AAPT" ]; then
  BADGING=$("$AAPT" dump badging "$APK" 2>/dev/null || true)
  [ -n "$PKG" ] || PKG=$(printf '%s\n' "$BADGING" | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | head -1)
  [ -n "$ACT" ] || ACT=$(printf '%s\n' "$BADGING" | sed -n "s/^launchable-activity: name='\([^']*\)'.*/\1/p" | head -1)
fi
[ -n "$PKG" ] || cnr "the APK's package could not be read (no aapt2 on this runner and none passed in), so nothing was installed"
echo "  package: $PKG"; echo "  activity: ${ACT:-<none declared>}"

adb shell settings put global window_animation_scale 0.0 >/dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1 || true
adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell locksettings set-disabled true >/dev/null 2>&1 || true
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb shell settings put secure immersive_mode_confirmations confirmed >/dev/null 2>&1 || true

adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install -r "$APK" > "$EV/install.txt" 2>&1 || cnr "the APK would not install (see $EV/install.txt), so nothing was measured"
grep -q 'Success' "$EV/install.txt" || cnr "the installer did not report success (see $EV/install.txt)"

DISP=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*: \([0-9]*x[0-9]*\).*/\1/p' | tail -1)
[ -n "$DISP" ] || cnr "the display size could not be read from the guest"
W=${DISP%x*}; H=${DISP#*x}
echo "  display: ${DISP}"

if [ -n "$ACT" ]; then adb shell am start -W -n "$PKG/$ACT" > "$EV/start.txt" 2>&1 || true
else adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > "$EV/start.txt" 2>&1 || true; fi
sleep 8

# The frame, from the window manager: the app's own window, by package, and its frame against the display.
# The same parse CORTEX's gate has used since it measured the strip (cortex-android-src/gate/fullscreen.sh,
# app_frame): the window block that names this package, then the first rectangle in it. Written once here so every
# product is read by the same code - and copied from the one that has actually printed a frame, not invented.
FRAME=$(adb shell dumpsys window windows 2>/dev/null | tr -d '\r' | awk -v pkg="$PKG" '
    /^  Window #[0-9]+ Window\{/ { inwin = ($0 ~ pkg) }
    inwin && /mFrame=|frame=\[/ { if (match($0, /\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]/)) { print substr($0, RSTART, RLENGTH); exit } }')
printf '%s\n' "${FRAME:-}" > "$EV/frame.txt"
if [ -z "$FRAME" ]; then
  echo "  app window frame: not found"
  cnr "the window manager named no frame for $PKG, so whether it owns the display was not measured"
fi
echo "  app window frame: $FRAME"

# The bars, as the window manager reports them: a transient bar is visible while it is up, which is why this is a
# note beside the frame rather than a verdict on its own.
BARS=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -E 'isVisible|mIsShowing|mViewVisibility' | head -6)
printf '%s\n' "$BARS" > "$EV/bars.txt"
echo "  bars as the window manager reports them:"; printf '%s\n' "$BARS" | sed 's/^/    /'

# THE TOP STRIP, KEPT AS A PICTURE AND AS NUMBERS. An edge-to-edge window says the app draws to the edges; it says
# nothing about where the first row of content sits, and the strip people report is the first row sitting under the
# status bar because the page padded from env() and env() answered 0. So: the status bar's own frame, the app's
# frame, and the top 240px of the frame as an image, side by side in the evidence.
SB=$(adb shell dumpsys window windows 2>/dev/null | tr -d '\r' | awk '
      /^  Window #[0-9]+ Window\{/ { inwin = ($0 ~ /StatusBar/) }
      inwin && /mFrame=/ { if (match($0, /\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]/)) { print substr($0, RSTART, RLENGTH); exit } }')
echo "  status bar window frame: ${SB:-not found}"
# AND THE BAND ITSELF, FROM THE DISPLAY'S STABLE INSETS. A fullscreen app hides the status bar, so its window can be
# absent from the window list while the band it occupies still exists - and a reading that says "not found" there
# cannot say whether a header cleared the band, only where the header is. Those are different claims. The stable
# insets are the system's own statement of the band, whether or not a window is drawn in it.
SI=$(adb shell dumpsys window displays 2>/dev/null | tr -d '\r' | grep -m1 -E 'mStableInsets|stableInsets|mDisplayCutout' || true)
echo "  stable insets: ${SI:-not reported}"
adb exec-out screencap -p > "$EV/full.png" 2>/dev/null || true
if [ -s "$EV/full.png" ] && command -v ffmpeg >/dev/null 2>&1; then
  ffmpeg -y -loglevel error -i "$EV/full.png" -vf "crop=iw:240:0:0" "$EV/top-strip.png" 2>/dev/null \
    && echo "  top strip: $EV/top-strip.png (240px of the frame, from the top)" \
    || echo "  top strip: the crop failed, so only the full frame is kept"
else
  echo "  top strip: no screenshot or no ffmpeg, so the strip was not kept"
fi

# WHAT THE LINE MEANS. The frame is [x1,y1][x2,y2]; the display is WxH. Anything but [0,0][W,H] is an inset, and
# an inset that the page also pads for is the strip.
INSET=$(printf '%s' "$FRAME" | sed -n 's/^\[\([0-9-]*\),\([0-9-]*\)\]\[\([0-9-]*\),\([0-9-]*\)\]$/\1 \2 \3 \4/p')
if [ -z "$INSET" ]; then
  echo "  the frame could not be parsed as [x1,y1][x2,y2]"
  cnr "the frame the window manager gave ($FRAME) could not be read as a rectangle"
fi
set -- $INSET
X1=$1; Y1=$2; X2=$3; Y2=$4
if [ "$X1" = 0 ] && [ "$Y1" = 0 ] && [ "$X2" = "$W" ] && [ "$Y2" = "$H" ]; then
  echo "  the app window is [0,0][$W,$H], the whole ${W}x${H} display"
  echo "RESULT: $PKG owns the whole display"
  exit 0
fi
echo "  the app window is [$X1,$Y1][$X2,$Y2] against a ${W}x${H} display: $((X2 - X1))x$((Y2 - Y1)) of it, so $((W - (X2 - X1)))px of width and $((H - (Y2 - Y1)))px of height are taken by something else (top inset $Y1, bottom inset $((H - Y2)))"
echo "RESULT: $PKG's window is inset - the strip is there unless the page accounts for it"
exit 1
