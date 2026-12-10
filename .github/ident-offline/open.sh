#!/usr/bin/env bash
# Opens IDENT with the radio off, then with it on, and reports what each frame actually shows.
# Nothing here is a claim about the code: every line is read off the device.
set -uo pipefail
OUT=ev; mkdir -p "$OUT"
PKG="${PKG:?pkg}"; ACT="${ACT:?activity}"
APK=$(ls -1 ./*.apk 2>/dev/null | head -1)
[ -n "$APK" ] || { echo "FAIL: no APK in the workspace"; exit 1; }
say(){ echo "[$(date -u +%H:%M:%S)] $*"; }

adb wait-for-device
for i in $(seq 1 90); do
  [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
  sleep 2
done
sleep 5
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
sleep 3
say "booted: $(adb shell getprop ro.build.version.release | tr -d '\r') api $(adb shell getprop ro.build.version.sdk | tr -d '\r')"

radio_off(){
  adb shell svc wifi disable >/dev/null 2>&1 || true
  adb shell svc data disable >/dev/null 2>&1 || true
  adb shell settings put global airplane_mode_on 1 >/dev/null 2>&1 || true
  adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true >/dev/null 2>&1 || true
  sleep 8
}
radio_on(){
  adb shell svc wifi enable >/dev/null 2>&1 || true
  adb shell svc data enable >/dev/null 2>&1 || true
  adb shell settings put global airplane_mode_on 0 >/dev/null 2>&1 || true
  adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state false >/dev/null 2>&1 || true
  sleep 8
}

# What the device itself thinks its network is, and whether a packet leaves it.
net_proof(){ # net_proof <label>
  echo "  [$1] airplane_mode_on=$(adb shell settings get global airplane_mode_on | tr -d '\r')"
  echo "  [$1] $(adb shell dumpsys connectivity | grep -m1 -i 'Active default network' | tr -d '\r')"
  echo "  [$1] $(adb shell 'ping -c 1 -W 3 1.1.1.1 >/dev/null 2>&1; echo "ping 1.1.1.1 exit=$?"' | tr -d '\r')"
  echo "  [$1] $(adb shell 'ping -c 1 -W 3 sentrix.aethongroup.workers.dev >/dev/null 2>&1; echo "ping console host exit=$?"' | tr -d '\r')"
}

shot(){ # shot <tag>
  adb shell screencap -p "/sdcard/$1.png" >/dev/null 2>&1
  adb pull "/sdcard/$1.png" "$OUT/$1.png" >/dev/null 2>&1
  if [ -f "$OUT/$1.png" ]; then
    echo "  frame $1: $(stat -c%s "$OUT/$1.png") bytes sha256 $(sha256sum "$OUT/$1.png" | cut -c1-16)"
  else
    echo "  frame $1: NOT MEASURED (screencap produced nothing)"
  fi
}
uidump(){ # uidump <tag>
  adb shell uiautomator dump "/sdcard/$1.xml" >/dev/null 2>&1
  adb pull "/sdcard/$1.xml" "$OUT/$1.xml" >/dev/null 2>&1
  if [ -s "$OUT/$1.xml" ]; then
    echo "  ui $1: $(stat -c%s "$OUT/$1.xml") bytes, $(grep -o 'text="[^"]' "$OUT/$1.xml" | wc -l) text nodes"
  else
    echo "  ui $1: NOT MEASURED (no dump)"
  fi
}
logs(){ # logs <tag>
  adb logcat -d -v time > "$OUT/log-$1.txt" 2>/dev/null
  echo "  --- app + webview log lines ($1)"
  grep -E 'SENTRIX|SentrixLocal|SentrixInsets|chromium|app.sentrix' "$OUT/log-$1.txt" | tail -40 | sed 's/^/    /'
}

say "=== 1. radio off, then a fresh install and a cold open"
radio_off
net_proof offline
adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install -r "$APK" 2>&1 | tail -2
adb shell pm clear "$PKG" >/dev/null 2>&1 || true
adb logcat -c
adb shell am start -W -n "$ACT" 2>&1 | sed 's/^/    /'
sleep 18
shot 1-offline-a
sleep 3
shot 1-offline-b
uidump 1-offline
logs offline

say "=== 2. radio on, same app, no relaunch"
radio_on
net_proof online
sleep 12
shot 2-online-a
sleep 3
shot 2-online-b
uidump 2-online
logs online

# The recovery step, and the one that says whether the message is an honest stop or a dead end:
# the radio is back, so press Retry and read whether the list comes back.
say "=== 2b. radio back on: press Retry and see whether the list returns"
TAPX=${RETRY_TAP_X:-924}; TAPY=${RETRY_TAP_Y:-1143}
echo "  tapping Retry at ${TAPX},${TAPY} (measured from the offline frame at 1080x2400)"
adb shell input tap "$TAPX" "$TAPY" >/dev/null 2>&1 || echo "  NOT MEASURED: the tap command failed"
sleep 8
shot 3-retry-a
sleep 3
shot 3-retry-b
uidump 3-retry
logs retry

say "=== 3. the comparison"
if command -v compare >/dev/null 2>&1 && [ -f "$OUT/1-offline-a.png" ] && [ -f "$OUT/1-offline-b.png" ]; then
  A=$(compare -metric AE "$OUT/1-offline-a.png" "$OUT/1-offline-b.png" null: 2>&1); echo "  offline frames 3s apart differ by $A pixels (0 = nothing is animating)"
  B=$(compare -metric AE "$OUT/2-online-a.png" "$OUT/2-online-b.png" null: 2>&1); echo "  online frames 3s apart differ by $B pixels"
  if [ -f "$OUT/3-retry-a.png" ] && [ -f "$OUT/3-retry-b.png" ]; then
    R1=$(compare -metric AE "$OUT/3-retry-a.png" "$OUT/3-retry-b.png" null: 2>&1); echo "  retry frames 3s apart differ by $R1 pixels"
    R2=$(compare -metric AE "$OUT/2-online-a.png" "$OUT/3-retry-a.png" null: 2>&1); echo "  before Retry vs after Retry differ by $R2 pixels (0 = the press changed nothing)"
  fi
  # The status bar clock and battery change on their own; crop it off before the cross-state number.
  convert "$OUT/1-offline-a.png" -crop +0+140 +repage "$OUT/c-offline.png" 2>/dev/null
  convert "$OUT/2-online-a.png" -crop +0+140 +repage "$OUT/c-online.png" 2>/dev/null
  if [ -f "$OUT/c-offline.png" ] && [ -f "$OUT/c-online.png" ]; then
    C=$(compare -metric AE "$OUT/c-offline.png" "$OUT/c-online.png" null: 2>&1); echo "  offline vs online below the status bar differ by $C pixels"
  fi
else
  echo "  pixel diff: NOT MEASURED (no ImageMagick on this runner)"
fi

say "=== 4. what the frames say, in text"
for f in 1-offline 2-online; do
  echo "  --- $f"
  if [ -s "$OUT/$f.xml" ]; then
    grep -o 'text="[^"]*"' "$OUT/$f.xml" | sed 's/^text="//;s/"$//' | grep -v '^$' | head -40 | sed 's/^/    /'
  else
    echo "    NOT MEASURED (no dump)"
  fi
done

say "=== 5. error markers in the text and the log (evidence, not a verdict)"
for f in 1-offline 2-online; do
  HITS=$(grep -o 'text="[^"]*"' "$OUT/$f.xml" 2>/dev/null | grep -iE 'ERR_|net::|can.t be reached|not available|no internet|failed|error|timed out|retry|loading' | head -10)
  [ -n "$HITS" ] && { echo "  $f text hits:"; echo "$HITS" | sed 's/^/    /'; } || echo "  $f text hits: none"
done
grep -iE 'ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|net::ERR|Uncaught|Failed to fetch|net_error' "$OUT/log-offline.txt" 2>/dev/null | head -10 | sed 's/^/  offline log: /' || echo "  offline log hits: none"
