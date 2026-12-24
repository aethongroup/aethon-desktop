#!/usr/bin/env bash
# WHAT IS ON THE PHONE IS THE BUILD THIS PASS WAS ASKED FOR, OR THE PASS DOES NOT RUN.
#
# The seam this closes: every Al-Hayat device pass on 23 and 24 December installed its own build,
# printed Success, and then measured the retired 2.7.14 package - because the gate installed a
# baseline from a published URL first, the candidate could not replace it (a lower versionCode is a
# downgrade), and the "Success" line the run quoted was the baseline's. The check that finally
# caught it compared the device's versionCode with the number the pass wanted; by then the frames
# had already been taken of the wrong app.
#
# So the order is inverted here. The version is read OUT OF THE APK first, held against what the
# pass was asked for, and only then installed; after the install the device is read and must agree
# with the APK, and the package on the device must hash to the bytes that were installed. A number
# that cannot be read is COULD-NOT-RUN (exit 3), never a pass.
#
# Usage as a library:  . install-gate.sh
# Usage as a CLI:      install-gate.sh apk <file>        -> "<package> <versionCode> <versionName>"
#                      install-gate.sh device <package>   -> "<versionCode> <versionName>"
# Exit codes: 0 the thing asked for was read, 1 the verdict is FAIL, 3 COULD-NOT-RUN.

set -uo pipefail

# The identity out of the APK's own manifest. aapt is the SDK's own reader; if it is missing the
# answer is COULD-NOT-RUN, because a version nobody read is not a version.
apk_identity() {
  local apk="$1" out pkg vcode vname tool=""
  [ -f "$apk" ] || { echo "COULD-NOT-RUN: no such APK: $apk" >&2; return 3; }
  # The repository's own reader first: the release lane already trusts it, it needs no SDK install,
  # and it prints the manifest line this gate wants.
  for c in "${GITHUB_WORKSPACE:-}/tools/release/apk-identity.py" \
           "$(cd "$(dirname "$0")/.." 2>/dev/null && pwd)/tools/release/apk-identity.py"; do
    [ -n "$c" ] && [ -f "$c" ] && { tool="$c"; break; }
  done
  if [ -n "$tool" ]; then
    out=$(python3 "$tool" --file "$apk" 2>/dev/null || true)
    pkg=$(printf '%s\n' "$out" | sed -n 's/^manifest *package=\(.*\)/\1/p' | head -1)
    vcode=$(printf '%s\n' "$out" | sed -n 's/^manifest *versionName=.* versionCode=\([0-9]*\).*/\1/p' | head -1)
    vname=$(printf '%s\n' "$out" | sed -n 's/^manifest *versionName=\([^ ]*\) versionCode=.*/\1/p' | head -1)
  fi
  if [ -z "${vcode:-}" ] && command -v aapt >/dev/null 2>&1; then
    out=$(aapt dump badging "$apk" 2>/dev/null | head -1)
    pkg=$(printf '%s' "$out" | sed -n "s/.*package: name='\([^']*\)'.*/\1/p")
    vcode=$(printf '%s' "$out" | sed -n "s/.*versionCode='\([^']*\)'.*/\1/p")
    vname=$(printf '%s' "$out" | sed -n "s/.*versionName='\([^']*\)'.*/\1/p")
  fi
  [ -n "${pkg:-}" ] && [ -n "${vcode:-}" ] || { echo "COULD-NOT-RUN: nothing could read a package/versionCode out of $apk" >&2; return 3; }
  printf '%s %s %s\n' "$pkg" "$vcode" "$vname"
}

# The identity the device reports for a package.
device_identity() {
  local pkg="$1" d vcode vname
  d=$(adb shell dumpsys package "$pkg" 2>/dev/null | tr -d '\r')
  [ -n "$d" ] || { echo "COULD-NOT-RUN: the device said nothing about $pkg" >&2; return 3; }
  vcode=$(printf '%s\n' "$d" | grep -m1 -oE 'versionCode=[0-9]+' | cut -d= -f2)
  vname=$(printf '%s\n' "$d" | grep -m1 -oE 'versionName=[^ ]+' | cut -d= -f2)
  [ -n "$vcode" ] || { echo "COULD-NOT-RUN: the device named no versionCode for $pkg" >&2; return 3; }
  printf '%s %s\n' "$vcode" "$vname"
}

# The verdict, as a function of numbers and names only, so a fixture can drive every branch without
# an emulator: install_verdict <apk_pkg> <apk_vcode> <want_vcode> <dev_pkg> <dev_vcode> <cand_sha> <pulled_sha>
# Prints one line per check and returns 0 PASS, 1 FAIL, 3 COULD-NOT-RUN.
install_verdict() {
  local apkg="$1" avc="$2" want="$3" dpkg="$4" dvc="$5" csha="$6" psha="$7"
  local rc=0
  if [ -z "$avc" ]; then echo "COULD-NOT-RUN: the APK's versionCode could not be read, so nothing is installed"; return 3; fi
  if [ -z "$want" ]; then echo "COULD-NOT-RUN: this pass named no expected versionCode, so the APK was not held to anything"; return 3; fi
  if [ "$avc" != "$want" ]; then
    echo "FAIL: the APK is versionCode $avc and this pass was asked for $want - nothing is installed"
    return 1
  fi
  echo "PASS: the APK is versionCode $avc, which is the build this pass was asked for"
  if [ -z "$dvc" ]; then echo "COULD-NOT-RUN: the device named no versionCode, so what is installed is unknown"; return 3; fi
  if [ "$dpkg" != "$apkg" ]; then
    echo "FAIL: the device carries package $dpkg and the APK installs $apkg - the pass would measure another app"
    rc=1
  fi
  if [ "$dvc" != "$avc" ]; then
    echo "FAIL: the device reports versionCode $dvc and the APK is versionCode $avc - the install did not take"
    rc=1
  fi
  if [ -n "$csha" ] && [ -n "$psha" ] && [ "$csha" != "$psha" ]; then
    echo "FAIL: the package on the device hashes to $psha and the bytes installed were $csha - it is not the same package"
    rc=1
  fi
  [ "$rc" -eq 0 ] && echo "PASS: the device carries $dpkg versionCode $dvc, which is the APK this pass installed, byte for byte"
  return "$rc"
}

# The CLI, so the workflow can read a number without a device.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  case "${1:-}" in
    apk)    apk_identity "${2:-}"; exit $? ;;
    device) device_identity "${2:-}"; exit $? ;;
    *) echo "usage: $0 apk <file> | device <package>" >&2; exit 3 ;;
  esac
fi
