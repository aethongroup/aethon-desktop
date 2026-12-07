#!/usr/bin/env bash
# Drive the LUCID agent's glass bench on a booted emulator.
#
# The emulator action runs each line of its `script` in its own shell, so a for/do/done
# written there dies with "end of file unexpected (expecting done)" - run 47934157888
# failed exactly that way. Everything the bench needs therefore lives in this file.
#
# It does not judge anything: it installs the APK the workflow fetched, puts the app in
# front, waits for the WebView, and runs the bench twice back to back. The bench exits 2
# with NOT MEASURED when it has nothing to measure, and that exit is printed and kept.
set -u

FRAMES="${1:-180}"
PANELS="${2:-4}"

mkdir -p ev

adb install -r LUCID.apk || { echo "FAIL: LUCID.apk did not install, so nothing was measured"; exit 1; }
adb logcat -c || true
adb shell monkey -p com.aethon.lucid -c android.intent.category.LAUNCHER 1 || true

P=""
for i in $(seq 1 30); do
  P=$(adb shell pidof com.aethon.lucid | tr -d '\r')
  if [ -n "$P" ]; then echo "com.aethon.lucid is running as pid $P"; break; fi
  sleep 2
done
if [ -z "$P" ]; then
  echo "FAIL: LUCID never started, so there is no WebView to measure"
  adb logcat -d | tail -40
  exit 1
fi

# The app has to be in front with its WebView alive; the bench itself waits two minutes
# for the process, and this is the part before that wait.
adb shell svc power stayon true || true
adb shell input keyevent KEYCODE_WAKEUP || true
sleep 20
adb exec-out screencap -p > ev/0-in-front.png || true
echo "--- what is in front"
adb shell dumpsys window | grep -m1 mCurrentFocus || true

# Run 47936079278 attached, then waited 180 s twice and got nothing back. Ask the two
# questions that separates a still WebView from the wrong target, before spending six
# minutes on a bench that would time out.
echo "--- the target the bench will attach to, and whether it animates"
python3 "$(dirname "$0")/raf-preflight.py" | tee ev/preflight.txt
if ! grep -q '^PASS' ev/preflight.txt; then
  echo "FAIL: the WebView the bench would attach to is not producing frames, so the bench cannot measure"
  exit 1
fi

run() {  # run <number>
  echo "--- run $1 of 2 ($( [ "$1" = 1 ] && echo 'cold device' || echo 'warm device'))"
  python3 bench.py --frames "$FRAMES" --panels "$PANELS" > "ev/bench-$1.json" 2> "ev/bench-$1.err"
  RC=$?
  echo "run $1 exit $RC"
  echo "--- run $1 stdout"
  cat "ev/bench-$1.json" 2>/dev/null || true
  echo "--- run $1 stderr"
  cat "ev/bench-$1.err" 2>/dev/null || true
  return 0
}

run 1
sleep 5
run 2

adb exec-out screencap -p > ev/3-after.png || true
adb logcat -d > ev/logcat.txt || true

echo "--- the two runs, side by side"
for f in ev/bench-1.json ev/bench-2.json; do
  echo "$f: $(head -c 400 "$f" 2>/dev/null)"
done
exit 0
