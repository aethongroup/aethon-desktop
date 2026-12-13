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

# The refusals, planted and fired. adb and the proof script are stubbed, because the question is whether each
# refusal happens and says why - a gate nobody has seen refuse may not refuse at all.
self_test() {
  local dir bad=0
  dir=$(mktemp -d); mkdir -p "$dir/bin"
  # getprop answers 1 so the boot wait exits at once; every other call is a no-op.
  printf '#!/bin/bash\ncase "$*" in *getprop*) echo 1;; esac\nexit 0\n' > "$dir/bin/adb"; chmod +x "$dir/bin/adb"
  : > "$dir/a.apk"; : > "$dir/b.apk"
  run() { # <label> <want> <env assignments...>
    local label=$1 want=$2; shift 2
    local rc
    env PATH="$dir/bin:$PATH" "$@" bash "$0" >"$dir/out" 2>&1 && rc=0 || rc=$?
    if [ "$rc" = "$want" ]; then echo "PASS self-test: $label exits $want"
    else echo "SELF-TEST FAIL: $label exited $rc, wanted $want; said: $(head -1 "$dir/out")"; bad=1; fi
  }
  run "no APK_STORE"                  3 APK_FULL="$dir/b.apk" ATTEMPTS=1
  run "no APK_FULL"                   3 APK_STORE="$dir/a.apk" ATTEMPTS=1
  run "ATTEMPTS is not a number"      3 APK_STORE="$dir/a.apk" APK_FULL="$dir/b.apk" ATTEMPTS=lots
  run "an APK path that is not there" 3 APK_STORE="$dir/missing.apk" APK_FULL="$dir/b.apk" ATTEMPTS=1
  rm -rf "$dir"
  return "$bad"
}
[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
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
unmeasured=0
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
      # An attempt the proof could not measure is not an attempt that failed: a kill from outside the app
      # (see apk-install-proof.sh's exit-record branch) exits 3, and counting it as a failure is how forty
      # device kills read as a broken app on 2026-12-13. Counted apart, and reported apart, below.
      if [ "$rc" = 3 ]; then unmeasured=$((unmeasured + 1)); else failed=$((failed + 1)); fi
      echo "  attempt $n: $([ "$rc" = 3 ] && echo "COULD NOT MEASURE" || echo FAIL) (exit $rc)"
      # The whole attempt, not its last two lines: the lines that decide which side is wrong -
      # "launchable activity:", "foreground:", "Status: ok" - are exactly the ones a tail cuts.
      printf '%s\n' "$out" | sed 's/^/    /'
      [ "$n" = 1 ] && printf '%s\n' "$out" > "${EV:-.}/attempt-1-$(basename "$apk").log" 2>/dev/null || true
    fi
  done
done

if [ "$failed" -gt 0 ]; then
  echo "FAIL: $failed first install(s) out of $((ATTEMPTS * 2)) did not install, start or stay in front"
  [ "$unmeasured" -gt 0 ] && echo "      and $unmeasured more could not be measured (the device, not the app)"
  exit 1
fi
if [ "$unmeasured" -gt 0 ]; then
  cannot "$unmeasured of $((ATTEMPTS * 2)) first installs could not be measured - the device killed the app from outside. Nothing about the app was measured, so this is not a pass and not a red."
fi
echo "PASS: $((ATTEMPTS * 2)) true first installs, every one installed, opened and was the window on screen"
