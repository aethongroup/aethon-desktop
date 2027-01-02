#!/usr/bin/env bash
# Install the PREVIOUS published build first, then these bytes over it, and print the line a body can carry.
#
# WHY THIS EXISTS. Every device gate in this fleet installs the new APK on a device that has nothing on it. That is a
# real measurement and it is the wrong one: the failure he reports - "the app is not installed" - is the package
# manager refusing a new build because an older copy cannot be updated over. With nothing on the device there is no
# older copy, so the failure is invisible to a clean install. tools/release/check-body-says-install.py refuses a body
# that reports one, correctly, and until this script existed there was no way for a lane to produce the other.
#
# WHAT IT DOES, IN THIS ORDER, AND WHY THE ORDER IS THE MEASUREMENT:
#   1. reads the package the new APK installs as, and its versionName/versionCode, from the APK itself;
#   2. finds the previous PUBLISHED apk for the same package, and installs it;
#   3. reads the device back, so "the previous build was there" is a fact and not an assumption;
#   4. installs the new apk with -r, which is the update path a person's phone takes;
#   5. reads the device back again and refuses if the package went away, if the versionCode did not rise, or if the
#      install reported anything other than Success;
#   6. opens it and checks it is the window in front;
#   7. prints one UPGRADE PROOF line naming the device, the previous version and the new one.
#
# IT REFUSES RATHER THAN GUESSING. No adb, no device, no previous apk, or a package name it cannot read is
# COULD-NOT-RUN (exit 3) and prints nothing that a body could quote - a line written without those steps is the
# thing this exists to stop.
#
# Usage: upgrade-over-previous.sh --new APK --previous APK --package com.example.app [--serial S] [--out DIR]
# Exit: 0 the line is on stdout, 1 the update failed, 3 could not run
set -uo pipefail

# THE REFUSALS ARE THE POINT, SO THEY ARE FIXTURED. A tool that prints a line a release body can quote is only worth
# having if every way it could print that line without having measured anything is closed. Each case below runs the
# real script against stubs and asserts both the exit code and that NO UPGRADE PROOF line came out.
self_test() {
  local root ok=0 total=0
  root=$(mktemp -d)
  mkdir -p "$root/bin" "$root/apks"
  # aapt: the package line the script greps, read from a sidecar the case writes.
  cat > "$root/bin/aapt" <<'STUB'
#!/usr/bin/env bash
apk="${@: -1}"; [ -f "$apk.meta" ] || { echo "no badging" >&2; exit 1; }
read -r pkg vn vc < "$apk.meta"
printf "package: name='%s' versionCode='%s' versionName='%s'\n" "$pkg" "$vc" "$vn"
STUB
  # adb: enough of a device to answer the questions the script asks, and a state file so the read-back is real.
  cat > "$root/bin/adb" <<'STUB'
#!/usr/bin/env bash
[ -n "${ADB_DEAD:-}" ] && exit 1
st="$ADB_STATE"
case "$*" in
  *"getprop ro.product.name"*) echo "sdk_gphone64_x86_64" ;;
  *"getprop ro.build.version.sdk"*) echo "33" ;;
  *"getprop ro.kernel.qemu"*) echo "1" ;;
  "install -r "*)
    apk="${@: -1}"
    [ -f "$apk.refuse" ] && { echo "Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE]"; exit 1; }
    read -r pkg vn vc < "$apk.meta"; echo "$pkg $vn $vc" > "$st"; echo "Success" ;;
  *"dumpsys package"*) read -r pkg vn vc < "$st" 2>/dev/null || exit 0; printf "    versionCode=%s\n    versionName=%s\n" "$vc" "$vn" ;;
  *"shell monkey"*) : ;;
  *"dumpsys window"*) read -r pkg vn vc < "$st" 2>/dev/null || exit 0; echo "  mCurrentFocus=Window{1 u0 $pkg/.Main}" ;;
  *) : ;;
esac
STUB
  chmod +x "$root/bin/aapt" "$root/bin/adb"
  mkdir -p "$root/apks"
  printf 'com.example.app 1.0.8 8\n' > "$root/apks/prev.apk.meta"; : > "$root/apks/prev.apk"
  printf 'com.example.app 1.0.9 9\n' > "$root/apks/new.apk.meta";  : > "$root/apks/new.apk"

  case_() { # name want_exit want_line args... (extra env in CASE_ENV)
    local name="$1" want="$2" wantline="$3"; shift 3
    total=$((total+1))
    local out rc
    out=$(env PATH="$root/bin:$PATH" ADB_STATE="$root/state" ${CASE_ENV:-} bash "${BASH_SOURCE[0]}" "$@" 2>&1); rc=$?
    local has=no; printf '%s' "$out" | grep -q "UPGRADE PROOF:" && has=yes
    if [ "$rc" = "$want" ] && [ "$has" = "$wantline" ]; then ok=$((ok+1)); echo "PASS self-test: $name (exit $rc, line $has)"
    else echo "FAIL self-test: $name: exit $rc wanted $want, line $has wanted $wantline"; printf '%s\n' "$out" | sed 's/^/    /' | head -6; fi
  }

  reset() { printf 'com.example.app 1.0.8 8\n' > "$root/apks/prev.apk.meta"
            printf 'com.example.app 1.0.9 9\n' > "$root/apks/new.apk.meta"
            rm -f "$root/apks/new.apk.refuse" "$root/state"; CASE_ENV=""; }

  reset; case_ "a new apk that is not there"         3 no --new "$root/apks/none.apk" --previous "$root/apks/prev.apk" --package com.example.app
  reset; case_ "no previous apk to install over"     3 no --new "$root/apks/new.apk" --previous "$root/apks/none.apk" --package com.example.app
  reset; CASE_ENV="ADB_DEAD=1"
         case_ "no device answers"                   3 no --new "$root/apks/new.apk" --previous "$root/apks/prev.apk" --package com.example.app
  reset; rm -f "$root/apks/new.apk.meta"
         case_ "the package cannot be read"          3 no --new "$root/apks/new.apk" --previous "$root/apks/prev.apk" --package com.example.app
  reset; printf 'com.other.app 1.0.8 8\n' > "$root/apks/prev.apk.meta"
         case_ "two different apps"                  3 no --new "$root/apks/new.apk" --previous "$root/apks/prev.apk" --package com.example.app
  reset; printf 'com.example.app 1.0.9 8\n' > "$root/apks/new.apk.meta"
         case_ "a versionCode that does not rise"    1 no --new "$root/apks/new.apk" --previous "$root/apks/prev.apk" --package com.example.app
  reset; : > "$root/apks/new.apk.refuse"
         case_ "the update is refused by the device" 1 no --new "$root/apks/new.apk" --previous "$root/apks/prev.apk" --package com.example.app
  reset; case_ "a real upgrade"                      0 yes --new "$root/apks/new.apk" --previous "$root/apks/prev.apk" --package com.example.app
  rm -rf "$root"
  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
}
if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

NEW=""; PREV=""; PKG=""; SERIAL=""; OUT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --new) NEW="${2:?}"; shift 2 ;;
    --previous) PREV="${2:?}"; shift 2 ;;
    --package) PKG="${2:?}"; shift 2 ;;
    --serial) SERIAL="${2:?}"; shift 2 ;;
    --out) OUT="${2:?}"; shift 2 ;;
    *) echo "upgrade-over-previous: unknown argument $1" >&2; exit 2 ;;
  esac
done
[ -n "$NEW" ] && [ -n "$PREV" ] && [ -n "$PKG" ] || { echo "usage: upgrade-over-previous.sh --new APK --previous APK --package PKG [--serial S] [--out DIR]" >&2; exit 2; }
[ -f "$NEW" ] || { echo "COULD-NOT-RUN: no apk at $NEW, so nothing was installed"; exit 3; }
[ -f "$PREV" ] || { echo "COULD-NOT-RUN: no previous apk at $PREV, so there is no build to install over"; exit 3; }
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: adb is not on PATH, so no device was measured"; exit 3; }
command -v aapt >/dev/null 2>&1 || command -v aapt2 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: neither aapt nor aapt2 is on PATH, so the apk's package and version were not read"; exit 3; }
OUT="${OUT:-$(mktemp -d)}"; mkdir -p "$OUT"
A="adb"; [ -n "$SERIAL" ] && A="adb -s $SERIAL"

read_pkg() { # read_pkg <apk> -> "pkg versionName versionCode"
  local apk="$1" dump
  dump=$( (aapt dump badging "$apk" 2>/dev/null || aapt2 dump badging "$apk" 2>/dev/null) ) || return 1
  local p vn vc
  p=$(printf '%s\n' "$dump" | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | head -1)
  vn=$(printf '%s\n' "$dump" | sed -n "s/.*versionName='\([^']*\)'.*/\1/p" | head -1)
  vc=$(printf '%s\n' "$dump" | sed -n "s/.*versionCode='\([^']*\)'.*/\1/p" | head -1)
  [ -n "$p" ] && [ -n "$vc" ] || return 1
  printf '%s %s %s\n' "$p" "${vn:-unknown}" "$vc"
}

NEWP=$(read_pkg "$NEW") || { echo "COULD-NOT-RUN: the package name or versionCode of $NEW could not be read, so what it installs as was not measured"; exit 3; }
PREVP=$(read_pkg "$PREV") || { echo "COULD-NOT-RUN: the package name or versionCode of $PREV could not be read, so what it installs as was not measured"; exit 3; }
set -- $NEWP; NEW_PKG=$1; NEW_VN=$2; NEW_VC=$3
set -- $PREVP; PREV_PKG=$1; PREV_VN=$2; PREV_VC=$3
# THE TWO APKS HAVE TO BE THE SAME APP. Installing one product's build over another's is not an upgrade, and the
# package manager would refuse it anyway - but it would refuse it as an install error rather than as this.
[ "$NEW_PKG" = "$PREV_PKG" ] || { echo "COULD-NOT-RUN: the new apk is $NEW_PKG and the previous one is $PREV_PKG, so these are not two builds of one app"; exit 3; }
[ "$NEW_PKG" = "$PKG" ] || { echo "COULD-NOT-RUN: the caller said $PKG and the apk installs as $NEW_PKG, so which app this measured is not established"; exit 3; }
[ "$NEW_VC" -gt "$PREV_VC" ] 2>/dev/null || { echo "FAIL: the new versionCode $NEW_VC does not rise above the previous $PREV_VC, so this apk cannot install over it"; exit 1; }

DEVICE=$($A shell getprop ro.product.name 2>/dev/null | tr -d '\r')
SDK=$($A shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r')
[ -n "$DEVICE" ] && [ -n "$SDK" ] || { echo "COULD-NOT-RUN: no device answered, so nothing was installed"; exit 3; }
EMU=$($A shell getprop ro.kernel.qemu 2>/dev/null | tr -d '\r'); [ "$EMU" = "1" ] || EMU=0

echo "=== 1. the previous published build: $PREV_VN ($PREV_VC)"; $A install -r "$PREV" > "$OUT/install-previous.txt" 2>&1
grep -q "Success" "$OUT/install-previous.txt" || { cat "$OUT/install-previous.txt"; echo "COULD-NOT-RUN: the previous build did not install, so there is no upgrade to measure"; exit 3; }
$A shell dumpsys package "$NEW_PKG" 2>/dev/null | grep -E "versionName|versionCode" | head -2 > "$OUT/previous-on-device.txt"
grep -q "versionCode=$PREV_VC" "$OUT/previous-on-device.txt" || { cat "$OUT/previous-on-device.txt"; echo "COULD-NOT-RUN: after installing the previous build the device does not report versionCode $PREV_VC, so what is on it was not measured"; exit 3; }

echo "=== 2. these bytes over it: $NEW_VN ($NEW_VC)"; $A install -r "$NEW" > "$OUT/install-new.txt" 2>&1
cat "$OUT/install-new.txt"
grep -q "Success" "$OUT/install-new.txt" || { echo "FAIL: the new build did not install over the previous one - this is the failure he reports"; exit 1; }
$A shell dumpsys package "$NEW_PKG" 2>/dev/null | grep -E "versionName|versionCode" | head -2 > "$OUT/new-on-device.txt"
grep -q "versionCode=$NEW_VC" "$OUT/new-on-device.txt" || { cat "$OUT/new-on-device.txt"; echo "FAIL: after the update the device does not report versionCode $NEW_VC"; exit 1; }

echo "=== 3. it opens, and it is in front"
$A shell monkey -p "$NEW_PKG" -c android.intent.category.LAUNCHER 1 > "$OUT/launch.txt" 2>&1 || true
FRONT=""
for _ in $(seq 1 20); do
  # THE PACKAGE IS TAKEN OUT OF THE FOCUS LINE WITHOUT A GREEDY MATCH. `sed 's/.*mCurrentFocus=.*\(pkg\/act\)/\1/'`
  # gives "/.Main": the `.*` before the group eats "com.example." and what is left starts at the slash. The fixture's
  # last case is what caught it - the first version of this line passed every refusal and failed the one real upgrade.
  FRONT=$($A shell dumpsys window 2>/dev/null | grep -o 'mCurrentFocus=[^}]*' \
            | grep -o '[A-Za-z0-9_.]*/[A-Za-z0-9_.$]*' | head -1)
  case "$FRONT" in "$NEW_PKG"/*) break ;; esac
  sleep 1
done
case "$FRONT" in
  "$NEW_PKG"/*) : ;;
  *) echo "FAIL: $NEW_PKG was installed over the previous build but is not the window in front (front: ${FRONT:-nothing})"; exit 1 ;;
esac

echo "UPGRADE PROOF: device $DEVICE api $SDK (emulator=$EMU) | previous $PREV_PKG $PREV_VN ($PREV_VC) | new $NEW_VN (versionCode $NEW_VC) | installed over the previous build with nothing removed, opened, and is the foreground window"
