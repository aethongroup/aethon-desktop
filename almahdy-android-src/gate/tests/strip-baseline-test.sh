#!/usr/bin/env bash
# The zero a strip is measured from, and what happens when it cannot be read.
#
# Run 48486379076's Android 11 leg read it as `adb shell cut -d' ' -f1 /proc/uptime`; the host shell
# ate the quoting, toybox answered "cut: Needs -CFfcb", the baseline came back empty and every frame
# offset was measured from zero. Fourteen launches read as 53 s to 281 s late, all fourteen strips
# were refused, and the leg ended on a red saying the opening mark never appeared.
#
# Both directions, with a planted device:
#   1. a baseline the device refuses comes back as COULD-NOT-MEASURE and exit 3, never as a zero;
#   2. a real baseline comes back as the number it read;
#   3. capture.sh asks for the baseline through this one script, and the unquoted form is gone.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
G=almahdy-android-src/gate
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin"
cat > "$TMP/bin/adb" <<'STUB'
#!/bin/sh
case "${STUB_MODE:-good}" in
  bad) printf 'cut: Needs -CFfcb (see "cut --help")\n' ;;
  good) printf '12345.67 99999.01\n' ;;
  empty) printf '' ;;
esac
exit 0
STUB
chmod +x "$TMP/bin/adb"
fail=0

out=$(PATH="$TMP/bin:$PATH" STUB_MODE=bad bash "$G/uptime-base.sh" 2>&1); rc=$?
[ "$rc" = "3" ] || { echo "FAIL: a refused baseline exited $rc, expected 3"; fail=1; }
case "$out" in
  *'COULD-NOT-MEASURE: the device'*) : ;;
  *) echo "FAIL: a refused baseline did not say so: $out"; fail=1 ;;
esac
case "$out" in
  *'Needs -CFfcb'*) echo "FAIL: the refusal repeated the device's own error text into the verdict"; fail=1 ;;
esac

out=$(PATH="$TMP/bin:$PATH" STUB_MODE=empty bash "$G/uptime-base.sh" 2>&1); rc=$?
[ "$rc" = "3" ] || { echo "FAIL: an empty baseline exited $rc, expected 3"; fail=1; }

out=$(PATH="$TMP/bin:$PATH" STUB_MODE=good bash "$G/uptime-base.sh" 2>&1); rc=$?
[ "$rc" = "0" ] || { echo "FAIL: a real baseline exited $rc, expected 0"; fail=1; }
[ "$out" = "12345.67" ] || { echo "FAIL: a real baseline read '$out', expected 12345.67"; fail=1; }

grep -q "adb shell cut -d' ' -f1" "$G/capture.sh" && { echo "FAIL: capture.sh still reads the baseline with the quoting the host shell eats"; fail=1; }
grep -q 'uptime-base.sh' "$G/capture.sh" || { echo "FAIL: capture.sh does not read its baseline through uptime-base.sh"; fail=1; }

[ "$fail" = "0" ] && echo "PASS: a refused baseline is a loud could-not-measure, a real one is the number, and the strip measures from it"
exit "$fail"
