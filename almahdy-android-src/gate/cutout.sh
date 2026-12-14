#!/usr/bin/env bash
# The top of the screen on a phone that really has a notch.
#
# The emulator's cutout overlay would not enable (the list stayed unchecked), so
# this gate runs on a device profile that ships with a hole punch instead. No
# overlay, no emulation: the inset is real. The proof is a picture plus the
# measurement: the page's own content must start below the notch.
set -u
ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"
PKG=com.aethon.almahdy
APK=${APK:-$(ls "$ROOT"/Almahdy-Android-*.apk 2>/dev/null | head -1)}
EV=ev
mkdir -p "$EV"
echo "--- cutout gate: $APK"
[ -n "$APK" ] || { echo "FAIL: no APK to install"; exit 1; }

adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1 || true
echo "screen: $(adb shell wm size | tr -d '\r' | tr '\n' ' ')"
echo "cutouts on this device: $(adb shell dumpsys display 2>/dev/null | grep -o 'DisplayCutout{[^}]*}' | head -2 | tr '\n' ' ')"
echo "cutout overlays checked: $(adb shell cmd overlay list 2>/dev/null | tr -d '\r' | grep -i cutout | grep '\[x\]' | tr '\n' ' ')"

# The system's own "Viewing full screen" bubble sits over the top of the
# screen on a first immersive launch and the app's first-launch permission
# dialog dims the rest, so the first frame this gate took was the system's
# notice over a scrim, not the app. Both are turned off before the launch:
# the bubble by confirming immersive mode once, the dialog by granting what
# the app would have asked for.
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
adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install "$APK" || { echo "FAIL: the APK did not install"; exit 1; }
for p in android.permission.CAMERA android.permission.RECORD_AUDIO android.permission.POST_NOTIFICATIONS; do
  adb shell pm grant "$PKG" "$p" >/dev/null 2>&1 || echo "NOTE: could not pre-grant $p"
done
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -W -n "$PKG/.MainActivity" --ez almahdy_live_probe true >/dev/null 2>&1 || true
# Photograph it once the page has actually painted, not after a fixed wait.
PAINTED=no
for i in $(seq 1 20); do
  if adb logcat -d -s ALMAHDY:I 2>/dev/null | grep -q "pagepaint ms="; then PAINTED=yes; break; fi
  sleep 2
done
echo "page painted: $PAINTED"
sleep 3
adb exec-out screencap -p > "$EV/almahdy-cutout-full.png" 2>/dev/null || true
adb logcat -d -s ALMAHDY:I > /tmp/cutout-log.txt 2>/dev/null || true
grep "insets status=" /tmp/cutout-log.txt | tail -2 || true
# The whole safe-area line is checked by the shared assert, not by two fields pulled out of it here.
# Until 11 Dec 2026 this gate read only cutoutTop and padBottom, so the line the assert was written
# for - statusTop=63 with padTop=0, the status bar overlapping the page - passed it without a word.
# The assert also answers NOT MEASURED when the app logged no line at all, which is not a pass.
# The latest line is the one that describes the screen being photographed; earlier lines are the
# inset changes during launch.
grep "insets status=" /tmp/cutout-log.txt | tail -1 > /tmp/cutout-insets.txt || true
python3 tools/release/android_insets_assert.py /tmp/cutout-insets.txt
RC=$?
if [ "$RC" -eq 2 ]; then
  echo "NOT MEASURED: the app logged no safe-area line, so nothing here proves the page clears the status bar"
  exit 2
fi
if [ "$RC" -ne 0 ]; then
  echo "FAIL: the app's own safe-area line does not match the insets (the assert above names which)"
  exit 1
fi
CT=$(grep "insets status=" /tmp/cutout-log.txt | tail -1 | sed 's/.* cutoutTop=\([0-9]*\).*/\1/' || true)
echo "cutout reserved at the top: ${CT:-0}px - used by the pixel check below; the padding rule is the assert above"
python3 almahdy-android-src/gate/cutout.py "$EV/almahdy-cutout-full.png" "${CT:-0}" "$EV" || exit 1
ls -l "$EV"/*.png | head
