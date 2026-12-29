#!/bin/bash
# Install an APK on an Android emulator and read the version back OUT OF THE INSTALLED PACKAGE.
#
# WHY THIS IS A SCRIPT AND NOT THE MARKETPLACE ACTION. On 2026-12-28 the action's step ran for ten minutes and
# then said "Timeout waiting for emulator to boot", which reads like a broken package. The emulator had refused
# to start at 10:28:59Z and said so in one line the action did not surface:
#   ERROR | Software CPU emulation (-accel off) is not supported. A hardware CPU accelerator is required (or
#   set ANDROID_I_WANT_MY_TCG=yes to force TCG software emulation).
# These runners have no /dev/kvm. So: the accelerator is checked first and named, software emulation is an
# explicit opt-in rather than something that happens by accident, and the boot prints a line a minute so a slow
# boot reads differently from a dead one.
#
# Usage:
#   android-emulator-install-proof.sh --apk PATH --package com.example.app --expect-version 1.0.1 \
#     [--api 30] [--timeout 1800] [--avd mkt] [--tcg]
#
# Exit: 0 installed and proven on the device, 1 the package did not install or did not run (named), 3 this
#       could not be attempted (no accelerator and no TCG opt-in, no SDK, no system image) - an inability to
#       look is never a pass, and never a statement that the package does not install.
set -uo pipefail
# WHERE THIS SCRIPT LIVES. android-screen-text.py sits beside it, and line 191 called it as $HERE/... while
# nothing ever set HERE: run 52293460620 installed LUCID, read the screen dump, and then died on
# "line 191: HERE: unbound variable" with the dump already in hand. Derived from this file, never from the
# caller's working directory.
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

APK=""; PKG=""; WANT=""; API=30; TIMEOUT=1800; AVD=mkt; TCG=no; RECORD=""; SCREEN_READ=0; SHOT=""; TAP_TEXT=""; ERROR_DIALOGS=hidden
while [ $# -gt 0 ]; do
  case "$1" in
    --apk) APK="$2"; shift 2 ;;
    --package) PKG="$2"; shift 2 ;;
    --expect-version) WANT="$2"; shift 2 ;;
    --api) API="$2"; shift 2 ;;
    --timeout) TIMEOUT="$2"; shift 2 ;;
    --avd) AVD="$2"; shift 2 ;;
    --record) RECORD="$2"; shift 2 ;;
    --screen-read) SCREEN_READ="$2"; shift 2 ;;
    --screenshot) SHOT="$2"; shift 2 ;;
    --tap-text) TAP_TEXT="$2"; shift 2 ;;
    --error-dialogs) ERROR_DIALOGS="$2"; shift 2 ;;
    --tcg) TCG=yes; shift ;;
    *) echo "COULD-NOT-RUN: unknown argument $1"; exit 3 ;;
  esac
done
[ -n "$APK" ] && [ -n "$PKG" ] || { echo "COULD-NOT-RUN: --apk and --package are required"; exit 3; }
[ -f "$APK" ] || { echo "COULD-NOT-RUN: there is no APK at $APK, so nothing could be installed"; exit 3; }

SDK="${ANDROID_HOME:-/usr/local/lib/android/sdk}"
[ -d "$SDK" ] || { echo "COULD-NOT-RUN: no Android SDK at $SDK"; exit 3; }
ADB="$SDK/platform-tools/adb"
EMU="$SDK/emulator/emulator"
SM=$(ls "$SDK"/cmdline-tools/*/bin/sdkmanager 2>/dev/null | sort -V | tail -1)
AVDM=$(ls "$SDK"/cmdline-tools/*/bin/avdmanager 2>/dev/null | sort -V | tail -1)
[ -n "$SM" ] && [ -n "$AVDM" ] || { echo "COULD-NOT-RUN: no sdkmanager/avdmanager under $SDK/cmdline-tools"; exit 3; }

# 1. THE ACCELERATOR, BEFORE ANYTHING ELSE. No /dev/kvm and no explicit --tcg means this run cannot install
#    anything, and that is said here rather than ten minutes later as a boot timeout.
ACCEL=none
if [ -r /dev/kvm ] && [ -w /dev/kvm ]; then
  ACCEL=kvm
elif [ "$TCG" = yes ]; then
  ACCEL=tcg
else
  echo "COULD-NOT-RUN: this runner has no usable /dev/kvm, so the emulator has no hardware accelerator, and software emulation was not opted into (--tcg). Nothing was installed and nothing is claimed about whether this package installs."
  echo "                The emulator's own words when it is started without either: 'Software CPU emulation (-accel off) is not supported. A hardware CPU accelerator is required (or set ANDROID_I_WANT_MY_TCG=yes to force TCG software emulation).'"
  exit 3
fi
echo "accelerator: $ACCEL (api $API, boot timeout ${TIMEOUT}s)"

# THE LIGHTER IMAGE. google_apis runs the Play services stack, and under software emulation that stack is what
# the watchdog kills: run 52280924538 booted in 309s, answered a package query, and then the package service
# disappeared mid-install ("cmd: Can't find service: package") - system_server restarting under TCG. The default
# image carries the same Android and a fraction of the services.
IMAGE="system-images;android-$API;default;x86_64"
echo "system image: $IMAGE"
# THE RUNNER IMAGE DOES NOT CARRY EVERY PIECE. Measured 2026-12-28 (run 52277838456): ubuntu-latest has the SDK
# and cmdline-tools but no emulator binary at all, so checking for it before installing stopped the step as
# COULD-NOT-RUN on the first attempt. The packages are asked for here and the binaries are checked after.
yes | "$SM" --licenses >/dev/null 2>&1 || true
"$SM" "$IMAGE" "platform-tools" "emulator" > /tmp/mkt-sdk.log 2>&1 || { tail -15 /tmp/mkt-sdk.log; echo "COULD-NOT-RUN: the system image $IMAGE, platform-tools and the emulator could not be installed, so no device existed to install onto"; exit 3; }
[ -x "$ADB" ] || { echo "COULD-NOT-RUN: no adb at $ADB after installing platform-tools"; exit 3; }
[ -x "$EMU" ] || { echo "COULD-NOT-RUN: no emulator binary at $EMU after installing the emulator package"; exit 3; }

# THE AVD IS VERIFIED, NOT ASSUMED. Run 52278143039 spent 60s watching an emulator told to open an AVD that did
# not exist: avdmanager printed nothing, exited 0, and its output had gone to a file nobody read, so the first
# sign was "Unknown AVD name [mkt]" from the emulator a minute later. The directory is named explicitly, the
# output stays in the log, and the .ini is checked before the emulator starts.
export ANDROID_AVD_HOME="${ANDROID_AVD_HOME:-$HOME/.android/avd}"
mkdir -p "$ANDROID_AVD_HOME"
echo "avd home: $ANDROID_AVD_HOME"
echo no | "$AVDM" create avd --force -n "$AVD" -k "$IMAGE" --device pixel_2 2>&1 | tee /tmp/mkt-avd.log | sed 's/^/    avdmanager: /'
if [ ! -f "$ANDROID_AVD_HOME/$AVD.ini" ]; then
  echo "COULD-NOT-RUN: avdmanager finished and there is no $AVD.ini in $ANDROID_AVD_HOME, so no AVD existed to start. Its output:"
  sed 's/^/    /' /tmp/mkt-avd.log
  exit 3
fi
printf 'hw.cpu.ncore=4\nhw.ramSize=4096\n' >> "$ANDROID_AVD_HOME/$AVD.avd/config.ini" 2>/dev/null || true
echo "avd created: $ANDROID_AVD_HOME/$AVD.ini"

# 2. START IT. Software emulation is forced only when it was asked for, and the emulator is told so in the one
#    variable it reads for that, rather than by passing a flag it rejects.
EMU_ARGS=(-avd "$AVD" -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -port 5554)
if [ "$ACCEL" = tcg ]; then
  export ANDROID_I_WANT_MY_TCG=yes
  EMU_ARGS+=(-accel off)
fi
"$EMU" "${EMU_ARGS[@]}" > /tmp/mkt-emu.log 2>&1 &
EMU_PID=$!
trap '[ -n "${EMU_PID:-}" ] && kill "$EMU_PID" 2>/dev/null' EXIT

# 3. WAIT FOR BOOT, SAYING SO ONCE A MINUTE. A dead emulator and a slow boot must not read the same: if the
#    emulator process is gone, this stops immediately with its own last lines.
START=$(date +%s)
BOOTED=no
while :; do
  NOW=$(date +%s); EL=$((NOW - START))
  if ! kill -0 "$EMU_PID" 2>/dev/null; then
    echo "COULD-NOT-RUN: the emulator process exited after ${EL}s without booting. Its last lines:"
    tail -8 /tmp/mkt-emu.log | sed 's/^/    /'
    exit 3
  fi
  if "$ADB" -s emulator-5554 shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' | grep -q '^1$'; then
    BOOTED=yes; echo "booted after ${EL}s ($ACCEL)"; break
  fi
  if [ "$EL" -ge "$TIMEOUT" ]; then
    echo "COULD-NOT-RUN: the emulator did not finish booting within ${TIMEOUT}s ($ACCEL). Nothing was installed, so nothing is claimed about whether this package installs."
    tail -8 /tmp/mkt-emu.log | sed 's/^/    /'
    exit 3
  fi
  echo "  ${EL}s: not booted yet ($ACCEL); emulator alive, adb sees $("$ADB" devices 2>/dev/null | grep -c emulator-5554) device(s)"
  sleep 60
done
[ "$BOOTED" = yes ] || exit 3

# 3b. BOOTED IS NOT READY. Run 52278694028 booted at 302s and then failed the install with
#     "adb: failed to install ...: cmd: Failure calling service package: Broken pipe (32)" - the package manager
#     service was not answering yet, which under software emulation is minutes after sys.boot_completed. The
#     device is asked whether it can answer a package query before the package is pushed to it, and the install
#     itself is retried, because a broken pipe at this point is the device's timing and not the package's fault.
READY=no
for i in $(seq 1 60); do
  if "$ADB" -s emulator-5554 shell cmd package list packages >/dev/null 2>&1; then READY=yes; break; fi
  echo "  package manager not answering yet (${i}0s after boot)"
  sleep 10
done
[ "$READY" = yes ] || { echo "COULD-NOT-RUN: the device booted and its package manager never answered, so no install could be attempted"; exit 3; }
echo "package manager answering"
# THE EMULATOR MUST NOT PUT ITS OWN DIALOG IN FRONT OF THE APP. Run 52295668097 read LUCID's screen and got
# Android's own "System UI isn't responding" dialog, then reported that the screen carried neither the refusal
# nor an address field: true, and useless, because the dialog sat in front of an app that was online behind it.
# hide_error_dialogs stops the platform raising that dialog at all.
case "$ERROR_DIALOGS" in
  hidden) "$ADB" -s emulator-5554 shell settings put global hide_error_dialogs 1 >/dev/null 2>&1 || true
          echo "error dialogs: HIDDEN (hide_error_dialogs=1). A crash or ANR dialog cannot cover the app on this run." ;;
  visible) "$ADB" -s emulator-5554 shell settings put global hide_error_dialogs 0 >/dev/null 2>&1 || true
          echo "error dialogs: VISIBLE (hide_error_dialogs=0). Nothing is suppressed, so a dialog the platform raises WILL be seen - and a permission dialog is what this setting must not hide." ;;
  *) echo "COULD-NOT-RUN: --error-dialogs takes hidden or visible, got '$ERROR_DIALOGS'"; exit 3 ;;
esac

# 4. THE PROOF IS THE INSTALL. Everything below reads the DEVICE, never the build.
IRC=1
for attempt in 1 2 3; do
  "$ADB" -s emulator-5554 install -r "$APK" > /tmp/mkt-install.log 2>&1
  IRC=$?
  [ "$IRC" -eq 0 ] && break
  # A DEVICE WHOSE PACKAGE SERVICE IS RESTARTING IS NOT A PACKAGE THAT WAS REFUSED. Both messages come from
  # system_server going away under software emulation; anything else is a real refusal and stops at once.
  grep -qE "Broken pipe|Can't find service: package" /tmp/mkt-install.log || break
  echo "  install attempt $attempt hit a restarting package service; waiting 30s and retrying"
  sleep 30
done
tail -3 /tmp/mkt-install.log | sed 's/^/    /'
[ "$IRC" -eq 0 ] || { echo "FAIL: adb install exited $IRC, so the package is not on the device and nothing was proven"; exit 1; }
"$ADB" -s emulator-5554 shell pm list packages 2>/dev/null | tr -d '\r' | grep -qx "package:$PKG" \
  || { echo "FAIL: adb install reported success and $PKG is not in the device's package list"; exit 1; }
VN=$("$ADB" -s emulator-5554 shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 versionName | cut -d= -f2 | tr -d ' ')
echo "    installed versionName: ${VN:-<none>}"
[ -n "$VN" ] || { echo "FAIL: $PKG is installed and the device names no versionName for it"; exit 1; }
if [ -n "$WANT" ] && [ "$VN" != "$WANT" ]; then
  echo "FAIL: the device says $VN and this cut built $WANT - the package installed is not the package built"
  exit 1
fi
"$ADB" -s emulator-5554 shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
sleep 5
"$ADB" -s emulator-5554 shell pidof "$PKG" >/dev/null 2>&1 \
  || { echo "FAIL: $PKG is installed but has no running process five seconds after launch"; exit 1; }
echo "install proof: $PKG $VN installed on android-$API ($ACCEL), launched, process alive"

# 5. WHAT THE SCREEN SAYS, READ OFF THE DEVICE. Optional, because not every cut has something to read. The UI
#    hierarchy is dumped and every text attribute is printed verbatim, plus a screenshot; a blank read is
#    reported as a blank read rather than as a pass.
if [ "${SCREEN_READ:-0}" -gt 0 ] 2>/dev/null; then
  echo "waiting ${SCREEN_READ}s before reading the screen"
  sleep "$SCREEN_READ"
  # THE DUMP HAS TWO SHAPES AND THE FIRST ONE FAILED SILENTLY. Run 52291671886 installed LUCID, launched it and
  # then said "the UI hierarchy could not be dumped" with the command's output thrown away. `uiautomator dump`
  # with no path writes /sdcard/window_dump.xml and says so; with a path it may refuse. Both are tried, the
  # output is kept, and the file that exists is the one pulled.
  DUMP_OUT=$("$ADB" -s emulator-5554 shell uiautomator dump 2>&1 || true)
  echo "uiautomator dump: ${DUMP_OUT:-<no output>}"
  SRC=/sdcard/window_dump.xml
  case "$DUMP_OUT" in
    *"dumped to:"*) SRC=$(printf '%s' "$DUMP_OUT" | sed -n 's/.*dumped to: *//p' | tr -d '\r') ;;
    *) DUMP2=$("$ADB" -s emulator-5554 shell uiautomator dump /sdcard/ui.xml 2>&1 || true); echo "uiautomator dump /sdcard/ui.xml: ${DUMP2:-<no output>}"; [ -n "$DUMP2" ] && SRC=/sdcard/ui.xml ;;
  esac
  "$ADB" -s emulator-5554 pull "$SRC" /tmp/ui.xml >/dev/null 2>&1 || true
  # A SYSTEM DIALOG IS NOT THE APP. If the dump carries one, it is dismissed once and the screen read again; if
  # it is still there, the report says so by name rather than "neither the refusal nor an address field".
  if grep -qiE "isn.t responding|Close app" /tmp/ui.xml 2>/dev/null; then
    echo "a system dialog is in front of the app; dismissing it with the back key and reading again"
    "$ADB" -s emulator-5554 shell input keyevent 4 >/dev/null 2>&1 || true
    sleep 5
    DUMP_D=$("$ADB" -s emulator-5554 shell uiautomator dump 2>&1 || true)
    echo "uiautomator dump (after dismissing the dialog): ${DUMP_D:-<no output>}"
    case "$DUMP_D" in
      *"dumped to:"*) SRC=$(printf '%s' "$DUMP_D" | sed -n 's/.*dumped to: *//p' | tr -d '\r') ;;
    esac
    "$ADB" -s emulator-5554 pull "$SRC" /tmp/ui.xml >/dev/null 2>&1 || true
    if grep -qiE "isn.t responding|Close app" /tmp/ui.xml 2>/dev/null; then
      echo "COULD-NOT-RUN: a system dialog is on the device, so the app's own screen was not on top and nothing is claimed about it"
    fi
  fi
  if [ -s /tmp/ui.xml ]; then
    echo "--- screen text (verbatim) ---"
    python3 "$HERE/android-screen-text.py" /tmp/ui.xml
    echo "--- end screen text ---"
    echo "screen node count: $(grep -o '<node' /tmp/ui.xml | wc -l)"
    # EVERY NODE, AS READ, BEFORE ANYTHING IS CONCLUDED. Run 52298749350 said "no node with the text Sign in"
    # with 7 nodes read and a screenshot of the control on the screen, and nothing in the log could say whether
    # the page exposed nothing, the control had no name at that moment, or the dump was of another window. The
    # table answers all three: how many nodes carried a text and a content-desc, which package each came from,
    # and how many windows the dump held. It costs a few lines in a log and it is the difference between a
    # finding and a guess.
    echo "--- every node, as read (text, content-desc, package, window) ---"
    python3 "$HERE/android-screen-text.py" /tmp/ui.xml --table
    echo "--- end every node ---"
    # WHAT THIS DUMP IS, BEFORE ANYONE READS IT AS A FACT ABOUT A CONTROL. "No node carries Sign in" and "the
    # WebView exposed nothing" are different sentences with different owners, and only one of them is a defect
    # in the app.
    echo "screen shape: $(python3 "$HERE/android-screen-text.py" /tmp/ui.xml --shape)"
    # FRAME ONE, BEFORE ANYTHING IS TAPPED. A proof of what the first launch shows needs the picture taken
    # before the tap, not after it: the room's permission question is only worth anything if the screen that
    # preceded it was the app itself.
    if [ -n "${SHOT:-}" ]; then
      "$ADB" -s emulator-5554 exec-out screencap -p > "$SHOT" 2>/dev/null || true
      if [ -s "$SHOT" ]; then echo "screenshot (before the tap): $SHOT ($(wc -c < "$SHOT") bytes)"; else echo "COULD-NOT-RUN: the screenshot before the tap came back empty"; fi
    fi
    # OPEN THE THING THE GATE WAS ASKED ABOUT. A screen with a button on it is not the screen behind the button:
    # LUCID's sign-in sheet only exists after its "Sign in" control is tapped, so a gate that never taps can only
    # ever answer "neither the refusal nor an address field". The tap is at the node's own bounds, and what it
    # opens is printed under its own markers.
    if [ -n "$TAP_TEXT" ]; then
      TAP_ERR=$(mktemp)
      COORD=$(python3 "$HERE/android-screen-text.py" /tmp/ui.xml --tap-center "$TAP_TEXT" 2>"$TAP_ERR" || true)
      if [ -z "$COORD" ]; then
        # THE MISS CARRIES ITS EVIDENCE. The reader printed the whole table to stderr; it goes in the log here,
        # so the sentence below is a finding about this screen rather than a conclusion with nothing under it.
        echo "--- what the tap target search actually saw ---"
        cat "$TAP_ERR"
        echo "--- end tap target search ---"
        echo "COULD-NOT-RUN: no node in this dump carried \"$TAP_TEXT\" in text= or content-desc=, across $(grep -o '<node' /tmp/ui.xml | wc -l) node(s) in $(python3 "$HERE/android-screen-text.py" /tmp/ui.xml --table | sed -n 's/^windows in the dump: //p') window(s), so it was not tapped and what is behind it was not read"
      else
        echo "tapping \"$TAP_TEXT\" at $COORD"
        "$ADB" -s emulator-5554 shell input tap $COORD >/dev/null 2>&1 || true
        sleep 8
        DUMP_T=$("$ADB" -s emulator-5554 shell uiautomator dump 2>&1 || true)
        echo "uiautomator dump (after the tap): ${DUMP_T:-<no output>}"
        case "$DUMP_T" in
          *"dumped to:"*) SRC=$(printf '%s' "$DUMP_T" | sed -n 's/.*dumped to: *//p' | tr -d '\r') ;;
        esac
        "$ADB" -s emulator-5554 pull "$SRC" /tmp/ui2.xml >/dev/null 2>&1 || true
        if [ -s /tmp/ui2.xml ]; then
          echo "--- screen text after tapping (verbatim) ---"
          python3 "$HERE/android-screen-text.py" /tmp/ui2.xml || echo "COULD-NOT-RUN: the screen after the tap could not be read"
          echo "--- end screen text after tapping ---"
          # The sheet's own table too: this is the screen the gate was built to read, and the same three
          # questions apply to it as to the screen behind it.
          echo "--- every node on the sheet, as read ---"
          python3 "$HERE/android-screen-text.py" /tmp/ui2.xml --table
          echo "--- end every node on the sheet ---"
          if [ -n "${SHOT:-}" ]; then
            SHOT2="${SHOT%.png}-after.png"
            "$ADB" -s emulator-5554 exec-out screencap -p > "$SHOT2" 2>/dev/null || true
            if [ -s "$SHOT2" ]; then echo "screenshot (after the tap): $SHOT2 ($(wc -c < "$SHOT2") bytes)"; else echo "COULD-NOT-RUN: the screenshot after the tap came back empty"; fi
          fi
        else
          echo "COULD-NOT-RUN: the screen after the tap could not be pulled, so nothing is claimed about what it says"
        fi
      fi
    fi
  else
    echo "COULD-NOT-RUN: the UI hierarchy could not be dumped, so nothing is claimed about what the screen says"
  fi
fi
# WHAT WAS MEASURED, FOR THE RELEASE BODY TO READ RATHER THAN RESTATE. A body written from memory is how a
# release ends up claiming an emulator it never used; this file is the only source the publish step may quote.
if [ -n "$RECORD" ]; then
  cat > "$RECORD" <<JSON
{"package":"$PKG","version":"$VN","api":$API,"accel":"$ACCEL","bootSeconds":$EL,"installed":true,"launched":true,"processAlive":true}
JSON
  echo "recorded: $RECORD"
fi
exit 0
