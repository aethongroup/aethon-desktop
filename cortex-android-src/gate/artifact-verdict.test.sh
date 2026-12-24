#!/usr/bin/env bash
# Contract 18's own fixture: the run names the artifact it installed, and the name has to be true.
#
# The four facts are the file name, its sha256, the versionCode and the versionName - the last two read off
# the device, so a run that installs something other than the build it names says so instead of measuring it.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
st_case() { # <want> <description> <apk> <dumpsys>
  local want=$1 desc=$2 apk=$3 dumps=$4 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/artifact-verdict.py" "$apk" "$dumps" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$out" | tail -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$out" | tail -1)"; bad=$((bad + 1)); fi
}
: > "$T/CORTEX-Android-5.16.8-release.apk"
cat > "$T/agree.txt" <<'D'
Packages:
  Package [com.aethon.omniverse.full] (abc):
    versionCode=57 minSdk=26 targetSdk=34
    versionName=5.16.8
D
cat > "$T/other.txt" <<'D'
Packages:
  Package [com.aethon.omniverse.full] (abc):
    versionCode=57 minSdk=26 targetSdk=34
    versionName=5.16.7
D
cat > "$T/nocode.txt" <<'D'
Packages:
  Package [com.aethon.omniverse.full] (abc):
    versionName=5.16.8
D
st_case 0 "the four facts agree, so the run says which build it installed" "$T/CORTEX-Android-5.16.8-release.apk" "$T/agree.txt"
st_case 1 "an artifact named 5.16.8 whose device says 5.16.7 is refused" "$T/CORTEX-Android-5.16.8-release.apk" "$T/other.txt"
st_case 1 "a device that answers no versionCode is refused, not passed over" "$T/CORTEX-Android-5.16.8-release.apk" "$T/nocode.txt"
st_case 3 "an APK that is not there is could-not-read, not a named artifact" "$T/missing.apk" "$T/agree.txt"
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
