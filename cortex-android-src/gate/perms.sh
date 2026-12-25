#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# CORTEX permission gate: does Android's own sheet appear, and does the grant stick?
#
# The complaint this answers: opening the app showed the app's own message about permissions instead of
# Android's dialog. Two things can produce that - the page asks and the shell answers itself, or the page
# asks and the permission is not declared so the system refuses instantly with no dialog. This gate proves
# the outcome the user cares about: a tap on a permission row raises the system's permission controller,
# the grant is real, and nothing of the app's own is standing in for it.
#
# Every verdict is PASS, FAIL or NOT MEASURED, and NOT MEASURED fails the ship the same way FAIL does: a
# gate that could not get its evidence has not answered the question.
set -uo pipefail
mkdir -p ev
APK=${CORTEX_TEST_APK:-$(ls CORTEX-*Android-*.apk 2>/dev/null | head -1)}
FAILS=0
UNMEASURED=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $1"; UNMEASURED=$((UNMEASURED+1)); }
note() { echo "  $*"; }
shot() {
  local sz
  adb exec-out screencap -p > "ev/$1.png" 2>/dev/null
  sz=$(stat -c%s "ev/$1.png" 2>/dev/null || echo 0)
  echo "  shot ev/$1.png ($sz bytes)"
  if [ "$sz" -lt 1000 ]; then fail "the screencap for $1 came back empty ($sz bytes), so there is no photograph of that step"; fi
}
ui_dump() { # $1 = label; writes ev/ui-$1.xml, prints nothing
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml "ev/ui-$1.xml" >/dev/null 2>&1 || true
  echo "  ui dump: $(stat -c%s "ev/ui-$1.xml" 2>/dev/null || echo 0) bytes, $(grep -o 'text="' "ev/ui-$1.xml" 2>/dev/null | wc -l) text nodes"
}
# Tap the centre of the first node whose text or content-desc contains one of the given strings.
tap_by_text() { # $1 = dump file, rest = the labels, in the caller's order of preference
  local f="$1"; shift
  python3 - "$f" "$@" <<'PY'
import re, sys
path, needles = sys.argv[1], [s.lower() for s in sys.argv[2:]]
try:
    xml = open(path, encoding='utf-8', errors='replace').read()
except OSError:
    sys.exit(2)
nodes = []
for node in re.findall(r'<node[^>]*>', xml):
    text = (re.search(r'text="([^"]*)"', node) or [None, ''])[1] or ''
    desc = (re.search(r'content-desc="([^"]*)"', node) or [None, ''])[1] or ''
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    en = re.search(r'enabled="(true|false)"', node)
    nodes.append(((text + ' ' + desc).lower(), b.groups() if b else None, text or desc,
                  (en.group(1) if en else 'true') == 'true'))
# THE CALLER'S ORDER IS THE PREFERENCE, AND A DISABLED CONTROL IS NOT A TARGET. Both were wrong on 2026-12-25 (CORTEX
# gate run 51822004641): the caller asked for "always" before "just once" and got "Just once", because this loop used
# to return the first match in document order; and the node it returned read enabled="false", so three taps landed on
# a button that could not act while the caller logged "dismissed". The needles are now the outer loop, and a match
# that is disabled is reported as exit 3 - present on the glass, and not something a finger can use.
disabled = False
for needle in needles:
    for hay, bounds, label, enabled in nodes:
        if needle not in hay:
            continue
        if not bounds:
            continue
        x1, y1, x2, y2 = map(int, bounds)
        if x2 - x1 < 2 or y2 - y1 < 2:
            continue
        if not enabled:
            disabled = True
            continue
        print((x1 + x2) // 2, (y1 + y2) // 2, label)
        sys.exit(0)
sys.exit(3 if disabled else 1)
PY
}
# The device itself has to be awake and out of the way before anything is measured. Run 48012173656
# photographed the lock screen for both frames: the app was launched behind a keyguard that came back, and
# Android's "Viewing full screen" bubble was tapped at rather than prevented. This is the same recipe the
# Al-Mahdi gate has used on every run that worked, including the setting that stops the bubble appearing at
# all, plus an assertion that the keyguard is actually down.
device_ready() {
  adb shell svc power stayon true >/dev/null 2>&1 || true
  adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1 || true
  adb shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1 || true
    # The system cling ("Viewing full screen") is turned off by the shared setup, which fails if the
    # setting did not take. Inline `|| true` never did: a cling holding focus swallows the taps.
    ADB=adb
    export ADB
    bash "$(dirname "$0")/../../tools/release/gate/device-setup.sh" "$ADB" || { rc=$?; \
      if [ "$rc" = 3 ]; then echo "COULD-NOT-RUN: the device setup could not run, so nothing below this line was measured; the line above names why"; exit 3; fi; \
      echo "FAIL: the device setup did not complete, so nothing measured after it is a verdict about the app"; exit 1; }
    source "$(dirname "$0")/../../tools/release/gate/device-lib.sh"
    device_assert_no_cling || exit 1
  # API 34 does not unlock on the MENU key, and its keyguard reports isKeyguardShowing=false while the
  # display is still drawing the lock screen: runs 48012173656 and 48013268947 photographed "Swipe up to
  # unlock" with the app already focused. So the swipe is issued and the screen itself is asked, not the
  # window manager: a dump that still says "Swipe up to unlock" is a locked phone, whatever the flags say.
  # Contract 4 and 5 live in keyguard.sh, which carries its own fixture: the screen decides, and a phone that
  # will not unlock fails the run instead of reporting a FAIL verdict about the app.
  . "$(dirname "$0")/keyguard.sh"
  keyguard_settle
  # AND THE HOME CHOOSER, IF THE IMAGE STILL RAISED IT. device-setup settles the default home so Android has
  # nothing to ask; this is what runs when the chooser is drawn anyway. The dump is the proof in both directions.
  chooser_on_glass() { grep -qi "select a home app" ev/ui-ready.xml 2>/dev/null; }
  local i out rc
  ui_dump ready
  if ! chooser_on_glass; then
    note "no home-app chooser is on the glass"
    return 0
  fi
  # THE MECHANISM THAT WORKS GOES FIRST, AND "DISMISSED" IS ONLY SAID ABOUT A DUMP. Measured 2026-12-25 (run
  # 51822004641): the chooser's "Just once" and "Always" both read enabled="false", three taps were issued at them,
  # the dump never changed, and this loop logged "dismissed" after each one - while set-home-activity, thirty seconds
  # later in the same run, removed the dialog with no tap at all. So the helper is asked first, and the tap is the
  # fallback for an image that ignores the setting, with the glass read again before anything is called dismissed.
  if gate_home_settle ev > ev/home-settle.txt 2>&1; then
    ui_dump ready
    if ! chooser_on_glass; then
      note "the home-app chooser was on the glass, and settling the default home removed it with no tap"
      return 0
    fi
  else
    note "the default home could not be settled: $(head -1 ev/home-settle.txt)"
  fi
  for i in 1 2 3; do
    out=$(tap_by_text ev/ui-ready.xml "always" "just once"); rc=$?
    case "$rc" in
      0) set -- $out
         adb shell input tap "$1" "$2" >/dev/null 2>&1 || true
         sleep 1; ui_dump ready
         if ! chooser_on_glass; then
           note "dismissed Android's home-app chooser ('$3' at $1,$2, attempt $i): the dump no longer carries it"
           return 0
         fi
         note "tapped '$3' at $1,$2 (attempt $i) and the chooser is still on the glass" ;;
      3) note "the chooser's own buttons report enabled=false, so a tap cannot dismiss it (attempt $i)"; sleep 2 ;;
      *) fail "Android's \"Select a Home app\" dialog is over the glass and carries neither Always nor Just once, so every tap this phase aims at the app's own rows can land in it"
         return 1 ;;
    esac
  done
  ui_dump ready
  if chooser_on_glass; then
    fail "the home-app chooser is still on the glass after the default home was set and three attempts to dismiss it; ev/ui-ready.xml is the proof, and nothing measured while that window is up is a measurement of the app"
  fi
}
clear_system_hint() {
  local i out
  for i in 1 2 3; do
    ui_dump hint
    if ! out=$(tap_by_text ev/ui-hint.xml "got it" "فهمت"); then return 0; fi
    set -- $out
    adb shell input tap "$1" "$2" >/dev/null 2>&1 || true
    note "cleared Android's own overlay ('$3')"
    sleep 1
  done
}
frame_lit() { # $1 = raw frame; prints the percentage of sampled pixels that are lit
  python3 - "$1" <<'PY'
import struct, sys
try:
    data = open(sys.argv[1], 'rb').read()
except OSError:
    print(0); raise SystemExit
if len(data) < 64:
    print(0); raise SystemExit
w, h, _ = struct.unpack('<III', data[:12])
body = data[12:]
if len(body) < w * h * 4:
    body = data[16:]
lit = tot = 0
for y in range(0, h, 16):
    row = y * w * 4
    for x in range(0, w, 16):
        i = row + x * 4
        if i + 3 > len(body):
            continue
        tot += 1
        if (body[i] + body[i + 1] + body[i + 2]) / 3 > 60:
            lit += 1
print(f"{100.0 * lit / tot:.1f}" if tot else 0)
PY
}
tap_text() { # $1 = dump, rest = needles; taps the first match, 0 if it tapped something
  local f="$1"; shift
  local out
  out=$(tap_by_text "$f" "$@") || return 1
  set -- $out
  adb shell input tap "$1" "$2" >/dev/null 2>&1 || true
  note "tapped '$3' at $1,$2"
  return 0
}
print_texts() { # $1 = dump; every text node, for the log and the evidence
  grep -o 'text="[^"]*"' "$1" 2>/dev/null | sed 's/text="//;s/"$//' | grep -v '^$' | sort -u | head -40 | sed 's/^/    /'
}
perm_granted() { # $1 = permission
  adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -A3 "android.permission.$1" | grep -q "granted=true"
}
# Contract 12's decision lives in sheet-verdict.py, beside its own fixture (sheet-verdict.test.sh). The grep
# this replaces could not tell "no sheet" from "the dump could not be read", and at open those are the whole
# rule: 0 a system sheet is up, 1 nothing the app draws itself counts as one, 3 neither was measured.
system_sheet_up() {
  adb shell dumpsys window 2>/dev/null | tr -d '\r' > ev/_window-sheet.txt
  python3 "$(dirname "$0")/sheet-verdict.py" ev/_window-sheet.txt
}
wait_page() { # the page's own JS proves the shell got to the web layer
  local i
  for i in $(seq 1 30); do
    if adb logcat -d 2>/dev/null | grep -q "console-gate probe"; then
      note "the page ran its own JS ($(( i * 2 ))s after launch)"
      return 0
    fi
    sleep 2
  done
  return 1
}

echo "=== the file"; ls -l "$APK" || { echo "FAIL: no CORTEX APK in the workspace"; exit 1; }
sha256sum "$APK"

echo "=== a fresh install, so no grant can be inherited"
# Use both identities from the same APK. Expanding .MainActivity from the application id gave the
# non-existent suffixed class in the full edition, as the emulator recorded in runs 50348429909 and 50351664760.
. "$(dirname "$0")/apk-component.sh" || exit 1
AAPT_PKG=$(cortex_find_aapt2) || { echo 'FAIL: aapt2 could not be found to read the APK launch identity'; exit 1; }
"$AAPT_PKG" dump badging "$APK" > ev/badging.txt 2>/dev/null || true
ACT=$(cortex_apk_component "$AAPT_PKG" "$APK") || { echo 'FAIL: the APK launch identity could not be read'; exit 1; }
PKG=${ACT%%/*}
printf '  the APK launcher is %s\n' "$ACT" | tee ev/apk-component.txt
adb uninstall "$PKG" >/dev/null 2>&1 || true
if ! adb install -r "$APK" | tail -2; then
  unmeasured "the requested APK did not install"
  exit 3
fi
# Contract 21: the package measured is the package installed. On Al-Hayat's run 51476409040 the gate measured
# com.datum.alhayat (the classroom app the baseline had added) while it had installed com.alhayat.room, and
# printed an honest row about the wrong subject. The assertion is made before anything is measured.
adb shell pm list packages 2>/dev/null | tr -d '\r' > ev/installed-packages.txt
pi_out=$(python3 "$(dirname "$0")/package-identity.py" ev/badging.txt "$PKG" ev/installed-packages.txt 2>&1); pi_rc=$?
printf '%s\n' "$pi_out" | sed 's/^/  /'
case "$pi_rc" in
  0) : ;;
  3) unmeasured "the package identity could not be read, so no row below can be attributed to the artifact" ;;
  *) fail "the package this run measures is not the package the artifact installs" ;;
esac
# Contract 18: the run names the artifact it installed - file name, sha256, versionCode, versionName - and the
# last two are read off the device, so a run that installed something other than the build it names says so.
# The check lives in artifact-verdict.py, which carries its own fixture.
adb shell dumpsys package "$PKG" | tr -d '\r' > ev/dumpsys-package.txt 2>/dev/null
art_out=$(python3 "$(dirname "$0")/artifact-verdict.py" "$APK" ev/dumpsys-package.txt 2>&1); art_rc=$?
printf '%s\n' "$art_out" | tee ev/artifact.txt | sed 's/^/  /'
case "$art_rc" in
  0) : ;;
  3) unmeasured "the artifact's four facts could not be read, so the run cannot name what it installed" ;;
  *) fail "the artifact the run installed is not the build it names" ;;
esac
device_ready
# Declared is a fact about the APK's manifest, so it is read from the APK, not from a dumpsys grep that
# said CAMERA was missing on an APK whose manifest carries it. The device's own view is printed beside it
# for the record.
echo "=== declared in the manifest"
AAPT="${AAPT_PKG:-}"
DECLARED=""
if [ -n "${AAPT:-}" ]; then
  "$AAPT" dump permissions "$APK" 2>/dev/null | grep -o "android\.permission\.[A-Z_]*" | sort -u > ev/declared.txt || true
  DECLARED=$(tr '\n' ' ' < ev/declared.txt)
  echo "  the APK's manifest declares: $DECLARED"
else
  unmeasured "aapt2 was not on this runner, so the APK's own manifest was not read"
fi
adb shell dumpsys package "$PKG" > ev/dumpsys-package.txt 2>&1 || true
echo "  the device reports for this package:"
sed -n '/requested permissions/,/^$/p' ev/dumpsys-package.txt | head -20 | sed 's/^/    /'
# Contract 8's decision lives in declared-verdict.py, beside its own fixture (declared-verdict.test.sh): every
# permission confirmed, one named as undeclared, or - the state the loop printed nothing for - a list that was
# never read, which is unmeasured and not an undeclared permission.
DMSG=$(python3 "$(dirname "$0")/declared-verdict.py" ev/declared.txt CAMERA ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION RECORD_AUDIO); DRC=$?
case "$DRC" in
  0) printf '%s\n' "$DMSG" | while IFS= read -r l; do note "$l"; done ;;
  1) printf '%s\n' "$DMSG" | while IFS= read -r l; do fail "$l"; done ;;
  *) unmeasured "$(printf '%s' "$DMSG" | head -1)" ;;
esac

echo "=== cold start"; adb logcat -c
# THE HOME CHOOSER IS NOT THE APP. This product declares android.intent.category.HOME on purpose (it is a
# kiosk), so on a fresh emulator with no default home Android asks "Select a Home app" the moment anything
# presses HOME - and run 50333677740 measured that dialog for an hour and reported it as the app's page never
# running. The helper is shared because every kiosk product in the fleet declares HOME and the next one must
# not be born with the same bug: tools/android/gate-home.sh.
GATE_HOME_LIB="$(cd "$(dirname "$0")/../.." && pwd)/tools/android/gate-home.sh"
# A sourced file that is not there is a line that does nothing and a gate that continues without its guard -
# run 50336850578 did exactly that ("No such file or directory", "gate_home_settle: command not found") and then
# measured the chooser again. The path is resolved from this script's own location, and its absence is a FAIL.
[ -f "$GATE_HOME_LIB" ] || { echo "FAIL: the shared gate helper is not at $GATE_HOME_LIB, so the home-app chooser cannot be settled and nothing after this would be measuring the app"; exit 1; }
. "$GATE_HOME_LIB"
gate_home_settle ev || exit 1
# The launch time Android itself measured, kept and printed: a comparison that only counts stalls cannot
# say whether a stall is a 5 s wait on one launch or a build that is slow every time. TotalTime is the
# activity's own first draw; WaitTime includes the wait before it. Neither replaces the paint probe below,
# which is what the person actually sees.
adb shell am start -W -n "$ACT" --ez aethon_console_probe true > ev/start-W.txt 2>&1 || true
awk -F': ' '/^TotalTime|^WaitTime/{printf "  %s: %s ms\n", $1, $2}' ev/start-W.txt 2>/dev/null || true
sleep 3; shot 01-open
if wait_page; then :; else
  # THE LAUNCH ITSELF, KEPT. Five runs on 2026-12-18 ended at this line with "the page never ran its own JS" and
  # nothing in the evidence said whether the app crashed, never started, or started behind something: the gate
  # kept screenshots and a UI dump but not the log the app writes when it dies. One dump of the log, and what
  # the process actually did is a fact in the bundle instead of a question for the next run.
  adb logcat -d -v threadtime > ev/logcat-launch.txt 2>/dev/null || true
  adb shell pidof "$PKG" > ev/pid-after-launch.txt 2>/dev/null || true
  echo "  kept ev/logcat-launch.txt ($(wc -l < ev/logcat-launch.txt 2>/dev/null || echo 0) lines) and ev/pid-after-launch.txt (pid: $(cat ev/pid-after-launch.txt 2>/dev/null || echo none))"
  grep -m3 -E "FATAL EXCEPTION|AndroidRuntime|has died|ANR in" ev/logcat-launch.txt 2>/dev/null | sed 's/^/  /' || true
  fail "the page never ran its own JS within a minute, so nothing about permissions was tested"
fi
clear_system_hint
# The page's JS runs seconds before the page paints: run 48013268947 dumped an empty tree and a 12 KB black
# frame four seconds after the probe, while the same app rendered its dashboard a minute later. Nothing is
# measured here until a frame is lit and the tree has nodes.
PAINTED=no
LIT=0; NODES=0; PREV=-1; STABLE=0
for i in $(seq 1 30); do
  adb exec-out screencap > ev/_paint.raw 2>/dev/null || true
  LIT=$(frame_lit ev/_paint.raw)
  ui_dump open
  NODES=$(grep -o '<node' ev/ui-open.xml 2>/dev/null | wc -l | tr -d ' ')
  # Contract 6: the tree decides, brightness is a note. CORTEX's dashboard is dark and samples 2.3% lit
  # while it is fully drawn with 85 real nodes - run 48014507127 failed the page on a 5% brightness floor
  # and then measured nothing, which is the gate inventing a defect. A lock screen still counts as nothing.
  # A tree with a handful of nodes is the shell mid-boot, not the page: run #9 accepted 5 nodes at 2 s, and
  # the next step then found no Settings tile because the dashboard had not been drawn yet. So the tree has
  # to be substantial AND stable across two dumps before anything is measured against it.
  # THE TREE HAS TO BE THE APP'S. Measured 2026-12-18 in run 50348429909: this loop reported "the page is
  # painted: 31 nodes in the tree, 32.1% of the frame lit" and the dump it read carried
  # package="com.google.android.apps.nexuslauncher" - the launcher's icon grid, counted as the app's page, while
  # the focus check two lines later correctly said the launcher was in front. A node count and a brightness are
  # properties of whatever is on the glass; only the package attribute says whose it is.
  # The decision itself lives in paint-verdict.py, beside its own fixture (paint-verdict.test.sh): a compound
  # shell condition can only be exercised by running the whole gate on a device, so it could never be seen to
  # refuse. The helper applies the same clauses in the same order and names the one that refused.
  if python3 "$(dirname "$0")/paint-verdict.py" ev/ui-open.xml "${PREV:-0}" "$PKG" >/dev/null 2>&1; then
    note "the page is painted: ${NODES} nodes in the tree, ${LIT}% of the frame lit (brightness is a note, not a verdict), $(( i * 2 ))s after the probe"
    PAINTED=yes; break
  fi
  PREV=${NODES:-0}
  sleep 2
done
if [ "$PAINTED" != yes ]; then
  fail "the page never painted a stable, readable tree in 60 s (last: ${LIT:-0}% lit, ${NODES:-0} nodes; a lock screen counts as neither), so nothing about the permission UI was measured"
fi
sleep 1; shot 02-page
# The app is brought forward once more before it is judged to be in front. It painted and then lost the
# foreground in 50348429909, and nothing in this script had asked for it back: a home-candidate package that
# receives a HOME key, a system overlay or a launcher refresh can hand the screen back without the app dying.
am start -n "$ACT" >/dev/null 2>&1 || true
sleep 2
FOCUS=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 "mCurrentFocus" || true)
# The decision lives in focus-verdict.py, beside its own fixture (focus-verdict.test.sh). It names which
# window IS in front - a chooser is a gate fault and a launcher is a lost foreground - because run 50333677740
# spent an hour reading "the page never ran its own JS" as a product defect while the screen said "Select a
# Home app". It also compares the package as a token: the old *"$PKG"* case accepted com.aethon.omniverse.full
# for com.aethon.omniverse, which is a different installation.
FOCUS_MSG=$(python3 "$(dirname "$0")/focus-verdict.py" "$FOCUS" "$PKG"); FOCUS_RC=$?
if [ "$FOCUS_RC" = 0 ]; then
  note "$FOCUS_MSG"
else
  ui_dump focus
  gate_home_assert "ev/ui-focus.xml" || true
  fail "$FOCUS_MSG"
fi
SHEET_RC=0; system_sheet_up || SHEET_RC=$?
case "$SHEET_RC" in
  0) fail "a system permission dialog was up before anything was tapped: the app is asking for permissions at open instead of when a feature needs them" ;;
  3) unmeasured "the window dump at open could not be read, so 'no permission dialog at open' was not measured" ;;
  *) note "no system permission dialog at open, as intended" ;;
esac

anr_trace() {
  mkdir -p ev/anr
  {
    echo "=== ANR trace capture for $PKG"
    adb root >/dev/null 2>&1 || true
    sleep 2
    echo "--- /data/anr"
    adb shell ls -l /data/anr 2>&1 || echo "  not listable on this image"
  } > ev/anr/README.txt 2>&1
  adb pull /data/anr ev/anr/files >> ev/anr/README.txt 2>&1 || echo "  /data/anr not pullable (no root on this image)" >> ev/anr/README.txt
  for tag in data_app_anr system_app_anr; do
    adb shell dumpsys dropbox --print "$tag" > "ev/anr/dropbox-$tag.txt" 2>/dev/null || true
  done
  grep -l "$PKG" ev/anr/files/* ev/anr/dropbox-*.txt 2>/dev/null > ev/anr/naming-the-app.txt || true
  # Contract 20 as a decision rather than a note: the verdict, and the main-thread block, come from
  # anr-trace-verdict.py, which has its own fixture (anr-trace-verdict.test.sh). It says UNEXPLAINED when no
  # trace names the app, when the trace carries no main-thread block, and could-not-read when the directory is
  # not there - three states that used to print as one sentence.
  if python3 "$(dirname "$0")/anr-trace-verdict.py" ev/anr "$PKG" ev/anr/main-thread.txt > ev/anr/verdict.txt 2>&1; then
    note "ANR trace taken and it names the app; the verdict is in ev/anr/verdict.txt"
    if [ -s ev/anr/main-thread.txt ]; then
      note "the main thread as the trace recorded it:"
      sed 's/^/    /' ev/anr/main-thread.txt | head -25
    fi
  else
    note "$(head -2 ev/anr/verdict.txt | tr '\n' ' ')"
  fi
}

if [ "${CORTEX_STARTUP_ONLY:-}" = 1 ]; then
  adb logcat -d > ev/logcat.txt || exit 3
  adb shell dumpsys activity lastanr > ev/lastanr.txt 2>&1 || true
  [ -s ev/logcat.txt ] || exit 3
  if grep -E 'ANR in com\.aethon\.omniverse([ (]|$)' ev/logcat.txt; then
    # This path used to fail here and return, and the trace was never taken: the startup comparison ran
    # ten launches, two of them stalled, and both came back "no frames" because anr_trace() sits below
    # this early exit and was never reached. A stall with no stack is the one thing the comparison
    # cannot decide with, so the trace comes off the device before this line goes red.
    anr_trace
    fail "Android reported a CORTEX ANR in this launch"
  fi
  if [ "$FAILS" -ne 0 ]; then exit 1; fi
  echo "PASS: CORTEX rendered a stable tree and kept focus without a logged app ANR in this launch"
  exit 0
fi

# open_permissions <label> - put CORTEX's own Permissions screen on the glass, and say whether it is there.
#
# It is a function because a row's flow leaves the app somewhere else: measured 2026-12-19 (run 50453977806),
# after the Camera row was granted and the dialog came down, the fresh dump for the Location row was CORTEX's
# dashboard - "CORTEX by DATUM", Browser, Files, Settings - and the row was reported unmeasured with "its
# Permissions screen was not visible". The gate had checked that it was still there, which the comment below
# already said, but nothing put it back. A check that needs a screen must go and get it, not hope the last row
# left it in place.
open_permissions() { # $1 = label for the dumps
  local label="$1" try
  ui_dump "nav-$label"
  tap_text "ev/ui-nav-$label.xml" "settings" "الإعدادات" "الاعدادات" || {
    # Not on the dashboard: come home through the app's own back, then try again once.
    adb shell input keyevent 4 >/dev/null 2>&1; sleep 1; ui_dump "nav-$label"
    tap_text "ev/ui-nav-$label.xml" "settings" "الإعدادات" "الاعدادات" || return 1
  }
  sleep 2; ui_dump "$label"
  for try in 1 2 3 4; do
    python3 cortex-android-src/gate/permission-sheet.py screen "ev/ui-$label.xml" "$PKG"; [ $? = 0 ] && return 0
    grep -qiE 'permission|الأذونات|الاذونات|أذونات|اذونات' "ev/ui-$label.xml" && break
    adb shell input swipe 540 1500 540 700 300 >/dev/null 2>&1 || true
    sleep 1; ui_dump "$label"
    note "scrolled the app's settings (attempt $try) looking for its Permissions section"
  done
  python3 cortex-android-src/gate/permission-sheet.py screen "ev/ui-$label.xml" "$PKG"
}

# The permission rows are not on the dashboard: the dashboard's "Camera" tile opens a camera. They live in
# the app's own settings, under Permissions, which is what the patch's permState/requestPerm hooks feed.
echo "=== the app's own permission rows, through the app's own settings"
REACHED=no
if [ "$PAINTED" = yes ]; then
  if open_permissions settings; then
    shot 03-settings
    echo "  what the permissions screen shows:"; print_texts ev/ui-settings.xml
    REACHED=yes
  else
    unmeasured "the app's own settings did not put a Permissions screen on the glass (ev/ui-settings.xml, ev/ui-nav-settings.xml), so its permission rows were never reached"
  fi
fi

# The row's action is whatever the row actually offers: a permission the app has never been granted renders
  # BLOCKED with Retry, not Allow (perms.js BADGE/ask), so a search that only knows "allow" taps nothing and the
  # row reports "no system permission sheet" about a button it never pressed. Measured 2026-12-15 (run
  # 49491852247): the before-dump carried text="Retry" in the camera row while this list held only allow/ask.
  for want in "CAMERA:camera,كاميرا:CAMERA,allow,ask,retry,إعادة,طلب,سماح,تفعيل" "ACCESS_FINE_LOCATION:location,الموقع:allow,ask,retry,إعادة,طلب,سماح,تفعيل"; do
  perm="${want%%:*}"; rest="${want#*:}"; words="${rest%%:*}"; acts="${rest#*:}"
  echo "=== $perm"
  if [ "$REACHED" != yes ]; then
    unmeasured "$perm was not driven: the app's own permission rows were never reached"
    continue
  fi
  # The previous permission can leave Android's dialog on screen. Prove we are back
  # on CORTEX Settings before evaluating a different app row, using a fresh dump.
  if ! adb shell rm -f /sdcard/cortex-before.xml \
      || ! adb shell uiautomator dump /sdcard/cortex-before.xml > "ev/before-dump-$perm.txt" 2>&1 \
      || ! adb pull /sdcard/cortex-before.xml "ev/ui-before-$perm.xml" >> "ev/before-dump-$perm.txt" 2>&1; then
    unmeasured "$perm was not driven: could not read the current screen"
    continue
  fi
  screen_rc=0
  python3 cortex-android-src/gate/permission-sheet.py screen "ev/ui-before-$perm.xml" "$PKG" || screen_rc=$?
  if [ "$screen_rc" = 3 ]; then
    unmeasured "$perm was not driven: Android's previous permission dialog still covers CORTEX"
    continue
  elif [ "$screen_rc" != 0 ]; then
    # Not there: the previous row's flow can leave the app on its dashboard (a granted permission re-renders
    # the page). Go and get the screen, then re-read it before deciding anything about this row.
    note "CORTEX's Permissions screen is not on the glass before $perm; opening it again"
    if open_permissions "before-$perm" && adb shell uiautomator dump /sdcard/cortex-before.xml >/dev/null 2>&1 \
        && adb pull /sdcard/cortex-before.xml "ev/ui-before-$perm.xml" >/dev/null 2>&1; then
      screen_rc=0
      python3 cortex-android-src/gate/permission-sheet.py screen "ev/ui-before-$perm.xml" "$PKG" || screen_rc=$?
    fi
    if [ "$screen_rc" != 0 ]; then
      unmeasured "$perm was not driven: CORTEX's own Permissions screen was not on the glass even after going back for it (ev/ui-before-$perm.xml, ev/ui-nav-before-$perm.xml)"
      continue
    fi
  fi
  note "CORTEX Permissions is visible before $perm"
  # A row below the fold is still a row. The camera row sits fifth in the app's list and the location row
  # seventh, and a dump only carries what is on screen: run 49523486540 reported "no row labelled
  # 'location,الموقع'" on a screen whose location row was there the whole time, so the row was called absent
  # because the gate never scrolled. Scroll the app's own list and look again before saying a row is missing.
  found=no
  # SIX ATTEMPTS, NOT FOUR, AND EACH ONE CHECKS WHETHER THE ROW IS EVEN ON THE GLASS. Measured 2026-12-23 (run
  # 51405436991): the location row's label was at y=1766 with its badge at 1777 and its hint and its own pair
  # below 1824 on a screen that ends at 1855 - laid out, but its controls under the fold. The dump before the
  # camera row put the same list 567 pixels higher (camera 1519 then 952), so the list does scroll; the loop
  # simply ran out of attempts with the row still at the bottom edge. Two more attempts, and the row's own
  # presence is re-read each time so the next sentence can tell a row that is not there from a row whose
  # controls are not.
  for try in 0 1 2 3 4 5; do
    if out=$(python3 cortex-android-src/gate/rowtap.py "ev/ui-before-$perm.xml" "$words" "$acts"); then found=yes; break; fi
    [ "$try" = 5 ] && break
    adb shell input swipe 540 1400 540 700 300 >/dev/null 2>&1 || true
    sleep 1
    adb shell rm -f /sdcard/cortex-before.xml || true
    adb shell uiautomator dump /sdcard/cortex-before.xml >> "ev/before-dump-$perm.txt" 2>&1 || true
    adb pull /sdcard/cortex-before.xml "ev/ui-before-$perm.xml" >> "ev/before-dump-$perm.txt" 2>&1 || true
    note "scrolled the app's permission rows (attempt $try) looking for $perm"
  done
  if [ "$found" != yes ]; then
    # A ROW THAT IS THERE WITH NO CONTROL IS A PRODUCT DEFECT; A ROW THAT IS NOT THERE IS AN INSTRUMENT ANSWER.
    # Until now both came out NOT MEASURED, which said the gate could not look when what it had found was a row a
    # person cannot act on. The label is what separates them, and it is read from the same dump.
    if python3 cortex-android-src/gate/rowlabel.py "ev/ui-before-$perm.xml" "$words" >/dev/null 2>&1; then
      fail "$perm: the row is on the glass and carries no control of its own after six scrolls, so a person cannot grant it from the app (ev/ui-before-$perm.xml). This is the row, not the instrument."
    else
      unmeasured "$perm was not driven: no row labelled '$words' in ev/ui-before-$perm.xml, scrolled top to bottom - the row itself is absent, so nothing here is a statement about the app's controls"
    fi
    continue
  fi
  # THE CONTROL HAS TO BE FULLY ON THE GLASS BEFORE IT IS PRESSED. Measured 2026-12-19: run 50461341561 tapped
  # Camera's Retry at 159 1912, on a control whose bounds were [78,1905][241,1920] - fifteen pixels tall, its
  # bottom flush with the edge of a 1080x1920 display - and nothing opened. Five minutes earlier the same row sat
  # at 159 1656 and the sheet opened on the same APK. A tap on a clipped sliver is a tap on the edge of the screen,
  # and the row that followed it blamed the sheet.
  for try in 0 1 2; do
    set -- $out
    if python3 cortex-android-src/gate/action-onscreen.py "ev/ui-before-$perm.xml" "$1" "$2"; then break; fi
    [ "$try" = 2 ] && {
      unmeasured "$perm was not driven: the row's own action is clipped by the edge of the display and could not be brought fully on screen in three scrolls ($(python3 cortex-android-src/gate/action-onscreen.py "ev/ui-before-$perm.xml" "$1" "$2"))"
      continue 2; }
    adb shell input swipe 540 1200 540 900 250 >/dev/null 2>&1 || true
    sleep 1
    adb shell rm -f /sdcard/cortex-before.xml || true
    adb shell uiautomator dump /sdcard/cortex-before.xml >> "ev/before-dump-$perm.txt" 2>&1 || true
    adb pull /sdcard/cortex-before.xml "ev/ui-before-$perm.xml" >> "ev/before-dump-$perm.txt" 2>&1 || true
    note "the row's action was clipped at the edge; scrolled it into view (attempt $try)"
    out=$(python3 cortex-android-src/gate/rowtap.py "ev/ui-before-$perm.xml" "$words" "$acts"); tap_rc=$?
    if [ "$tap_rc" = 3 ]; then
      # Could not read the dump at all. That is the instrument, not the app: rowtap.py returns 3 for an unreadable
      # file since 2026-12-24, and saying "the row was no longer found" about it blamed the app for a failed read.
      unmeasured "$perm was not driven: ev/ui-before-$perm.xml could not be read, so the row was not looked at"
      continue 2
    fi
    [ "$tap_rc" = 0 ] || {
      unmeasured "$perm was not driven: after scrolling for the clipped action the row was no longer found in ev/ui-before-$perm.xml"
      continue 2; }
  done
  note "tapping $out"
  set -- $out; adb shell input tap "$1" "$2"
  sleep 3; shot "05-$perm-after-tap"
  # A screenshot from run 49498251009 showed the controller despite the window detector
  # returning false. Read the controller's enabled grant button directly, not a text match
  # that could hit the prompt title, Don't allow, or the app's own explanation underneath.
  adb shell rm -f /sdcard/cortex-sheet.xml
  if ! adb shell uiautomator dump /sdcard/cortex-sheet.xml > ev/sheet-dump-$perm.txt 2>&1 \
      || ! adb pull /sdcard/cortex-sheet.xml "ev/ui-sheet-$perm.xml" >> ev/sheet-dump-$perm.txt 2>&1; then
    unmeasured "$perm: could not read the permission sheet after tapping the app's button"
    continue
  fi
  if ! allow=$(python3 cortex-android-src/gate/permission-sheet.py grant "ev/ui-sheet-$perm.xml"); then
    # Say what is on the glass, not what is missing from it. A dump that is still CORTEX's own Permissions screen
    # means the sheet never opened - a tap that did not land - which is a different fact from a sheet whose
    # control could not be identified, and the two sent the reader to different places on 2026-12-19.
    sheet_rc=0
    python3 cortex-android-src/gate/permission-sheet.py screen "ev/ui-sheet-$perm.xml" "$PKG" || sheet_rc=$?
    if [ "$sheet_rc" = 0 ]; then
      note "the system sheet never opened: the dump after the tap is still CORTEX's own Permissions screen; pressing the row once more"
      set -- $out; adb shell input tap "$1" "$2"; sleep 3; shot "05-$perm-after-tap-2"
      adb shell rm -f /sdcard/cortex-sheet.xml
      adb shell uiautomator dump /sdcard/cortex-sheet.xml > "ev/sheet-dump-$perm.txt" 2>&1 \
        && adb pull /sdcard/cortex-sheet.xml "ev/ui-sheet-$perm.xml" >> "ev/sheet-dump-$perm.txt" 2>&1 || true
      allow=$(python3 cortex-android-src/gate/permission-sheet.py grant "ev/ui-sheet-$perm.xml") || allow=""
    fi
    if [ -z "${allow:-}" ]; then
      unmeasured "$perm was not driven: the tap at $1,$2 opened no system sheet (ev/ui-sheet-$perm.xml is still CORTEX's own screen), so there was no grant control to press"
      continue
    fi
  fi
  note "the system permission controller's grant button is at $allow"
  set -- $allow; adb shell input tap "$1" "$2"
  sleep 3; shot "06-$perm-after-allow"
  adb shell dumpsys package "$PKG" > "ev/package-after-$perm.txt" 2>&1
  if awk -v key="android.permission.$perm:" '$1 == key && $2 ~ /^granted=true,?$/ { ok=1 } END { exit !ok }' "ev/package-after-$perm.txt"; then
    note "$perm is granted in the installed package"
  else
    fail "$perm is still not granted after the system choice"
    continue
  fi
  adb shell rm -f /sdcard/ui.xml
  ui_dump "after-$perm"
  if refreshed=$(python3 cortex-android-src/gate/permission-sheet.py badge "ev/ui-after-$perm.xml" "$words"); then
    note "PASS: Android grant and refreshed app row agree: $refreshed"
  else
    unmeasured "$perm: Android shows granted, but the app's refreshed ON badge was not measured"
  fi
done

echo "=== what the app logged"
adb logcat -d > ev/logcat.txt 2>/dev/null
# Contract 19: a FATAL EXCEPTION names its own process on the next line. "FATAL EXCEPTION: UiAutomation" is
# the accessibility dumper's process dying from repeated dumps, not the app - run 48014507127 was failed for
# it while the app logged nothing. Only a crash whose Process: line is the app's package is the app's crash.
# The decision lives in crash-verdict.py, which carries its own fixture: this block only carries its answer.
# 3 is the instrument's answer (the log could not be read), and it is NOT MEASURED, not "the app was clean" -
# the two used to be the same word here.
CRASH=no
crash_out=$(python3 "$(dirname "$0")/crash-verdict.py" ev/logcat.txt "$PKG" 2>&1); crash_rc=$?
printf '%s\n' "$crash_out" | sed 's/^/  /'
case "$crash_rc" in
  0) CRASH=yes ;;
  1) : ;;
  3) unmeasured "the log could not be read, so a crash in the app could not be looked for" ;;
  *) unmeasured "crash-verdict.py answered $crash_rc, which is not a verdict" ;;
esac
# Where the time went, not only that it went. A refusal that says "spent 5664ms processing FocusEvent" and
# cannot say what the main thread was doing is half a measurement. On any refusal that saw an ANR or an input
# dispatch timeout, the trace comes off the device before the row goes red. /data/anr needs root, which the
# google_apis image allows; the dropbox entry does not, so one of the two is readable on either image.

TIMEOUT=no
if grep -qE "Input dispatching timed out" ev/logcat.txt 2>/dev/null; then TIMEOUT=yes; fi
if [ "$CRASH" = yes ] || [ "$TIMEOUT" = yes ]; then anr_trace; fi
if [ "$CRASH" = yes ]; then
  grep -nE "FATAL EXCEPTION|ANR in $PKG" ev/logcat.txt | head -5 | sed 's/^/  /'
  fail "the log carries a crash or an ANR in $PKG"
else
  note "no crash and no ANR in the app's own process in $(wc -l < ev/logcat.txt) lines"
fi

echo "=== the notification listener: the allowance is on, and it receives"
# THE LISTENER ROWS BELONG TO THE EDITION THAT DECLARES ONE. CORTEX ships three packages from one source:
# plain (com.aethon.omniverse) declares no notification listener at all - the build asserts that on purpose,
# and it is why Play Protect lets a browser install it - full (com.aethon.omniverse.full) no longer carries
# one either since 2026-12-18, and sideload (com.aethon.omniverse.sideload) is the only edition that does,
# along with the Notification access row and the restricted-settings step. Measured 2026-12-15: this gate asked
# the PLAIN package for all three and went red on "the setup screen does not name 'restricted settings'",
# "does not name Notification access" and "the listener could not be enabled" - three rows that could never
# pass, on a package that has no listener to enable. Which package installed is read, not assumed.
INSTALLED=$(adb shell pm list packages 2>/dev/null | tr -d '\r' | sed 's/^package://' | grep -xE 'com\.aethon\.omniverse(\.[a-z]+)?' | head -1)
# AND THE PACKAGE ID IS NOT THE ANSWER EITHER, as of 2026-12-18. This read the id: `.full` meant "has the
# listener". That stopped being true when the listener moved to the sideload edition - the full package kept
# its id and lost the capability - so the gate demanded a Notification access row from a package that
# declares no listener, which is the same class of false red this block was written to end, one level down.
# What decides it is the installed package's own declared permission, read from the device.
DECLARED_LISTENER=$(adb shell dumpsys package "$INSTALLED" 2>/dev/null | tr -d '\r' | grep -c 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE' || true)
case "$INSTALLED:$DECLARED_LISTENER" in
  :*|*:) LISTENER_EDITION=unknown ;;
  *:0) LISTENER_EDITION=no ;;
  *:*) LISTENER_EDITION=yes ;;
esac
if [ "$LISTENER_EDITION" = "no" ]; then
  note "NOT APPLICABLE: $INSTALLED declares no notification listener, so there is no listener to enable, no Notification access row to offer and no restricted-settings step that changes anything for it. Those rows are the full edition's; the plain package is the one that installs from a browser everywhere."
elif [ "$LISTENER_EDITION" = "unknown" ]; then
  unmeasured "no CORTEX package was found installed, so whether this build declares a notification listener was never read"
else
# CORTEX Full is the only product that declares a notification listener, so this is the only product where
# a listener can ship broken. Two ways it looks fine and does nothing: the restricted-settings allowance was
# never given, so the listener cannot be enabled at all; or it is enabled, bound, and receives nothing. The
# first is a state that can be read. The second is only visible in something that says a notification
# arrived, so nothing below is allowed to pass on "it is bound".
ui_dump listener
# THE WORDS LIVE WHERE THE PERSON NEEDS THEM, and the gate reads those surfaces rather than the home screen.
# The notification panel carries both steps in its own words (shade.js: "Settings > Apps > CORTEX > the three
# dots (top right) > Allow restricted settings", and "Settings > Notifications > Notification access > CORTEX >
# On, then Allow"), and Settings > Permissions carries the Notification access row and its hint (perms.js).
# There is no setup screen and there must not be one: cortex/site-src/src/welcome.js is switched off by the
# user's own decision of 2026-12-07 - one screen on open, never two in a row - so a check that reads the home
# screen for those words is reading a screen that was never meant to carry them, and adding one to satisfy
# this row would reverse a decision that was his to make.
SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*: \([0-9]*\)x\([0-9]*\).*/\1 \2/p')
SW=${SIZE%% *}; SH=${SIZE##* }
SY=$(( ${SH:-0} / 24 )); [ "$SY" -lt 80 ] && SY=80
if [ -n "${SW:-}" ] && [ -n "${SH:-}" ]; then
  adb shell input swipe "$((SW/2))" "$SY" "$((SW/2))" "$((SH*2/3))" 300 >/dev/null 2>&1 || true
else
  adb shell input swipe 540 80 540 1200 300 >/dev/null 2>&1 || true
fi
sleep 2
ui_dump shade
adb shell input keyevent 4 >/dev/null 2>&1 || true
sleep 1
# A panel that did not open and a panel that opened without the words are different facts, and only the second
# is a defect in the app. The dump is checked for its own hierarchy before either phrase is judged, so a
# gesture that missed reads NOT MEASURED and names the dump it could not get.
if [ -s ev/ui-shade.xml ] && grep -q '<node' ev/ui-shade.xml 2>/dev/null; then
  PANEL_OPEN=yes
else
  PANEL_OPEN=no
fi
UI_LOWER=$( { grep -o 'text="[^"]*"' ev/ui-shade.xml ev/ui-perms.xml ev/ui-open.xml ev/ui-listener.xml 2>/dev/null | sed 's/text="//;s/"$//'; } | tr 'A-Z' 'a-z' | tr '\n' '|')
if [ "$PANEL_OPEN" = "no" ]; then
  unmeasured "the notification panel did not open (ev/ui-shade.xml carries no hierarchy), so whether the instructions a person needs - the restricted-settings step and Notification access - are where they are supposed to be was never read"
else
case "$UI_LOWER" in
  *"restricted settings"*) note "the notification panel names the restricted-settings step" ;;
  *) fail "neither the notification panel nor Settings > Permissions names 'restricted settings', so a person installing this from a file is never told the step that makes the listener work (dumps: ev/ui-shade.xml, ev/ui-perms.xml)" ;;
esac
case "$UI_LOWER" in
  *"notification access"*) note "the notification panel names Notification access" ;;
  *) fail "neither the notification panel nor Settings > Permissions names Notification access, so the listener can bind and receive nothing while the setup looks complete (dumps: ev/ui-shade.xml, ev/ui-perms.xml)" ;;
esac
fi
RS=$(adb shell appops get "$PKG" ACCESS_RESTRICTED_SETTINGS 2>/dev/null | tr -d '\r')
note "restricted settings app-op before the walk: ${RS:-none}"
case "$RS" in
  *allow*) note "the restricted-settings allowance is already on for this package" ;;
  *)
    # The user's tap in App info sets this app-op. The gate sets the same one and says so, because a gate
    # cannot walk Android's own App info screens reliably; what it can do is refuse to call the state green
    # without reading it back.
    adb shell appops set "$PKG" ACCESS_RESTRICTED_SETTINGS allow >/dev/null 2>&1 || true
    RS=$(adb shell appops get "$PKG" ACCESS_RESTRICTED_SETTINGS 2>/dev/null | tr -d '\r')
    case "$RS" in
      *allow*) note "the gate set the restricted-settings app-op (the user's tap in App info does the same); it reads back as allow" ;;
      *) fail "the restricted-settings app-op could not be turned on (read: ${RS:-none}), so no listener from this package can be enabled at all" ;;
    esac ;;
esac
NL=$(adb shell settings get secure enabled_notification_listeners 2>/dev/null | tr -d '\r')
case "$NL" in
  *OmniNotifications*) note "the listener is enabled in enabled_notification_listeners" ;;
  *)
    adb shell settings put secure enabled_notification_listeners "$PKG/com.aethon.omniverse.OmniNotifications" >/dev/null 2>&1 || true
    sleep 2
    NL=$(adb shell settings get secure enabled_notification_listeners 2>/dev/null | tr -d '\r')
    case "$NL" in
      *OmniNotifications*) note "the gate enabled the listener (the user's tap in Notification access does the same)" ;;
      *) fail "the listener could not be enabled (read: ${NL:-empty})" ;;
    esac ;;
esac
adb shell dumpsys notification --noredact 2>/dev/null | grep -iE "OmniNotifications|listener" | head -10 > ev/listener-dump.txt || true
sed -n 1,10p ev/listener-dump.txt | sed 's/^/  /'
# Receipt, not binding. The shell posts a notification carrying a marker nothing else could have produced,
# and the app has to say it saw it. Its listener currently hands the event to the page and logs no line of
# its own, so this reports NOT MEASURED rather than green until the app names what it received.
MARK="AETHONGATE-$(date +%s)"
adb logcat -c >/dev/null 2>&1 || true
POST=$(adb shell cmd notification post -t "AETHON gate" gate "$MARK" 2>&1 | tr -d '\r')
sleep 4
adb logcat -d > ev/logcat-listener.txt 2>/dev/null || true
if grep -q "$MARK" ev/logcat-listener.txt 2>/dev/null; then
  note "the listener received the gate's own notification: the marker $MARK appears in the log"
else
  unmeasured "nothing in the log says the listener received the notification marked $MARK (post said: ${POST:-nothing}), so the listener is enabled and bound and this gate cannot see a receipt - a bound listener that receives nothing looks exactly like this"
fi
adb shell cmd notification cancel gate >/dev/null 2>&1 || true

fi

echo "=== summary"
echo "  failures: $FAILS, not measured: $UNMEASURED, frames: $(ls ev/*.png 2>/dev/null | wc -l)"
# Contract 16: NOT MEASURED fails the run the same way FAIL does. The block lives in verdict-exit.sh, which
# carries its own fixture - these three lines were copied into each gate script and could not be run without a
# device, which is how a rule with two copies has no proof at all.
. "$(dirname "$0")/verdict-exit.sh"
verdict_exit
