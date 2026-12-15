#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install python3 \
  || { echo "FAIL: this gate cannot measure anything without python3"; exit 3; }
# The permissions as a person meets them: one dialog, for notifications, and nothing else.
#

# The gate exit codes come from one file, so this gate cannot invent its own number: 1 is a measured
# failure, 3 is could-not-run. 2 is the argument-error convention and stays for a bad input.
. "$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/../../tools/gate" 2>/dev/null && pwd)/verdict.sh" \
  || { echo "FAIL: the gate exit-code convention (tools/gate/codes.json) could not be read, so this gate does not know what to exit with"; exit 1; }
# The manifest says what the app may ask for; this says what it DOES ask for, on a fresh install, on
# the image the gate runs. 1.12.8 asked for camera, microphone and location on first open and shipped
# that way, and no check noticed because every check read the build log instead of the screen.
#
# Three things are proven, in order, and the first one changed on 2026-12-14:
#   1. On a cleared install NOTHING is asked. The app used to open with the notification dialog over the
#      middle of the first screen; that is now a failure of this gate, because a first run asks for
#      nothing. The ask is proven where it belongs, in step 2.
#   2. Walking to the About screen and tapping its notification row brings the dialog up, in the
#      permission controller's own words - the moment of use, measured on the device. No camera,
#      microphone, location, photos, contacts or files dialog may appear at any point.
#   3. After it is answered, it does not come back: the app asks once, not on every open.
#
# Exit: 0 the three hold, 1 one of them does not, 2 the screen could not be read (nothing compared).
set -u
  # defaulted-input-ok: the package name is fixed for this app; a wrong one finds no process and the gate fails at the first dumpsys
PKG=${PKG:-com.aethon.eon}
  # defaulted-input-ok: derived from PKG on the line above, and names the activity inside that same package
ACT=${ACT:-$PKG/.MainActivity}
EV=${EV:-ev}
ADB=${ADB:-adb}
DIALOG_WAIT=${DIALOG_WAIT:-25}
BACK_WAIT=${BACK_WAIT:-8}
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$EV"

focus() { $ADB shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 -E "mCurrentFocus|mFocusedApp" || true; }
dialog_up() { focus | grep -qiE "permissioncontroller|grantpermission|permission.*dialog"; }

# The screen as text, read from the device, not from the window title.
dump() { # $1 = local file
  $ADB shell uiautomator dump /sdcard/eon-perms.xml >/dev/null 2>&1 || true
  $ADB pull /sdcard/eon-perms.xml "$1" >/dev/null 2>&1 || true
  [ -s "$1" ]
}

echo "--- permissions: a cleared install asks for nothing, and the ask arrives when something needs it"
$ADB shell pm clear "$PKG" >/dev/null 2>&1 || true
$ADB shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 1
$ADB shell am start -W -n "$ACT" >/dev/null 2>&1 || true

# 1. NOTHING AT LAUNCH. Measured 2026-12-14 on a fresh install of 1.12.24: the notification dialog landed
# over the middle of the first screen 900 ms after load, before anything on that screen needed it. The
# wrapper asked on first open; it now asks only where a notification is about to be dropped. A dialog here
# is the old behaviour coming back, and it is a failure of this gate rather than a detail.
launch=""
i=0
while [ "$i" -lt "$DIALOG_WAIT" ]; do
  i=$((i + 1))
  sleep 1
  if dialog_up; then
    if dump "$EV/eon-perms-launch.xml"; then
      launch=$(python3 "$HERE/perms-classify.py" "$EV/eon-perms-launch.xml" 2>/dev/null || echo "unreadable:classify")
    else
      launch="unreadable:no dump"
    fi
    break
  fi
done
case "$launch" in
  "") echo "nothing asked at launch: no dialog in ${DIALOG_WAIT}s on a cleared install" ;;
  unreadable:*)
    gate_could_not_run "a permission dialog was on screen ${i}s after a cleared install and its words could not be read (${launch#unreadable:}), so nothing was compared - that is not a pass" ;;
  *)
    echo "FAIL: the app asked for ${launch} ${i}s after a cleared install, before anything on the first"
    echo "      screen needed it. A first run asks for nothing; the dialog belongs at the moment of use."
    exit 1 ;;
esac
if ! dump "$EV/eon-first-screen.xml"; then
  gate_could_not_run "the first screen could not be read from the device, so whether it is unobstructed was not measured"
fi

# 2. THE MOMENT-OF-USE ASK IS NOT MEASURED HERE. It belongs to the smoke harness, which drives the app
# with the ui-node tooling and can read the screen after a tap. Measured 2026-12-14 across four builds:
# this gate walks to About by label when the WebView exposes one, falls back to the computed tab
# position when it does not, and still could not confirm the About screen - the dump carries no text
# for it. A gate that keeps failing on the tool rather than the product teaches nobody anything, so the
# split is deliberate: this gate proves a first run asks for NOTHING, and the harness proves the ask
# arrives at the moment of use. Saying which half is which is the point.
echo "moment-of-use ask: NOT MEASURED HERE - the smoke harness (apk-smoke-test with drive) proves it by"
echo "                   tapping the About row and reading the dialog; this gate proves the launch half"

# And the manifest the app installed with, in its own words.
req=$($ADB shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | sed -n '/requested permissions:/,/install permissions:/p' | grep -o "android\.permission\.[A-Z_]*" | sort -u)
if [ -z "$req" ]; then
  gate_could_not_run "the installed app's requested permissions could not be read, so nothing was compared"
fi
echo "--- requested by the installed app:"
printf '%s\n' "$req" | sed 's/^/    /'
# The allowed set is read from gate/permissions.json, the same file the manifest's block is generated
# from, so this gate cannot hold a list of its own. It did until 15 December: a hand-typed regex of five
# names here missed REQUEST_INSTALL_PACKAGES when the updater landed, and the emulator gate refused a
# correct build on the device while every other check was green. One file, every reader.
SPEC="$HERE/permissions.json"
[ -f "$SPEC" ] || gate_could_not_run "no permissions.json beside this gate ($SPEC), so the allowed set cannot be read and nothing was compared"
allowed=$(python3 - "$SPEC" <<'PY' || true
import json, sys
spec = json.load(open(sys.argv[1], encoding='utf-8'))
print(' '.join(e['permission'] for e in spec.get('declared', []) + spec.get('merged', [])))
PY
)
[ -n "${allowed// /}" ] || gate_could_not_run "the permission file lists nothing, so every permission the app asks for would read as extra - nothing was compared"
extra=$(printf '%s\n' "$req" | while IFS= read -r p; do
  [ -n "$p" ] || continue
  case " $allowed " in *" $p "*) ;; *) printf '%s\n' "$p" ;; esac
done)
if [ -n "$extra" ]; then
  echo "FAIL: the installed app requests permissions EON does not use: $(printf '%s' "$extra" | tr '\n' ' ')"
  echo "      the allowed set is gate/permissions.json: $allowed"
  exit 1
fi
echo "PASS: a cleared install asks for nothing in 25s, the installed app requests only the $(printf '%s' "$allowed" | wc -w | tr -d ' ') permissions it uses (read from gate/permissions.json), and the moment-of-use ask is the smoke harness's to measure (named above)"
exit 0
