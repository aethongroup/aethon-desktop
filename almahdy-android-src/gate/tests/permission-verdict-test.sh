#!/bin/sh
# The microphone row's verdict, planted both ways.
#
# Each case is a log the gate has actually met, or one it must be able to tell apart from the rest:
#   granted            a run where the page got the microphone
#   platform-refused   run 50821084375: asked at .384, refused at .386, can ask again=false
#   denied-by-person   the same shape with a gap a person could answer in
#   refused-for-good   the app's own "Android will not show this any more"
#   not-asked          a log with no request in it at all
# A row that reads any of these as "the page was never granted the microphone" accuses the app of a thing the
# log can show it did.
set -u
G=${1:-almahdy-android-src/gate/permission-verdict.py}
T=$(mktemp -d); FAIL=0
mk(){ printf '%s\n' "$2" > "$T/$1"; }
mk granted.txt '12-21 13:59:12.471 12399 12399 I ALMAHDY : page permission granted: [android.webkit.resource.AUDIO_CAPTURE]'
mk platform.txt '12-21 14:34:45.384 12946 12946 I ALMAHDY : page permission needs the Android dialog: [android.permission.RECORD_AUDIO]
12-21 14:34:45.386 12946 12946 I ALMAHDY : page permission denied by the person, Android can ask again=false'
mk person.txt '12-21 14:34:45.384 12946 12946 I ALMAHDY : page permission needs the Android dialog: [android.permission.RECORD_AUDIO]
12-21 14:34:52.900 12946 12946 I ALMAHDY : page permission denied by the person, Android can ask again=false'
mk forgood.txt '12-21 14:34:45.384 12946 12946 I ALMAHDY : page permission refused for good: [android.permission.RECORD_AUDIO]'
mk askednone.txt '12-21 14:34:40.000 12946 12946 I ALMAHDY : probe=data landed docTransfer=0 sw=true'
check(){ name=$1; want=$2; file=$3; say=$4
  out=$(python3 "$G" "$T/$file" 2>&1); code=$?
  if [ "$code" = "$want" ] && printf '%s' "$out" | grep -q "$say"; then echo "ok   $name"
  else echo "FAIL $name (exit $code, wanted $want)"; printf '%s\n' "$out" | sed 's/^/       /'; FAIL=1; fi; }
check "granted reads granted"                0 granted.txt    "^granted"
check "2 ms refusal is the platform, not the app" 3 platform.txt "platform-refused"
check "a refusal a person could give is a red"    1 person.txt   "denied-by-person"
check "refused for good is not a red"             3 forgood.txt  "refused-for-good"
check "never asked is not a red"                  3 askednone.txt "not-asked"
[ "$FAIL" = 0 ] && echo "PERMISSION VERDICT OK: all 5 cases passed" || { echo "PERMISSION VERDICT FAILED"; exit 1; }
