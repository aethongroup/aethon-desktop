#!/usr/bin/env bash
# The device's uptime in seconds, read once before the strip. It is the zero every frame's offset is
# measured from.
#
# It used to be `adb shell cut -d' ' -f1 /proc/uptime`, and the host shell ate the quoting: adb
# received `cut -d -f1`, toybox answered with an error, the baseline came back empty, and awk
# computed every offset from zero. So on the Android 11 leg of run 48486379076 all 14 strips read as
# 53 s to 281 s late, each was refused as "the strip was not ready", and the gate then reported a red
# saying the app's opening mark never appeared - over frames it had never accepted as a launch. The
# app's own clock in that same log said firstframe 26-85 ms and pagepaint 1091-1892 ms on every one of
# those launches.
#
# So the read is one command with nothing for a shell to quote, the field is taken on this side, and
# an unreadable baseline is refused instead of becoming a zero. The device's own words are not
# repeated into the verdict: they are the device's output, not a measurement.
set -u
# The tool is asserted before a number is read out of it. `2>/dev/null` on the read below turns a
# missing adb into an empty string, and an empty string here is exactly the zero-baseline fault this
# script exists to refuse - so the absence is named, not measured.
command -v adb >/dev/null 2>&1 || {
  echo "COULD-NOT-MEASURE: adb is not on this machine, so the device's uptime baseline was not read and the strip's clock zero does not exist - the strip was not taken" >&2
  exit 3
}
U=$(adb shell cat /proc/uptime 2>/dev/null | tr -d '\r' | awk 'NR==1{print $1}')
if ! printf '%s' "$U" | grep -Eq '^[0-9]+(\.[0-9]+)?$'; then
  echo "COULD-NOT-MEASURE: the device's uptime baseline could not be read as a number, so every frame's offset would be measured from zero and a strip that saw the launch would read as minutes late - the strip was not taken" >&2
  exit 3
fi
printf '%s\n' "$U"
