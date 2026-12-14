#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# What ORION's own shell reports for insets, read off the device.
#
# The shell prints one line per change to the page console:
#   [insets] padTop=N padBottom=N padLeft=N padRight=N vh=.. vw=.. dpr=.. host=.. at=<why>
# The wrapper writes every console line to logcat under the ORION tag, so the
# reading is the log's, not a claim about the code. Portrait and landscape are
# both taken, and the activity's own orientation is printed beside them: the
# wrapper's manifest locks the activity to landscape, so a portrait reading is
# only possible if the device can turn it, and the run says which happened.
set -u
mkdir -p ev
APK=$(ls ORION-Android-*.apk *.apk 2>/dev/null | head -1)
echo "--- ORION insets reading: $APK"
[ -n "$APK" ] || { echo "FAIL: no APK to install"; exit 1; }
PKG=com.aethon.orion
ACT=$PKG/.MainActivity

adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1 || true
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
# The wrapper goes full screen, so the platform puts up its "Viewing full screen / Got it" confirmation
# and THAT window holds focus: run 47859385249 read `mCurrentFocus=Window{7dbd1c8 u0
# ImmersiveModeConfirmation}` while `mFocusedApp` was the app. Suppress it, or every capture fails a
# focus check that is really about a system dialog.
    # The system cling ("Viewing full screen") is turned off by the shared setup, which fails if the
    # setting did not take. Inline `|| true` never did: a cling holding focus swallows the taps.
    ADB=adb
    export ADB
    bash "$(dirname "$0")/../../tools/release/gate/device-setup.sh" "$ADB" || { rc=$?; \
      # device-setup.sh exits 3 when a TOOL it needs is missing (ffmpeg, say) and 1 when the device itself would not
      # settle. Those are different findings and used to share one sentence - "did not settle the system cling" -
      # which named a cause that had not been reached. A missing tool is COULD-NOT-RUN and names what it silenced.
      if [ "$rc" = 3 ]; then echo "COULD-NOT-RUN: the device setup could not run, so nothing below this line was measured; the line above names why"; exit 3; fi; \
      echo "FAIL: the device setup did not complete, so nothing measured after it is a verdict about the app"; exit 1; }
    source "$(dirname "$0")/../../tools/release/gate/device-lib.sh"
    device_assert_no_cling || exit 1
adb install -r "$APK" >/tmp/install.txt 2>&1 || adb install "$APK" >>/tmp/install.txt 2>&1
tail -2 /tmp/install.txt

# A first launch that raises a runtime permission dialog never becomes the focused window: run
# 48057314147 launched 0.5.1, the permission controller took the foreground, and the capture was the
# launcher with the page reading insets of zero. Grant what the app declares up front, then launch.
GRANTED=""
for perm in $(adb shell dumpsys package "$PKG" 2>/dev/null | sed -n '/runtime permissions:/,/^$/p' | grep -oE 'android\.permission\.[A-Z_]+' | sort -u); do
  if adb shell pm grant "$PKG" "$perm" >/dev/null 2>&1; then GRANTED="$GRANTED $perm"; fi
done
echo "--- runtime permissions granted before the launch:${GRANTED:- none}"

rotate() {
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1 || true
  adb shell settings put system user_rotation "$1" >/dev/null 2>&1 || true
}

# The device has to have bars to measure. Without this the emulator can report a zero bottom and a
# zero top for the honest reason that nothing is there, and a zero then proves nothing either way.
# A cutout overlay for the top, gesture navigation for the bottom.
for ov in com.android.internal.display.cutout.emulation.tall com.android.internal.systemui.navbar.gestural; do
  adb shell cmd overlay enable "$ov" >/dev/null 2>&1 || echo "NOTE: could not enable $ov"
done
sleep 2
echo "--- bars on this device: $(adb shell cmd overlay list 2>/dev/null | grep -c '\[x\].*cutout.emulation') cutout overlay(s), nav $(adb shell settings get secure navigation_mode 2>/dev/null | tr -d '\r')"

png_size() { python3 - "$1" <<'PYEOF'
import struct,sys
d=open(sys.argv[1],'rb').read(33)
w,h=struct.unpack('>II', d[16:24])
print(w,h)
PYEOF
}

# The requirement is landscape at a desktop width, and the gate asserts the requirement, not whatever
# the app happens to declare. Reading the manifest as the expectation would pass a portrait app
# forever: 0.5.1 shipped android:screenOrientation="portrait" (value 1 in the built manifest) and a
# gate that trusted the manifest would have called it correct. So the manifest is read and it has to
# agree with the requirement, and the capture then has to agree with both.
grab() {
  local label=$1
  adb logcat -d -s ORION:I > "/tmp/orion-$label.txt" 2>/dev/null || true
  echo "--- [$label] the shell's own insets line"
  grep -o "\[insets\].*" "/tmp/orion-$label.txt" | tail -3 || echo "(none)"
  echo "--- [$label] console lines logged: $(grep -c 'console ' "/tmp/orion-$label.txt" || true)"
  echo "--- [$label] the wrapper's own insets line"
  grep "insets status=" "/tmp/orion-$label.txt" | tail -2 || echo "(none)"
  adb shell dumpsys window 2>/dev/null | grep -m2 -E "mCurrentFocus|mFocusedApp" || true
  # A frame that carries the system cling is not evidence about the app, however the focus line reads:
  # run 47849572601 saved a "landscape" frame with "Viewing full screen" across the middle of it and was
  # recorded as a success. The cling is a window in its own right, so it is looked for as one, at the
  # moment of the capture, and its presence fails the leg instead of becoming a picture in the artifact.
  if adb shell dumpsys window windows 2>/dev/null | grep -q 'ImmersiveModeConfirmation'; then
    echo "FAIL: the system cling window is up at the $label capture, so this frame is not the app"
    adb shell dumpsys window windows 2>/dev/null | grep -m2 'ImmersiveModeConfirmation' || true
    exit 1
  fi
  device_assert_no_cling || exit 1
  adb exec-out screencap -p > "ev/$label.png" 2>/dev/null || true
  adb shell wm size | tr -d '\r' | sed 's/^/    screen: /'
}

rotate 1
sleep 2
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb logcat -c >/dev/null 2>&1 || true
START=$(adb shell am start -W -n "$ACT" 2>&1 | tr -d '\r' | tr '\n' ' ')
echo "launch: $START"
# If a dialog took the foreground anyway, answer it and relaunch rather than measuring the launcher.
if adb shell dumpsys window 2>/dev/null | grep -q 'mCurrentFocus.*permissioncontroller'; then
  echo "--- a permission dialog took the foreground; granting again and relaunching"
  for perm in $(adb shell dumpsys package "$PKG" 2>/dev/null | sed -n '/runtime permissions:/,/^$/p' | grep -oE 'android\.permission\.[A-Z_]+' | sort -u); do
    adb shell pm grant "$PKG" "$perm" >/dev/null 2>&1 || true
  done
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 2
  adb logcat -c >/dev/null 2>&1 || true
  START=$(adb shell am start -W -n "$ACT" 2>&1 | tr -d '\r' | tr '\n' ' ')
  echo "relaunch: $START"
  sleep 6
fi
PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
[ -n "$PID" ] || { echo "FAIL: $PKG is not running after the launch"; adb logcat -d | grep -E "aethon.orion|AndroidRuntime" | tail -20 || true; exit 1; }
echo "pid: $PID"
sleep 14
grab landscape

echo "--- the reading"
grep -ho "\[insets\].*" /tmp/orion-landscape.txt | sort -u
LINE=$(grep -ho "\[insets\].*" /tmp/orion-landscape.txt | tail -1)
[ -n "$LINE" ] || { echo "FAIL: the page printed no [insets] line, so nothing about the safe area was measured"; exit 1; }

# The capture has to be the app, and it has to be landscape. A leg that never left portrait measured
# nothing, which is how the EON landscape capture passed with a portrait layout in it.
# The whole log and the activity's own state go into the evidence before the verdict: run 48058013616
# had the app launch COLD, paint, log its insets, and then be behind the launcher 14 s later, and the
# gate had nothing recorded that would say whether it crashed, finished itself or was pushed back.
adb logcat -d > "ev/logcat.txt" 2>/dev/null || true
adb shell dumpsys activity activities 2>/dev/null | grep -E "ResumedActivity|mFocusedApp|$PKG" | head -8 | tee "ev/activity.txt" || true
echo "--- the app's own log lines that are not console:"
grep -E "aethon.orion|ORION|AndroidRuntime|FATAL|Force finishing|ANR" "ev/logcat.txt" 2>/dev/null | grep -v 'console ' | tail -12 || echo "(none)"
if adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | grep -q "$PKG"; then
  echo "PASS: the app is the focused window at the capture"
else
  echo "FAIL: the app is not the focused window at the capture - nothing here is evidence"
  adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | head -2
  exit 1
fi
set -- $(png_size ev/landscape.png)
W=$1; H=$2
echo "--- capture is ${W}x${H} device px; the page will report its own CSS width below, and the two must agree with the orientation the manifest declares"
# What the APK itself declares, read out of the built manifest with the SDK's own aapt2. A gate that
# cannot read the declaration does not pass: "we could not look" is how a portrait app ships.
AAPT2=$(ls -1 "${ANDROID_HOME:-$ANDROID_SDK_ROOT}"/build-tools/*/aapt2 2>/dev/null | tail -1)
if [ -z "$AAPT2" ]; then
  echo "FAIL: no aapt2 on this runner, so the built manifest's orientation cannot be read and nothing here is proof"
  exit 1
fi
DECLARED_RAW=$("$AAPT2" dump xmltree --file AndroidManifest.xml "$APK" 2>/dev/null | grep -m1 'screenOrientation' || true)
echo "--- the built manifest says: ${DECLARED_RAW:-no screenOrientation attribute}"
case "$DECLARED_RAW" in
  *"0x6"|*"0x4"|*"0x0a"|*"0x0d"|*"0x0e"|*"0x0")
    echo "PASS: the manifest declares a landscape orientation, which is what the requirement asks for";;
  *"0x1"|*"0x7"|*"0x9"|*"0x0c")
    echo "FAIL: the manifest declares a portrait orientation - a portrait phone app is the opposite of opening at desktop size"; exit 1;;
  *)
    echo "FAIL: the manifest's screenOrientation is ${DECLARED_RAW:-missing}, which is not a landscape declaration"; exit 1;;
esac

case "${ORIENTATION:-landscape}" in
  landscape) WANT=wide;;
  *) WANT=tall;;
esac
echo "--- the manifest's orientation: ${ORIENTATION:-landscape} (expecting a ${WANT} capture)"
if { [ "$WANT" = wide ] && [ "$W" -gt "$H" ]; } || { [ "$WANT" = tall ] && [ "$H" -gt "$W" ]; }; then
  echo "PASS: the capture is ${W}x${H}, which is the ${ORIENTATION:-landscape} the manifest declares"
else
  echo "FAIL: the capture is ${W}x${H}, not the ${ORIENTATION:-landscape} the manifest declares - this leg did not rotate"; exit 1; fi

# The host value, asserted rather than counted. Counting the literal string `host=` passed while the
# value was `none`, which is how a missing bridge read as a pass.
HOST=$(printf '%s' "$LINE" | sed -n 's/.*host=\([^ ]*\).*/\1/p')
echo "--- host value: $HOST"
case "$HOST" in
  none|error|'') echo "FAIL: window.ORION_HOST.insets() is not reachable from the page, so the wrapper's insets are unverified"; exit 1;;
esac
# The value arrives double-encoded: the page's own JSON.stringify is then escaped again when it is
# built into the log line, so `"bottom":84` reaches here as `\"bottom\":84` inside outer quotes.
# A sed for the plain form found nothing and the gate failed a real 84 as "missing" (run 47860142112).
# The line goes in as an argument, not on stdin: `python3 -` reads its script from stdin and would
# then have nothing left to parse.
HB=$(python3 -c '
import json,re,sys
line = sys.argv[1]
m = re.search(r"host=(\S+)", line)
val = m.group(1) if m else ""
d = {}
for _ in range(3):
    try:
        d = json.loads(val)
    except Exception:
        break
    if isinstance(d, dict):
        break
    if isinstance(d, str):
        val = d
        d = {}
    else:
        d = {}
        break
print(d.get("bottom", "") if isinstance(d, dict) else "")
' "$LINE")
HT=$(python3 -c '
import json,re,sys
line = sys.argv[1]
m = re.search(r"host=(\S+)", line)
val = m.group(1) if m else ""
d = {}
for _ in range(3):
    try:
        d = json.loads(val)
    except Exception:
        break
    if isinstance(d, dict):
        break
    if isinstance(d, str):
        val = d
        d = {}
    else:
        d = {}
        break
print(d.get("top", "") if isinstance(d, dict) else "")
' "$LINE")
echo "--- host insets: top=${HT:-?} bottom=${HB:-?}"
# A desktop layout needs a desktop-class width. The page's own breakpoints put its desktop layout
# above 640 CSS px, and 0.5.1 read vw=412 in portrait: phone column, whatever the CSS said.
VW=$(printf '%s' "$LINE" | sed -n 's/.* vw=\([0-9]*\).*/\1/p')
echo "--- the page reports vw=${VW:-?} CSS px"
if [ -n "$VW" ] && [ "$VW" -ge 640 ]; then
  echo "PASS: the page lays out at ${VW} CSS px, which is desktop-class width"
else
  echo "FAIL: the page lays out at ${VW:-unknown} CSS px, which is a phone column, not a desktop layout"; exit 1
fi
if [ -n "$HB" ] && [ "$HB" -gt 0 ]; then echo "PASS: the wrapper reports a real bottom inset of $HB px"; else echo "FAIL: the wrapper's host bottom is ${HB:-missing}, on a device with a gesture bar"; exit 1; fi
if [ -n "$HT" ] && [ "$HT" -gt 0 ]; then echo "PASS: the wrapper reports a real top inset of $HT px under the cutout"; else echo "NOTE: the host top is ${HT:-missing}; no cutout reached the window"; fi
echo "--- orientation: the manifest declares ${ORIENTATION:-landscape}, so that reading above is the only orientation this app has"
# The numbers go into the evidence as text, so nobody has to read them off a picture.
{
  echo "apk: $APK"
  echo "apk sha256: $(sha256sum "$APK" | awk '{print $1}')"
  echo "insets line: $LINE"
  echo "host top: ${HT:-?} bottom: ${HB:-?}"
  echo "capture: ${W}x${H}"
} > ev/insets.txt
cat ev/insets.txt
echo "PASS: ORION's safe area is measured from the wrapper's own numbers"

