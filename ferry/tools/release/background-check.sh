#!/usr/bin/env bash
# What FERRY does while nobody is looking at it, measured on a real device.
#
#   APK=/downloads/FERRY-95474c9.apk bash ferry/tools/release/background-check.sh
#
# The fleet rule is that nothing of ours acts while the app is closed. FERRY is a server on a phone,
# so the rule has to be applied to the four states a person can put it in, and each one is measured
# here and named in the output rather than rolled into a single "background passed":
#
#   A  a transfer that is already running when the screen goes off finishes, digest and all
#   B  a NEW transfer offered with the screen off is accepted or refused - recorded either way
#   C  a NEW transfer offered after Home (app backgrounded, service still running) - recorded
#   D  a NEW transfer offered after the app is closed (force-stop) must be refused
#
# A and B are different questions and only one of them is a pass: "the display-off transfer worked"
# says nothing about whether the app is still serving strangers with nobody watching.

set -u
EV=${EV:-ev}
APK=${APK:-}
PORT_TCP=${PORT_TCP:-9931}
mkdir -p "$EV"
FAIL=0
bad() { echo "FAIL: $*"; FAIL=1; }

[ -f "$APK" ] || { echo "FAIL: no APK at '$APK'"; exit 1; }
echo "apk: $APK"
sha256sum "$APK" | tee "$EV/background-apk.txt"

adb install -r "$APK" > "$EV/background-install.txt" 2>&1 || { bad "the APK would not install"; cat "$EV/background-install.txt"; exit 1; }
cat "$EV/background-install.txt"
adb logcat -c || true
adb shell am start -W -n app.ferry/.MainActivity > "$EV/background-start.txt" 2>&1 || true
for i in $(seq 1 40); do
  adb logcat -d -s FERRY:I | grep -q "page finished" && break
  sleep 1
done
sleep 3

PORT=$(adb logcat -d -s FERRY:I | grep -o "engine listening on [0-9]*" | tail -1 | grep -o "[0-9]*$")
echo "engine port: ${PORT:-none}"
[ -n "${PORT:-}" ] || { bad "the engine never announced a port"; exit 1; }
adb forward "tcp:$PORT_TCP" "tcp:$PORT" >/dev/null 2>&1 || true
BASE="http://127.0.0.1:$PORT_TCP"

service_state() {
  adb shell dumpsys activity services app.ferry > "$EV/service-$1.txt" 2>&1 || true
  if grep -qa "isForeground=true" "$EV/service-$1.txt"; then echo "foreground service: running"; else echo "foreground service: not running"; fi
}

# upload <name> <mib> -> "sha256 ms" on stdout, or "REFUSED" / "FAILED"
upload() {
  local name="$1" mib="$2" size sha t0 t1 id
  head -c $((mib * 1024 * 1024)) /dev/urandom > "/tmp/bg-$name"
  size=$(stat -c%s "/tmp/bg-$name")
  sha=$(sha256sum "/tmp/bg-$name" | cut -d' ' -f1)
  curl -s -m 20 -X POST "$BASE/api/upload/init" -H 'Content-Type: application/json' \
    -d "{\"name\":\"$name\",\"rel\":\"\",\"size\":$size,\"lastModified\":1}" > "/tmp/bg-$name-init.json" 2>/dev/null
  id=$(sed -n 's/.*"id":"\([^"]*\)".*/\1/p' "/tmp/bg-$name-init.json")
  if [ -z "$id" ]; then echo "REFUSED"; return; fi
  t0=$(date +%s%N)
  if ! curl -s -m 120 -X PUT "$BASE/api/upload/$id?offset=0" --data-binary "@/tmp/bg-$name" \
        -H 'Content-Type: application/octet-stream' > "/tmp/bg-$name-put.json" 2>/dev/null; then
    echo "FAILED"; return
  fi
  t1=$(date +%s%N)
  curl -s -m 120 -X POST "$BASE/api/upload/$id/done" > "/tmp/bg-$name-done.json" 2>/dev/null
  local got
  got=$(sed -n 's/.*"sha256":"\([^"]*\)".*/\1/p' "/tmp/bg-$name-done.json")
  if [ "$got" = "$sha" ]; then echo "$sha $(( (t1 - t0) / 1000000 ))"; else echo "DIGEST-MISMATCH"; fi
}

probe() { # probe -> the HTTP status, or 000 when nothing answered
  # curl prints 000 and exits non-zero when it cannot connect; the first version also had a
  # `|| echo 000` after it, so a closed server read as "000000" and the check called its own
  # correct answer a failure
  local code
  code=$(curl -s -o /dev/null -m 8 -w '%{http_code}' "$BASE/api/info" 2>/dev/null)
  echo "${code:-000}"
}

# ---------------------------------------------------------------- A. a transfer already running
say() { echo; echo "=== $*"; }
say "A. a transfer already running when the screen goes off"
service_state a
head -c $((32 * 1024 * 1024)) /dev/urandom > /tmp/bg-a.bin
ASIZE=$(stat -c%s /tmp/bg-a.bin)
ASHA=$(sha256sum /tmp/bg-a.bin | cut -d' ' -f1)
curl -s -m 20 -X POST "$BASE/api/upload/init" -H 'Content-Type: application/json' \
  -d "{\"name\":\"bg-active.bin\",\"rel\":\"\",\"size\":$ASIZE,\"lastModified\":1}" > /tmp/bg-a-init.json
AID=$(sed -n 's/.*"id":"\([^"]*\)".*/\1/p' /tmp/bg-a-init.json)
# the transfer starts, and the screen goes off while it is in flight
( curl -s -m 180 -X PUT "$BASE/api/upload/$AID?offset=0" --data-binary @/tmp/bg-a.bin \
    -H 'Content-Type: application/octet-stream' > /tmp/bg-a-put.json; echo $? > /tmp/bg-a-rc ) &
CURLPID=$!
sleep 1
adb shell svc power stayon false >/dev/null 2>&1 || true
adb shell input keyevent KEYCODE_POWER
wait $CURLPID 2>/dev/null || true
adb shell dumpsys power | grep -aE "mWakefulness=|Display Power" > "$EV/power-a.txt" 2>&1 || true
cat "$EV/power-a.txt"
RC=$(cat /tmp/bg-a-rc 2>/dev/null || echo 1)
curl -s -m 120 -X POST "$BASE/api/upload/$AID/done" > /tmp/bg-a-done.json 2>/dev/null || true
AGOT=$(sed -n 's/.*"sha256":"\([^"]*\)".*/\1/p' /tmp/bg-a-done.json)
DISPLAY_OFF=$(grep -ac "mWakefulness=Asleep\|state=OFF" "$EV/power-a.txt" || true)
echo "put exit=$RC display_off_hits=$DISPLAY_OFF digest_match=$([ "$AGOT" = "$ASHA" ] && echo yes || echo no)"
if [ "$RC" = "0" ] && [ "$AGOT" = "$ASHA" ] && [ "${DISPLAY_OFF:-0}" != "0" ]; then
  echo "A PASS: the transfer that was already running finished with the display off, digest equal"
  echo "A PASS - active transfer finished after the display went off, digest equal" >> "$EV/background-verdict.txt"
else
  bad "A: an active transfer did not survive the display going off"
  echo "A FAIL" >> "$EV/background-verdict.txt"
fi

# ---------------------------------------------------------------- B. a new transfer, screen off
say "B. a NEW transfer offered with the screen off"
service_state b
BCODE=$(probe)
echo "/api/info answers $BCODE with the display off"
if [ "$BCODE" = "200" ]; then
  BRES=$(upload bg-screenoff.bin 4)
  echo "new upload with the display off: $BRES"
  echo "B: ACCEPTED a new transfer with the display off (result: $BRES)" >> "$EV/background-verdict.txt"
else
  echo "B: refused a new transfer with the display off"
  echo "B: REFUSED a new transfer with the display off" >> "$EV/background-verdict.txt"
fi

# ---------------------------------------------------------------- C. a new transfer, after Home
say "C. a NEW transfer offered after Home"
adb shell input keyevent KEYCODE_POWER   # screen back on so the key reaches the app
sleep 1
adb shell input keyevent KEYCODE_HOME
sleep 4
service_state c
CCODE=$(probe)
echo "/api/info answers $CCODE after Home"
CRES=$(upload bg-home.bin 4)
echo "new upload after Home: $CRES"
echo "C: after Home the server answered $CCODE and the upload was: $CRES" >> "$EV/background-verdict.txt"
adb shell screencap -p /sdcard/bg-home.png >/dev/null 2>&1 && adb pull /sdcard/bg-home.png "$EV/bg-home.png" >/dev/null 2>&1 || true

# ---------------------------------------------------------------- D. after the app is closed
say "D. a NEW transfer offered after the app is closed"
adb shell am force-stop app.ferry
sleep 3
service_state d
DCODE=$(probe)
echo "/api/info answers $DCODE after the app was closed"
if [ "$DCODE" = "000" ]; then
  echo "D PASS: nothing answers when the app is closed"
  echo "D PASS - nothing answers after the app is closed" >> "$EV/background-verdict.txt"
else
  bad "D: the server still answered $DCODE after the app was closed"
  echo "D FAIL - the server answered $DCODE after the app was closed" >> "$EV/background-verdict.txt"
fi

adb shell input keyevent KEYCODE_POWER >/dev/null 2>&1 || true
adb logcat -d -s FERRY:* > "$EV/background-logcat.txt" || true
adb logcat -d -b crash > "$EV/background-crash.txt" || true
grep -a "Process: app.ferry" "$EV/background-crash.txt" > "$EV/background-fatal.txt" || true
[ -s "$EV/background-fatal.txt" ] && bad "FERRY threw during the background check"

say "verdict"
cat "$EV/background-verdict.txt"
if [ "$FAIL" = "0" ]; then echo "PASS every background check"; else echo "FAIL one or more background checks"; fi
exit "$FAIL"
