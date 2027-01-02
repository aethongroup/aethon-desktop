#!/usr/bin/env bash
# One line for what `pm grant` answered, because the raw answer reads like the app is broken.
#
# WHY THIS EXISTS. The device gate presets the app's runtime permissions with `adb shell pm grant` and
# records every refusal. On Android 33 several of the permissions LUCID declares - FOREGROUND_SERVICE,
# INTERNET, ACCESS_NETWORK_STATE, REQUEST_INSTALL_PACKAGES - are not changeable at all, and
# FOREGROUND_SERVICE_SPECIAL_USE does not exist on that level. The platform answers those with a Java stack
# trace ("SecurityException: ... is not a changeable permission type", "IllegalArgumentException: Unknown
# permission"), and in the gate's log those lines sit next to the app's own output where a reader takes them
# for a crash in LUCID. Measured 2027-01-02 in run 53279505168: four SecurityException lines and one
# IllegalArgumentException at 09:42:24, all from the harness, none from the app.
#
# The distinction this keeps: a permission the harness cannot set is not a finding about the build, while a
# grant that was REFUSED for any other reason is. Only the first is quietened, and the raw text is still
# written to the gate's permissions.txt.
#
# usage: perm-grant-note.sh <permission> <pm grant output>
set -uo pipefail
p=${1:-}
out=${2:-}
if [ -z "$out" ]; then
  echo "granted ${p}"
  exit 0
fi
case "$out" in
  *"is not a changeable permission type"*|*"Unknown permission"*)
    echo "not settable by adb on this API level: ${p} - the harness cannot preset it, so any dialog it would raise is measured rather than assumed. Not a finding about the build."
    ;;
  *)
    echo "NOT GRANTED ${p} - ${out}"
    ;;
esac
exit 0
