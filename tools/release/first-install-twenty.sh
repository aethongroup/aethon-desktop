#!/usr/bin/env bash
# Every publish carries the first-install measurement, or says plainly that it has none.
#
# tools/release/apk-install-proof.sh measures one install: it reads the package name out of the APK,
# uninstalls whatever is on the device, installs, launches, and proves the app is the window on screen.
# One install is enough to catch a broken archive; it is not enough to catch a fault that appears only
# sometimes, and the class that matters most here - a FIRST install, with nothing to update over - is
# exactly the one a single attempt can miss. So this repeats the true first install and counts.
#
# usage: first-install-twenty.sh            (reads APK_STORE, APK_FULL and ATTEMPTS from the environment)
#        APK_STORE=a.apk APK_FULL=b.apk ATTEMPTS=20 first-install-twenty.sh
# Exit 0 every attempt installed and came up, 1 any attempt did not, 3 could not measure (no adb, no APK).
set -uo pipefail
APK_STORE=${APK_STORE:-}
APK_FULL=${APK_FULL:-}
ATTEMPTS=${ATTEMPTS:-20}
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
PROOF="$HERE/apk-install-proof.sh"

cannot(){ echo "CANNOT MEASURE: $*"; exit 3; }
command -v adb >/dev/null 2>&1 || cannot "no adb on this machine, so no APK was installed anywhere"
[ -n "$APK_STORE" ] || cannot "APK_STORE is not set, so the store build was not measured"
[ -n "$APK_FULL" ] || cannot "APK_FULL is not set, so the channel build was not measured"
[ -x "$PROOF" ] || [ -f "$PROOF" ] || cannot "no apk-install-proof.sh beside this script at $PROOF"
case "$ATTEMPTS" in ''|*[!0-9]*) cannot "ATTEMPTS='$ATTEMPTS' is not a whole number";; esac

adb wait-for-device
for i in $(seq 1 90); do
  [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
  sleep 2
done
sleep 5

failed=0
for apk in "$APK_STORE" "$APK_FULL"; do
  [ -f "$apk" ] || cannot "no APK at $apk"
  pkg=$(python3 "$HERE/apk-manifest.py" "$apk" 2>/dev/null | awk '$1=="package"{print $2}')
  [ -n "$pkg" ] || cannot "could not read the package name out of $apk"
  echo "=== $(basename "$apk"): $ATTEMPTS true first installs of $pkg"
  for n in $(seq 1 "$ATTEMPTS"); do
    # A first install is one with nothing to update over, so the package is removed before every attempt.
    adb uninstall "$pkg" >/dev/null 2>&1 || true
    if out=$(bash "$PROOF" --apk "$apk" --settle 4 2>&1); then
      echo "  attempt $n: PASS - $(echo "$out" | tail -1)"
    else
      rc=$?
      failed=$((failed + 1))
      echo "  attempt $n: FAIL (exit $rc) - $(echo "$out" | tail -2 | tr '\n' ' ')"
    fi
  done
done

if [ "$failed" -gt 0 ]; then
  echo "FAIL: $failed first install(s) out of $((ATTEMPTS * 2)) did not install, start or stay in front"
  exit 1
fi
echo "PASS: $((ATTEMPTS * 2)) true first installs, every one installed, opened and was the window on screen"
