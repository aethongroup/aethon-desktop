#!/usr/bin/env bash
# The reopen check, proved against a guest that is a file rather than a phone.
#
# A check nobody has watched go red is a receipt, and a check that cannot be run without spending eight
# minutes of an emulator is a check nobody runs before trusting it. So the guest here is a stub `adb` that
# answers from files, and each case plants one state and requires one line out of the real script:
#
#   reopened              the app is the resumed activity after the replacement
#   did-not-come-back     the launcher is, and the system refused the start - the refusal must be IN the line
#   notified              nothing reopened, a notice is in the shade, and the tap on it opened the app
#   the person's route    nothing reopened and nothing is in the shade, and their own icon still opens it
#   an unreadable build   the artifact cannot be read, and the line says THAT rather than claiming the build
#                         declares no receiver - the two are different findings and must never print alike
#   a guest that will not launch   the app never reaches the front, so nothing about the product was
#                         measured: that is NOT RUN (78) and must never print as a verdict
#
# usage: bash selftest.sh          (or: reopen-check.sh --selftest)
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/run"

cat > "$T/bin/adb" <<'STUB'
#!/usr/bin/env bash
# A guest in a directory: every reading comes out of $STUB_DIR, and installing the second APK is what moves
# the guest from "before" to "after".
S=${STUB_DIR:?}
state() { cat "$S/state" 2>/dev/null || echo before; }
case "$*" in
  "wait-for-device") : ;;
  "root") : ;;
  "shell getprop sys.boot_completed") echo 1 ;;
  "uninstall "*) : ;;
  install*)
    n=$(( $(cat "$S/installs" 2>/dev/null || echo 0) + 1 ))
    echo "$n" > "$S/installs"
    # A case can plant an install the artifact cannot survive: a newer build whose versionCode is older than
    # the one installed. That is a fact about the build, not the machine, and the check must say so.
    if [ -f "$S/install-fails" ] && [ "$n" -ge 2 ]; then
      echo "Performing Streamed Install"
      echo "adb: failed to install new.apk: Failure [INSTALL_FAILED_VERSION_DOWNGRADE: Downgrade detected: Update version code 13 is older than current 102]"
      exit 1
    fi
    if [ "$n" -ge 2 ]; then echo after > "$S/state"; rm -f "$S/tapped"; fi
    echo "Success" ;;
  "shell dumpsys package"*)
    if [ "$(state)" = before ]; then echo "    versionName=1.0"; else echo "    versionName=1.1"; fi
    echo "    userId=10234" ;;
  "shell monkey"*) echo yes > "$S/tapped" ;;
  "shell dumpsys activity activities")
    if [ "$(state)" = before ]; then
      if [ -f "$S/front-before" ]; then cat "$S/front-before"; else
      echo "  topResumedActivity=ActivityRecord{1a2b3c u0 ${STUB_PKG}/.MainActivity t7}"
      fi
    elif [ "$(cat "$S/tapped" 2>/dev/null)" = yes ]; then
      echo "  topResumedActivity=ActivityRecord{1a2b3c u0 ${STUB_PKG}/.MainActivity t7}"
    else
      cat "$S/front-after" 2>/dev/null
    fi ;;
  "shell dumpsys notification"*) cat "$S/notifs" 2>/dev/null ;;
  "shell du "*) echo "$(cat "$S/data-after" 2>/dev/null || echo 512)	/data/data/${STUB_PKG}" ;;
  "shell pm grant"*|"shell pm revoke"*|"shell appops get"*|"shell settings put"*|"shell cmd statusbar"*|"shell input keyevent"*|"logcat -c"*) : ;;
  "shell input tap"*) echo yes > "$S/tapped" ;;
  "logcat -d"*) cat "$S/logcat" 2>/dev/null ;;
  "shell uiautomator dump"*) : ;;
  pull*)
    dest=$(printf '%s' "$*" | awk '{print $3}')
    base=$(basename "$dest")
    if [ -f "$S/$base" ]; then cp "$S/$base" "$dest"; else : > "$dest"; fi ;;
  *) : ;;
esac
exit 0
STUB
chmod +x "$T/bin/adb"
export PATH="$T/bin:$PATH"
export STUB_PKG=com.example.app
export STUB_DIR="$T/guest"
export LAUNCH_SECONDS=2 REOPEN_SECONDS=2 TAP_SECONDS=2 SETTLE_SECONDS=0

LAUNCHER_LINE='  topResumedActivity=ActivityRecord{9f8e7d u0 com.android.launcher3/.Launcher t1}'

# The fixtures a case can plant. The tap targets have real bounds, because the reader refuses a node smaller
# than 40px: a 1x1 node is a node a person cannot hit, and treating it as found would report a tap that
# could not have been aimed.
SHADE_XML='<?xml version="1.0" encoding="UTF-8"?><hierarchy rotation="0"><node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.android.systemui" content-desc="" bounds="[0,0][1080,1920]"><node index="0" text="Probe updated" resource-id="android:id/title" class="android.widget.TextView" package="com.example.app" content-desc="" bounds="[60,120][900,200]" /></node></hierarchy>'
ICON_XML='<?xml version="1.0" encoding="UTF-8"?><hierarchy rotation="0"><node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.android.launcher3" content-desc="" bounds="[0,0][1080,1920]"><node index="0" text="Example" resource-id="" class="android.widget.TextView" package="com.android.launcher3" content-desc="Example" bounds="[120,1400][260,1560]" /></node></hierarchy>'

FAILS=0
CASES=0

plant() { # <case dir> - a guest in the "before" state, with nothing in the shade and a clean log
  mkdir -p "$1"
  echo before > "$1/state"
  : > "$1/installs"
  : > "$1/notifs"
  : > "$1/logcat"
  printf '%s\n' "$LAUNCHER_LINE" > "$1/front-after"
  printf '%s\n' "$SHADE_XML" > "$1/shade.xml"
  printf '%s\n' "$ICON_XML" > "$1/launcher.xml"
}

run() { # <case dir> <newer apk> <expect> -> sets LINE and RC
  local dir="$1" newer="$2" expect="$3"
  export STUB_DIR="$dir"
  ( cd "$T/run" && rm -rf ev && \
    PKG=com.example.app LABEL=CASE OLDER="$HERE/probe-old.apk" NEWER="$newer" EXPECT="$expect" \
    bash "$HERE/reopen-check.sh" > "$dir/stdout.txt" 2>&1 )
  RC=$?
  LINE=$(cat "$dir/stdout.txt" | tail -1)
}

expect_case() { # <name> <what> <condition-description> ; reads $RC and $LINE
  local name="$1" want_rc="$2" want_text="$3" not_text="$4"
  CASES=$((CASES + 1))
  local ok=1
  [ "$RC" = "$want_rc" ] || ok=0
  case "$LINE" in *"$want_text"*) : ;; *) ok=0 ;; esac
  if [ -n "$not_text" ]; then case "$LINE" in *"$not_text"*) ok=0 ;; esac; fi
  if [ "$ok" = 1 ]; then
    echo "PASS: $name (exit $RC)"
  else
    FAILS=$((FAILS + 1))
    echo "FAIL: $name - exit $RC, wanted $want_rc and the line to carry '$want_text'"
    echo "      the line was: $LINE"
  fi
}

# The APK the script reads for the build's own facts. Any readable APK will do: the fixtures in this repo are
# real builds, so the reading is of a real manifest rather than of a stub.
APK="$HERE/../self-update/alhayat/AlHayat-2.5.0-vc16.apk"
[ -f "$APK" ] || APK="$(ls -1 "$HERE"/../../*.apk 2>/dev/null | head -1 || true)"
if [ -z "${APK:-}" ] || [ ! -f "$APK" ]; then
  echo "COULD-NOT-RUN: no APK in this repository to read a manifest from, so the facts half cannot be exercised"
  exit 3
fi
cp "$APK" "$HERE/probe-old.apk" 2>/dev/null || true
trap 'rm -rf "$T"; rm -f "$HERE/probe-old.apk"' EXIT

# 1. it comes back by itself
plant "$T/c1"
printf '%s\n' '  topResumedActivity=ActivityRecord{1a2b3c u0 com.example.app/.MainActivity t7}' > "$T/c1/front-after"
run "$T/c1" "$APK" reopened
expect_case "the app is the resumed activity after the replacement" 0 "reopened - the app was the resumed activity" "did-not-come-back"

# 2. it does not, and the system says why - the refusal has to be in the line, not in a log nobody reads
plant "$T/c2"
printf '%s\n' '12-15 12:00:00.000  1000  1200 W ActivityTaskManager: Abort background activity starts from 10234' > "$T/c2/logcat"
run "$T/c2" "$APK" reopened
expect_case "nothing came back and the system's refusal is in the line" 1 "did-not-come-back" ""
CASES=$((CASES + 1))
case "$LINE" in
  *"Abort background activity starts from 10234"*) echo "PASS: the refusal the system logged is quoted in the verdict line" ;;
  *) FAILS=$((FAILS + 1)); echo "FAIL: the system's refusal was not carried into the line: $LINE" ;;
esac

# 3. a notice in the shade, and the tap on it opens the app
plant "$T/c3"
printf '%s\n' 'NotificationRecord{1 pkg=com.example.app id=1}' > "$T/c3/notifs"
run "$T/c3" "$APK" notified
expect_case "a notice is the way back in and the tap on it opened the app" 0 "notified" "did-not-come-back"
CASES=$((CASES + 1))
case "$LINE" in
  *"the app in front after the tap: yes"*) echo "PASS: the tap on the notice was measured, not assumed" ;;
  *) FAILS=$((FAILS + 1)); echo "FAIL: the tap result is missing from the line: $LINE" ;;
esac

# 4. the design where nothing is automatic: nothing in the shade, and the person's own icon opens it
plant "$T/c4"
run "$T/c4" "$APK" tap
expect_case "the person's own icon is the route, and the shade is empty" 0 "expected tap -> PASS" ""
CASES=$((CASES + 1))
case "$LINE" in
  *"person's route:"*"opened it: yes"*) echo "PASS: the person's own route was measured and opened the app" ;;
  *) FAILS=$((FAILS + 1)); echo "FAIL: the person's route is missing from the line: $LINE" ;;
esac

# 5. an artifact that cannot be read is not a build that declares no receiver
plant "$T/c5"
printf 'not an apk\n' > "$T/not-an.apk"
run "$T/c5" "$T/not-an.apk" reopened
expect_case "an unreadable build says so, and does not claim it declares no receiver" 1 "the newer build's manifest could not be read" "declares NO receiver"

# 6. the design: the package moved, the data survived, the shade is empty, and the person's own route opens it
plant "$T/c6"
echo 512 > "$T/c6/data-after"
run "$T/c6" "$APK" updated
expect_case "the design's expectation holds: new version, data intact, empty shade, opens when opened" 0 "updated - the package moved to 1.1" ""
CASES=$((CASES + 1))
case "$LINE" in
  *"the data directory went 512 KB -> 512 KB"*) echo "PASS: the data directory was measured on both sides of the replacement" ;;
  *) FAILS=$((FAILS + 1)); echo "FAIL: the data reading is missing from the line: $LINE" ;;
esac

# 7. and the design's expectation fails on the thing it forbids: something of ours in the shade
plant "$T/c7"
echo 512 > "$T/c7/data-after"
printf '%s\n' 'NotificationRecord{1 pkg=com.example.app id=1}' > "$T/c7/notifs"
run "$T/c7" "$APK" updated
expect_case "a notice in the shade fails the design even when the app opens" 1 "expected updated -> FAIL" ""

echo
# 8. the guest never brings the app to the front: that is NOT RUN (78), and it is not a verdict on the build
plant "$T/c8"
printf '%s\n' "$LAUNCHER_LINE" > "$T/c8/front-before"
run "$T/c8" "$APK" updated
expect_case "a guest that never brings the app to the front is NOT RUN, not a verdict" 78 "NOT RUN" "did-not-come-back"
CASES=$((CASES + 1))
case "$(cat "$T/run/ev/reopen-CASE/check.txt" 2>/dev/null)" in
  *"the launch window's log: logcat-launch.txt"*) echo "PASS: the log of the seconds the launch was watched is kept with the run" ;;
  *) FAILS=$((FAILS + 1)); echo "FAIL: a failed launch did not keep its logcat, so the next reader has nothing to read" ;;
esac
CASES=$((CASES + 1))
if [ -f "$T/run/ev/reopen-CASE/logcat-launch.txt" ]; then echo "PASS: logcat-launch.txt is kept in the evidence (empty here because this guest logged nothing)"; else FAILS=$((FAILS + 1)); echo "FAIL: logcat-launch.txt was not kept"; fi

# 9. the newer build cannot replace the older one at all: that is the artifact's, not the machine's
plant "$T/c9"
: > "$T/c9/install-fails"
run "$T/c9" "$APK" updated
expect_case "a version-code downgrade fails as the artifact's, not as a harness fault" 1 "cannot replace" "harness fault"

if [ "$FAILS" -gt 0 ]; then
  echo "FAIL: $FAILS of $CASES cases did not hold"
  exit 1
fi
echo "PASS: all $CASES cases hold - the three verdicts are told apart, the system's reason travels with the line, and an unreadable artifact is not a build with no receiver"
exit 0
