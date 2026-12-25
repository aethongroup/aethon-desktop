#!/usr/bin/env bash
# The CORTEX gate must install and start the package and class the APK names, not one composed from its id.
# Full changes the applicationId and not the Java package, so "$PKG/.MainActivity" expanded to
# com.aethon.omniverse.full.MainActivity, which does not exist: runs 50348429909 and 50351664760 both kept
# "Error type 3 ... does not exist" in ev-perms/start-W.txt while the run was reported as the app not painting.
#
# Three plants: the fixture parse for all three flavours; the same parse through a planted aapt2 and a planted
# adb driving the real perms.sh, which records every adb call and is asked what it started; and a static guard
# that no gate caller composes the class from the package id.
# Usage: bash apk-component.test.sh [gate dir to test, default this one]
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
GATE=${1:-$HERE}
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fail=0
ok()  { echo "PASS: $1"; }
bad() { echo "FAIL: $1"; fail=1; }

# 1. The parse, on badging text for each flavour and on the three bad shapes.
out=$(bash "$HERE/apk-component.sh" --self-test 2>&1) || bad "the fixture self-test exited non-zero"
printf '%s\n' "$out" | grep -q "PASS: com.aethon.omniverse.full/com.aethon.omniverse.MainActivity" \
  && ok "the full flavour keeps its suffixed id and its unsuffixed class" \
  || bad "the full flavour was not parsed as com.aethon.omniverse.full/com.aethon.omniverse.MainActivity"
printf '%s\n' "$out" | grep -q "PASS: missing, short and ambiguous launchable names are refused" \
  && ok "missing, short and ambiguous launchable names are refused" || bad "a bad badging was accepted"

# 2. The real caller. A planted aapt2 answers for a full-flavour APK, a planted adb records every call and
#    answers enough for the gate to reach its launch line, and the gate is asked what component it started.
#    "ENOUGH" NOW INCLUDES A DEVICE THAT HAS BOOTED. keyguard_settle (keyguard.sh, added 2e751b9 at 17:40) waits
#    up to KG_READY_BUDGET=120s for `getprop sys.boot_completed` to answer 1 before it touches the lock, and this
#    planted adb answered nothing at all - so the wait spent its whole budget inside perms.sh's own 40s ceiling
#    and the launch below was never reached. Measured on a43ae48: "FAIL: perms.sh never started the APK's own
#    activity", with the log ending on twelve `shell getprop sys.boot_completed` calls five seconds apart. It is
#    the same defect a43ae48 fixed in keyguard-verdict.test.sh's harness by setting the budget to 0; here the
#    better answer is the state rather than the switch, because a device that has booted is what the launch is
#    about and the readiness path still gets walked once.
#    The 40s ceiling below is a hang guard and stays: perms.sh is a whole gate run and the planted device cannot
#    carry it past the launch, so it is killed there on purpose. Measured with the boot answer planted, 90s buys
#    nothing - perms.sh still reaches the ceiling, 50s later, because the next phase wants a permission sheet a
#    fake device never draws. What this fixture asserts is the launch component, and that is in the log by then.
mkdir -p "$TMP/bin" "$TMP/run" "$TMP/sdk/build-tools/34.0.0"
cat >"$TMP/bin/aapt2" <<'AAPT'
#!/usr/bin/env bash
case "${1:-}" in
  dump) case "${2:-}" in
    badging) printf "package: name='com.aethon.omniverse.full' versionCode='58708' versionName='5.87.8'\nlaunchable-activity: name='com.aethon.omniverse.MainActivity'  label='CORTEX' icon=''\n";;
    permissions) printf "uses-permission: name='android.permission.CAMERA'\nuses-permission: name='android.permission.ACCESS_FINE_LOCATION'\nuses-permission: name='android.permission.ACCESS_COARSE_LOCATION'\nuses-permission: name='android.permission.RECORD_AUDIO'\n";;
  esac;;
esac
exit 0
AAPT
cat >"$TMP/bin/adb" <<'ADB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$ADB_LOG"
case "$*" in
  *"getprop sys.boot_completed"*) echo 1;;
  *"logcat -d"*) echo "12-18 17:42:31.000  1234  1234 I chromium: console-gate probe true";;
  *"exec-out screencap"*) for i in $(seq 1 400); do printf 'PNG'; done;;
  *"pull /sdcard/ui.xml"*) printf '<hierarchy><node class="android.widget.FrameLayout" text="CORTEX" package="com.aethon.omniverse.full"/></hierarchy>\n' > "${@: -1}";;
  *"settings get secure immersive_mode_confirmations"*) echo confirmed;;
  *"resolve-activity"*) echo "com.google.android.apps.nexuslauncher/com.google.android.apps.nexuslauncher.NexusLauncherActivity";;
  *"dumpsys package"*) printf '  versionCode=58708 minSdk=24 targetSdk=34\n  versionName=5.87.8\n';;
  *"wm size"*) echo "Physical size: 1080x1920";;
  *"pidof"*) echo 4242;;
esac
exit 0
ADB
for t in ffmpeg ffprobe; do printf '#!/usr/bin/env bash\nexit 0\n' >"$TMP/bin/$t"; done
cp "$TMP/bin/aapt2" "$TMP/sdk/build-tools/34.0.0/aapt2"
chmod +x "$TMP/bin"/* "$TMP/sdk/build-tools/34.0.0/aapt2"
: >"$TMP/adb.log"
( cd "$TMP/run" && : >CORTEX-Android-5.87.8-release.apk \
  && PATH="$TMP/bin:$PATH" ANDROID_HOME="$TMP/sdk" ADB_LOG="$TMP/adb.log" \
     timeout 40 bash "$GATE/perms.sh" >"$TMP/perms.out" 2>&1 )
grep -q "the APK launcher is com.aethon.omniverse.full/com.aethon.omniverse.MainActivity" "$TMP/perms.out" \
  && ok "perms.sh reads the launcher out of the APK: full package, unsuffixed class" \
  || { bad "perms.sh did not print the APK's own launcher component"; sed -n '1,10p' "$TMP/perms.out" | sed 's/^/      /'; }
grep -qF -- "-n com.aethon.omniverse.full/com.aethon.omniverse.MainActivity" "$TMP/adb.log" \
  && ok "perms.sh started the class the APK registers" \
  || { bad "perms.sh never started the APK's own activity"; sed -n '1,14p' "$TMP/adb.log" | sed 's/^/      /'; }
if grep -qF -- "com.aethon.omniverse.full/.MainActivity" "$TMP/adb.log"; then
  bad "perms.sh still started the shorthand component that expands to a class that does not exist"
else
  ok "no launch used the shorthand component"
fi
if grep -qE "^install -r CORTEX-Android-5\.87\.8-release\.apk" "$TMP/adb.log" \
   && grep -qx "uninstall com.aethon.omniverse.full" "$TMP/adb.log"; then
  ok "the install and the uninstall name the APK's own package"
else
  bad "the install or uninstall did not use the APK's own package"; grep -E '^(un)?install' "$TMP/adb.log" | sed 's/^/      /'
fi

# 3. The static guard: a caller that composes the class from the package id is the bug, not a style choice.
short=$(grep -nE '(^|[^A-Za-z_])ACT=("?)\$PKG/\.MainActivity' "$GATE"/perms.sh "$GATE"/fullscreen.sh 2>/dev/null)
[ -z "$short" ] && ok "neither caller composes the activity class from the package id" \
  || { bad "a caller composes the activity class from the package id"; printf '%s\n' "$short" | sed 's/^/      /'; }

[ "$fail" = "0" ] && echo "cortex apk component: 7 passed" || { echo "cortex apk component: FAILED"; exit 1; }
