#!/usr/bin/env bash
# Contract 21's own fixture: the package the gate measures is the package it installed.
#
# Bought with Al-Hayat run 51476409040: the gate installed com.alhayat.room, measured com.datum.alhayat (the
# classroom app the baseline had added, whose namespace made it look like the same app), and printed an honest
# row about the wrong subject. The room app's "installs over the previous build" had never been measured.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
st_case() { # <want> <description> <badging> <measured> [installed]
  local want=$1 desc=$2 bg=$3 measured=$4 inst=${5:-} got out
  cases=$((cases + 1))
  if [ -n "$inst" ]; then out=$(python3 "$HERE/package-identity.py" "$bg" "$measured" "$inst" 2>&1)
  else out=$(python3 "$HERE/package-identity.py" "$bg" "$measured" 2>&1); fi
  got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$out" | head -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$out" | head -1)"; bad=$((bad + 1)); fi
}
cat > "$T/room.txt" <<'B'
package: name='com.alhayat.room' versionCode='10667' versionName='1.6.14'
launchable-activity: name='com.datum.alhayat.MainActivity' label='Al-Hayat' icon=''
B
cat > "$T/installed-both.txt" <<'B'
package:com.alhayat.room
package:com.datum.alhayat
B
cat > "$T/installed-classroom-only.txt" <<'B'
package:com.datum.alhayat
B
st_case 0 "the measured package is the one the artifact installs" "$T/room.txt" com.alhayat.room "$T/installed-both.txt"
st_case 1 "measuring the classroom app while the room APK was installed is refused" "$T/room.txt" com.datum.alhayat "$T/installed-both.txt"
st_case 1 "an artifact that installs a package the device does not carry is refused" "$T/room.txt" com.alhayat.room "$T/installed-classroom-only.txt"
cat > "$T/noid.txt" <<'B'
launchable-activity: name='com.datum.alhayat.MainActivity' label='Al-Hayat' icon=''
B
st_case 1 "a badging with no applicationId is refused, not assumed" "$T/noid.txt" com.alhayat.room
st_case 3 "a badging that is not there is could-not-read, not agreement" "$T/missing.txt" com.alhayat.room
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
