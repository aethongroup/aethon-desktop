#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# Does this app update itself, on a real Android runtime?
#
# One script for every product that ships an in-app updater. It installs the older build, serves the
# newer one and a feed pointing at it, lets the app find the update on its own, drives the system
# installer, and then reads the installed versionCode back from the package manager.
#
# Two rules from Main, 2026-12-09, both learned the hard way:
#   1. The version is read from `adb shell dumpsys package <pkg>`, never from anything the app says.
#      An app that reports its own update succeeded is the app grading its own work.
#   2. There are three outcomes, not two: PASS, FAIL, and COULD-NOT-RUN. A step that could not be
#      attempted - no emulator, no feed served, an installer dialog that never appeared - is
#      COULD-NOT-RUN and it is never a pass. A run list that only shows two states is how a gap
#      reads as green.
#
# Usage (all from the environment):
#   PKG              package name, e.g. com.datum.alhayat
#   INSTALL_APK      the older build to install first
#   UPDATE_APK       the newer build the feed offers
#   FEED_JSON        the feed document to serve (validated before it is served)
#   FEED_PORT        port to serve on, default 8799
#   EXPECT_VCODE     the versionCode the app must carry after updating
#   EXPECT_VNAME     the versionName it must carry (optional)
#   ACTIVITY         launch component (optional; monkey launches the app otherwise)
#   LOGCAT_TAG       logcat tag to read the persistence line from (optional)
#   PERSIST_EXPECT   substrings that line must contain, space separated (optional; default below). The
#                    app's own words, so data: AlHayat logs "kept=0" on a fresh install.
#   PERSISTENCE      "false" to skip the file-survives-the-update check (default: run it)
#   OFFER_PATH       the route to the offer, as label sets separated by '>', tapped in order, for a
#                    product that keeps the offer behind its own menu rather than on the screen the
#                    app opens (optional; default: look on the screen the app opened, no taps)
#   OFFER_LABELS     the words the offer itself is found by, '|' separated (optional; see the default
#                    below). These are the product's words, so they are data, not code.
set -uo pipefail

PKG=${PKG:?PKG is required}
INSTALL_APK=${INSTALL_APK:?INSTALL_APK is required}
UPDATE_APK=${UPDATE_APK:?UPDATE_APK is required}
FEED_JSON=${FEED_JSON:?FEED_JSON is required}
FEED_PORT=${FEED_PORT:-8799}
EXPECT_VCODE=${EXPECT_VCODE:?EXPECT_VCODE is required}
EXPECT_VNAME=${EXPECT_VNAME:-}
ACTIVITY=${ACTIVITY:-}
LOGCAT_TAG=${LOGCAT_TAG:-}
# defaulted-input-ok: the default runs the file-survives-the-update check; only PERSISTENCE=false skips it, so an absent value cannot turn the check off
PERSISTENCE=${PERSISTENCE:-true}
# defaulted-input-ok: this default is the first product's expectation, not a safe value. A new product must set its own PERSIST_EXPECT and must not inherit this one: AlHayat legitimately logs kept=0 on a fresh install, so a caller that inherits readable=true kept=1 fails the persistence check for a reason that has nothing to do with the product, or passes for a product whose storage is actually broken. The default stays because every existing caller was written against it, and the rule that looks for this shape does not see a value expanded into a word list, which is exactly why the reason is written down here.
PERSIST_EXPECT=${PERSIST_EXPECT:-readable=true kept=1}

EV=${EV:-ev}
mkdir -p "$EV"

# Which emulator measured this, beside the verdict it produced. The action that installs it now fails a
# run whose emulator is not the pinned one, and this line is the record of what actually ran: a verdict
# whose evidence does not name its machine is a verdict about nothing in particular.
{
  echo "emulator installed: ${EMULATOR_INSTALLED:-NOT RECORDED BY THE ACTION}"
  echo "emulator pinned:    ${EMULATOR_PINNED:-NOT RECORDED BY THE ACTION}"
  echo "api level:          ${API_LEVEL:-33}"
} > "$EV/emulator.txt"
cat "$EV/emulator.txt"

# Everything this harness reads that it did not itself create is checked here, before any of it is
# used. Run 48316409821 read a focus line from a window that had not appeared yet, and 48313610867
# tapped a coordinate belonging to a screen that was gone; both are the same shape - the harness
# assuming a thing exists. A missing input now says HARNESS: and exits 3, which is neither FAIL nor
# COULD-NOT-RUN, because the product was never reached.
. "$(dirname "$0")/../ci/harness.sh"
need_cmd adb
need_file "$INSTALL_APK" "the older build to install first" "the caller"
need_file "$UPDATE_APK" "the newer build the feed offers" "the caller"
need_file "$FEED_JSON" "the feed document to serve" "the caller"
FAILS=0
COULDNOT=0

# The three states, in one place. Anything that cannot be attempted says so and is counted separately
# from a failure, so the summary can never turn "we did not try" into "it worked".
pass()      { echo "CHECK $1: PASS - $2"; }
fail()      { echo "CHECK $1: FAIL - $2"; FAILS=$((FAILS+1)); }
couldnot()  { echo "CHECK $1: COULD-NOT-RUN - $2"; COULDNOT=$((COULDNOT+1)); }

finish() {
  echo
  echo "self-update proof for $PKG: ${FAILS} failed, ${COULDNOT} could not run"
  if [ "$FAILS" -gt 0 ]; then
    V="FAIL - ${FAILS} check(s) failed for $PKG; see the CHECK lines above"
    echo "VERDICT: $V"
    printf '%s\n' "$V" > "$EV/verdict.txt"
    exit 1
  fi
  if [ "$COULDNOT" -gt 0 ]; then
    V="COULD-NOT-RUN - ${COULDNOT} check(s) for $PKG were never attempted, so this proves nothing about the updater"
    echo "VERDICT: $V"
    printf '%s\n' "$V" > "$EV/verdict.txt"
    exit 3
  fi
  V="PASS - $PKG updated itself to versionCode $EXPECT_VCODE and dumpsys package agrees"
  echo "VERDICT: $V"
  printf '%s\n' "$V" > "$EV/verdict.txt"
  exit 0
}

# 1. The feed is validated before it is served. A feed the app silently ignores looks exactly like
#    "nothing new", so a near miss in this document would be read as a product fault.
validate_feed() {
  python3 - "$FEED_JSON" <<'PY'
import json, re, sys
p = sys.argv[1]
bad = []
try:
    d = json.load(open(p, encoding='utf-8'))
except Exception as e:
    print('the feed is not readable JSON: %s' % e); sys.exit(1)
vc = d.get('versionCode')
if not isinstance(vc, int) or isinstance(vc, bool) or vc <= 0:
    bad.append('versionCode is not a positive integer: %r' % (vc,))
sha = d.get('sha256')
if not isinstance(sha, str) or not re.fullmatch(r'[0-9a-f]{64}', sha):
    bad.append('sha256 is not 64 lowercase hex: %r' % (sha,))
size = d.get('size')
if not isinstance(size, int) or isinstance(size, bool) or size <= 0:
    bad.append('size is not a positive integer: %r' % (size,))
apk = d.get('apk') or ''
if not re.match(r'^http://(127\.0\.0\.1|localhost|10\.0\.2\.2)(:\d+)?/', apk):
    bad.append('apk url is not on 127.0.0.1, localhost or 10.0.2.2: %r' % (apk,))
if bad:
    print('the feed would be ignored by the app, which reads as "no update" rather than as an error:')
    for b in bad:
        print('  ' + b)
    sys.exit(1)
print('feed validated: versionCode %d, %d bytes, %s' % (vc, size, apk))
PY
}

serve() {
  local dir=$1
  ( cd "$dir" && exec python3 -m http.server "$FEED_PORT" --bind 0.0.0.0 ) >"$EV/http.log" 2>&1 &
  SERVER_PID=$!
  for _ in $(seq 1 30); do
    if curl -fsS "http://127.0.0.1:$FEED_PORT/version.json" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}

# The screen, or nothing at all. The device copy is deleted first and the local copy with it, because
# a dump that fails leaves the previous screen in place: run 48316409821 tapped 542 1720, a coordinate
# that belonged to the sheet it had already left, and a stale dump is how a harness drives a screen
# that is not there. A dump that does not arrive is HARNESS, not a product fault, and it is retried
# three times first because the first dump after a window change often lands on a half-drawn frame.
dump_ui() {
  local i
  # The display has to be awake and the keyguard gone before uiautomator can hand out a root: a sleeping
  # display answers "ERROR: null root node returned by UiTestAutomationBridge" while the app underneath is
  # alive, focused and drawn - which is exactly the evidence run 48947356588 produced. The ORION gate sends
  # KEYCODE_WAKEUP before each of its dumps for the same reason; this proof did not, and it is the cheapest
  # of the four candidate causes to rule out. Neither command can hurt a device that is already awake.
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
  for i in 1 2 3; do
    adb shell rm -f /sdcard/ui.xml >/dev/null 2>&1 || true
    # uiautomator's own words are kept, not discarded. A dump that never lands has a reason - "could not
    # get idle state" is an app that never stops drawing, "ERROR: could not get root node" is a window with
    # no accessibility root - and swallowing it left run 48947356588 able to say only that the harness could
    # not see the screen, with no way to tell a product that never painted from a harness that never asked.
    adb shell uiautomator dump /sdcard/ui.xml > "$EV/uiautomator-$i.log" 2>&1 || true
    rm -f /tmp/ui.xml
    adb shell cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null || true
    if [ -s /tmp/ui.xml ] && grep -q '<hierarchy' /tmp/ui.xml 2>/dev/null; then return 0; fi
    sleep 1
  done
  # What the guest thought was on screen when the harness could not read it. A dump that fails while the
  # app holds focus is a harness or renderer problem; a dump that fails while something else holds focus
  # says the app never came up, which is a product fact and would otherwise be reported as the harness's.
  {
    echo "uiautomator, all three attempts:"
    cat "$EV"/uiautomator-*.log 2>/dev/null | sed 's/^/  /'
    echo "mCurrentFocus:      $(adb shell dumpsys window 2>/dev/null | grep -m1 'mCurrentFocus' | tr -d '\r')"
    echo "topResumedActivity: $(adb shell dumpsys activity activities 2>/dev/null | grep -m1 'topResumedActivity' | tr -d '\r')"
    echo "pid of ${PKG:-the package}: $(adb shell pidof "${PKG:-}" 2>/dev/null | tr -d '\r')"
    # Whether the app has a window at all, which is a different question from which window has focus.
    # "No window" is an activity that never came up; "a window that is not focused" is usually the
    # harness reading before the activity resumed, and the two have different owners.
    WIN=$(adb shell dumpsys window windows 2>/dev/null | tr -d '\r')
    echo "windows the app owns: $(printf '%s' "$WIN" | grep -c "Window{[^}]*${PKG:-nomatch}" || true)"
    printf '%s' "$WIN" | grep "Window{[^}]*${PKG:-nomatch}" | head -6 | sed 's/^/  /'
    echo "mFocusedApp:        $(adb shell dumpsys window 2>/dev/null | grep -m1 'mFocusedApp' | tr -d '\r')"
    # The two states that make a null root a harness fact rather than a product one, recorded where the
    # failure is: a sleeping display, a keyguard in front, and a second UiAutomation client holding the
    # connection uiautomator needs. Without these three lines the next reader is back to guessing which of
    # them it was, which is what this file's own evidence block exists to prevent.
    echo "power:              $(adb shell dumpsys power 2>/dev/null | grep -E 'mWakefulness=|Display Power' | tr -d '\r' | tr '\n' ' ')"
    echo "keyguard:           $(adb shell dumpsys window 2>/dev/null | grep -iE 'mKeyguardShowing|mShowingLockscreen|KeyguardController' | head -3 | tr -d '\r' | tr '\n' ' ')"
    echo "accessibility:      $(adb shell dumpsys accessibility 2>/dev/null | grep -iE 'UiAutomation|active connection|Bound services' | head -4 | tr -d '\r' | tr '\n' ' ')"
    echo "resumed activities:"
    adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m3 'ResumedActivity' | sed 's/^/  /' 
    echo "the app's last log lines:"
    adb logcat -d -t 80 2>/dev/null | grep -iE "${PKG:-nomatch}|chromium|AndroidRuntime" | tail -20 | sed 's/^/  /'
  } > "$EV/ui-dump-failure.txt" 2>&1 || true
  harness_missing "the UI dump is empty or is not a hierarchy after 3 tries - the harness could not see the screen it was about to tap, so nothing was tapped (ev/ui-dump-failure.txt has uiautomator's own words, what held focus, and the app's last log lines)"
}

# Taps the first node whose text or content-desc matches one of the labels, case-insensitively.
# Buttons win over plain text, because a dialog often shows the same word twice. With a second argument
# of "clickable", only nodes a person can actually press count: a route step that taps a heading is a
# step that did nothing, and run 48313610867 walked straight past its own retry loop that way.
tap_label() {
  local labels=$1
  local mode=${2:-any}
  dump_ui
  local coords
  coords=$(python3 - "$labels" "$mode" <<'PY'
import re, sys
labels = [w.strip().lower() for w in sys.argv[1].split('|') if w.strip()]
mode = sys.argv[2] if len(sys.argv) > 2 else 'any'
try:
    xml = open('/tmp/ui.xml', encoding='utf-8', errors='ignore').read()
except Exception:
    sys.exit(0)
hits = []
refused = 0
for tag in re.findall(r'<node[^>]*>', xml):
    a = dict(re.findall(r'([\w-]+)="([^"]*)"', tag))
    text = (a.get('text', '') + ' ' + a.get('content-desc', '')).strip().lower()
    if not text or not a.get('bounds'):
        continue
    if any(l == text or l in text for l in labels):
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', a['bounds'])
        if not m:
            continue
        x1, y1, x2, y2 = (int(m.group(i)) for i in (1, 2, 3, 4))
        # A node with no area is not on the screen. uiautomator reports the offscreen rows of a
        # scrollable list as clickable nodes at [0,0][0,0], and tapping one taps the top-left corner
        # of the display. Run 48311976261 did exactly that - "tapped 'Room|غرفة' at 0 0" - entered no
        # room, and the next step could not find the menu. A tap that lands nowhere must not count as
        # a tap, so a zero-area node is skipped rather than sorted to the front.
        if x2 <= x1 or y2 <= y1:
            refused += 1
            continue
        x = (x1 + x2) // 2
        y = (y1 + y2) // 2
        # A thing a user cannot press is not the control, even when its words match: the room list
        # has a "Rooms" heading above the rows, and the heading comes first in the dump. Clickable
        # first, buttons ahead of the other clickables, plain text last.
        clickable = a.get('clickable', '') == 'true'
        if mode == 'clickable' and not clickable:
            continue
        # Only the installer's own windows, when that is what is being driven. The app's sheet carries a
        # "Download and install" button that matches the install labels, and tapping it while the system
        # installer waits behind the app is how a run drove the wrong window for sixty seconds.
        if mode == 'installer':
            pkg = a.get('package', '').lower()
            if 'packageinstaller' not in pkg and 'permissioncontroller' not in pkg:
                continue
        rank = 0 if (clickable and a.get('class', '').endswith('Button')) else (1 if clickable else 2)
        hits.append((rank, x, y))
if not hits:
    # A match that has no area on screen is not a control, and the tap would land on the top-left
    # corner of the display. Say so rather than report "nothing matched": the caller fails the step on
    # this, because a tap that lands nowhere is not a tap and must not read as one.
    if refused:
        print('REFUSED %d' % refused)
    sys.exit(0)
hits.sort()
print('%d %d' % (hits[0][1], hits[0][2]))
PY
)
  if [ -z "$coords" ]; then return 1; fi
  case "$coords" in
    REFUSED*) echo "  refused '$labels': $coords match(es) had no area on screen, so there was nothing to tap"; return 2 ;;
  esac
  if [ "$coords" = "0 0" ]; then echo "  refused '$labels': the only match would tap the top-left corner of the display (0 0)"; return 2; fi
  echo "  tapping '$labels' at $coords"
  adb shell input tap $coords
  return 0
}

installed_vcode() {
  # The number, not every number on the line. dumpsys prints "versionCode=3 minSdk=21 targetSdk=33", and
  # stripping everything but digits turned that into 32133 - a value that is present, plausible and wrong.
  # Run 48314463654 reported "versionCode 32133, expected 3" for an app that had in fact updated to the
  # right build, so the check could not go green for any package whose dumpsys line carries more numbers.
  adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | grep -m1 -o 'versionCode=[0-9]\+' | sed 's/versionCode=//'
}
installed_vname() {
  adb shell dumpsys package "$PKG" 2>/dev/null | grep -m1 versionName | sed 's/.*versionName=//' | tr -d '\r' | head -1
}

# 2. Everything is staged before the app is opened, because the check runs at launch: an app opened
#    before the feed is up records "nothing new" and never asks again in this pass.
SERVEDIR=$(mktemp -d)
cp "$FEED_JSON" "$SERVEDIR/version.json"
# A product's updater asks its own route, not /version.json: CORTEX asks
# <base>/version/cortex/android, so a document served only at the root is a feed the app never reads -
# and an app that reads nothing reports "offline", which looks like the app's fault rather than the
# harness's. FEED_PATH names that route; the document is served at both, so no existing caller changes.
if [ -n "${FEED_PATH:-}" ]; then
  mkdir -p "$SERVEDIR/$(dirname "$FEED_PATH")"
  cp "$FEED_JSON" "$SERVEDIR/$FEED_PATH"
fi
cp "$UPDATE_APK" "$SERVEDIR/$(basename "$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['apk'])" "$FEED_JSON")")"
if validate_feed; then pass "feed-is-one-the-app-can-read" "served from $SERVEDIR"; else fail "feed-is-one-the-app-can-read" "see the four rules above; a feed the app ignores looks like 'no update'"; finish; fi
if serve "$SERVEDIR"; then pass "feed-served" "http://10.0.2.2:$FEED_PORT/version.json"; else couldnot "feed-served" "the local http server never answered on port $FEED_PORT"; finish; fi

# 3. A clean install of the older build, so nothing about the update is confused with a downgrade.
adb uninstall "$PKG" >/dev/null 2>&1 || true
if adb install -r "$INSTALL_APK" >"$EV/install.log" 2>&1; then
  pass "older-build-installs" "$INSTALL_APK"
else
  fail "older-build-installs" "$(tail -3 "$EV/install.log" | tr '\n' ' ')"
  finish
fi
# The unknown-apps screen is part of what this proves: without the grant the system installer refuses
# to show, and that refusal is a real finding rather than a harness problem.
adb shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow >/dev/null 2>&1 || couldnot "unknown-apps-grant" "appops refused to grant REQUEST_INSTALL_PACKAGES"
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true

# 4. Persistence: a file written before the update, read back after it, by the shell rather than by
#    the app. The shell line does not involve the app at all, so together the two reads say the file
#    and the grant survived.
PUSHED_SHA=""
if [ "$PERSISTENCE" = "true" ]; then
  echo "written before the update, read back after it" > /tmp/persist-check.txt
  adb push /tmp/persist-check.txt /sdcard/Download/self-update-check.txt >/dev/null 2>&1 \
    && PUSHED_SHA=$(sha256sum /tmp/persist-check.txt | cut -d' ' -f1) \
    && pass "persistence-file-written" "/sdcard/Download/self-update-check.txt $PUSHED_SHA" \
    || couldnot "persistence-file-written" "adb push to /sdcard/Download failed"
fi

if [ -n "$ACTIVITY" ]; then adb shell am start -n "$ACTIVITY" >/dev/null 2>&1 || adb shell monkey -p "$PKG" 1 >/dev/null 2>&1 || true
else adb shell monkey -p "$PKG" 1 >/dev/null 2>&1 || true; fi
sleep 8

# 5. The app has to offer the update on its own. Nothing here installs the new build by hand.
#
# Some products keep the offer behind their own menu instead of on the screen the app opens, and the
# harness cannot invent that route: a check that only looks at the first screen reports "the app
# offers no update" for an app whose offer is two taps away. OFFER_PATH names the route as data -
# label sets separated by '>', each tapped in order, e.g. "Room|غرفة>menu>App update|تحديث التطبيق".
# A step that never matches is COULD-NOT-RUN, and it says which step and which labels: the app was
# never asked, so a FAIL here would be the harness grading the app on a question it did not put.
# OFFER_LABELS overrides the words the offer is found by, for the same reason.
LABELS=${OFFER_LABELS:-${UPDATE_LABELS:-Update|Update now|تحديث|تحديث الآن|Install|تثبيت}}
if [ -n "${OFFER_PATH:-}" ]; then
  STEPNO=0
  # The steps are read into an array before the loop, not streamed into it: everything the loop calls
  # (adb, python) can drain stdin, and a drained stream silently ends the walk early - the loop then
  # looks like it finished the route when it only did part of it.
  mapfile -t STEPS < <(printf '%s' "$OFFER_PATH" | tr '>' '\n')
  for STEP in "${STEPS[@]}"; do
    [ -n "$STEP" ] || continue
    STEPNO=$((STEPNO+1))
    HIT=0
    REFUSED=0
    for _ in $(seq 1 10); do
      tap_label "$STEP" clickable; rc=$?
      if [ "$rc" -eq 0 ]; then HIT=1; break; fi
      if [ "$rc" -eq 2 ]; then REFUSED=1; break; fi
      sleep 2
    done
    if [ "$REFUSED" -eq 1 ]; then
      dump_ui; cp /tmp/ui.xml "$EV/ui-no-offer-path.xml" 2>/dev/null || true
      fail "offer-path-step-$STEPNO" "'$STEP' matched only nodes with no area on screen, and the step refused to tap the corner of the display: a tap that lands nowhere is not a tap"
      finish
    fi
    if [ "$HIT" -ne 1 ]; then
      dump_ui; cp /tmp/ui.xml "$EV/ui-no-offer-path.xml" 2>/dev/null || true
      couldnot "offer-path-step-$STEPNO" "no control matching '$STEP' appeared within 20 s, so the harness could not walk to the offer and the app was never asked; this is the configured OFFER_PATH, not a verdict on the app"
      finish
    fi
    pass "offer-path-step-$STEPNO" "tapped '$STEP'"
    sleep 2
  done
fi
FOUND=0
REFUSED=0
for _ in $(seq 1 30); do
  tap_label "$LABELS"; rc=$?
  if [ "$rc" -eq 0 ]; then FOUND=1; break; fi
  if [ "$rc" -eq 2 ]; then REFUSED=1; break; fi
  sleep 3
done
if [ "$FOUND" -eq 1 ]; then
  if [ -n "${OFFER_PATH:-}" ]; then
    pass "app-offers-the-update" "a control matching '$LABELS' was on screen after the configured route ($OFFER_PATH) and no harness install"
  else
    pass "app-offers-the-update" "a control matching '$LABELS' was on screen without any help from the harness"
  fi
else
  if [ "$REFUSED" -eq 1 ]; then
    dump_ui; cp /tmp/ui.xml "$EV/ui-no-prompt.xml" 2>/dev/null || true
    adb logcat -d > "$EV/logcat-no-prompt.txt" 2>/dev/null || true
    fail "app-offers-the-update" "'$LABELS' matched only nodes with no area on screen, so the step refused to tap the corner of the display rather than record a tap that landed nowhere; ui-no-prompt.xml is in the evidence"
    finish
  fi
  dump_ui; cp /tmp/ui.xml "$EV/ui-no-prompt.xml" 2>/dev/null || true
  adb logcat -d > "$EV/logcat-no-prompt.txt" 2>/dev/null || true
  fail "app-offers-the-update" "no control matching '$LABELS' appeared in 90 s on the screen the app opened; ui-no-prompt.xml and logcat-no-prompt.txt are in the evidence - if this product keeps the offer behind a menu, set offer_path instead of reading this as a product fault"
  finish
fi
sleep 4

# 6. The system installer, then the update. Its dialog is the one place a user could refuse, so it has
#    to be driven the way a user drives it.
#
#    Wait for it. Run 48316409821 checked four seconds after the offer was tapped and found the app
#    still in front, then spent sixty seconds tapping the app's own "Download and install" button - the
#    installer arrived at 13:51:35, ten seconds after the tap, by which time the loop had been tapping
#    the app for six seconds and never looked at the installer again. A download, a hash check and an
#    install intent do not fit in four seconds, and the harness has to wait for the thing it is about to
#    drive rather than assume it.
FRONT=""
INSTALLER_UP=0
for _ in $(seq 1 40); do
  FRONT=$(adb shell dumpsys window 2>/dev/null | grep -i mCurrentFocus | head -1 || true)
  case "$FRONT" in
    *ackageinstaller*|*PermissionController*) INSTALLER_UP=1; break ;;
  esac
  sleep 3
done
if [ "$INSTALLER_UP" -eq 1 ]; then pass "system-installer-in-front" "$FRONT"
else couldnot "system-installer-in-front" "focus was '$FRONT' after 120 s, not the installer; the update may have been refused or the dialog is drawn differently"; fi
INSTALL_LABELS=${INSTALL_LABELS:-Update|Install|تحديث|تثبيت|OK}
# Only the installer's own windows are tapped. Without that, the app's "Download and install" button
# matches "install" and the harness drives the app while the installer waits behind it.
if [ "$INSTALLER_UP" -eq 1 ]; then
  for _ in $(seq 1 20); do
    tap_label "$INSTALL_LABELS" installer; rc=$?
    if [ "$rc" -eq 0 ]; then break; fi
    if [ "$rc" -eq 2 ]; then echo "  refused '$INSTALL_LABELS': matched only nodes with no area on screen, so the installer dialog was never tapped"; break; fi
    sleep 3
  done
fi

# 7. The verdict, from the package manager and nowhere else.
GOT=""
for _ in $(seq 1 40); do
  GOT=$(installed_vcode)
  if [ -n "$GOT" ] && [ "$GOT" -eq "$EXPECT_VCODE" ] 2>/dev/null; then break; fi
  sleep 3
done
GOTV=$(installed_vname)
if [ -z "$GOT" ]; then
  couldnot "versioncode-after-update" "dumpsys package $PKG returned no versionCode at all, so nothing was read"
elif [ "$GOT" -eq "$EXPECT_VCODE" ] 2>/dev/null; then
  pass "versioncode-after-update" "dumpsys package $PKG says versionCode $GOT"
else
  fail "versioncode-after-update" "dumpsys package $PKG says versionCode $GOT, expected $EXPECT_VCODE"
fi
if [ -n "$EXPECT_VNAME" ]; then
  if [ "$GOTV" = "$EXPECT_VNAME" ]; then pass "versionname-after-update" "versionName $GOTV"
  else fail "versionname-after-update" "versionName is '$GOTV', expected '$EXPECT_VNAME'"; fi
else
  couldnot "versionname-after-update" "EXPECT_VNAME is not set, so the versionName the update must carry was never asserted"
fi

# 8. The app came back, and the file survived it.
sleep 5
adb shell am start -n "${ACTIVITY:-}" >/dev/null 2>&1 || adb shell monkey -p "$PKG" 1 >/dev/null 2>&1 || true
if [ -n "$PUSHED_SHA" ]; then
  AFTER=$(adb shell sha256sum /sdcard/Download/self-update-check.txt 2>/dev/null | cut -d' ' -f1 | tr -d '\r')
  if [ "$AFTER" = "$PUSHED_SHA" ]; then pass "persistence-file-survived" "sha256 $AFTER, read by the shell, not by the app"
  else fail "persistence-file-survived" "sha256 is '$AFTER', was '$PUSHED_SHA'"; fi
fi
if [ -n "$LOGCAT_TAG" ]; then
  LINE=$(adb logcat -d -s "$LOGCAT_TAG" 2>/dev/null | tail -5 | tr '\n' ' ')
  # What the app is expected to have logged is the product's own words, so it is data like the offer
  # labels. PERSIST_EXPECT carries the substrings that must all appear, space separated. The default is
  # the line the first product wrote. AlHayat logs "kept=0" on a fresh install because it has nothing to
  # keep, and that is the assertion for these fixtures: an unreadable data directory logs a different
  # line, so "kept=0" is a statement that the check ran and its storage answered, not that nothing was
  # checked.
  MISSING=""
  for want in $PERSIST_EXPECT; do
    case "$LINE" in *"$want"*) ;; *) MISSING="$MISSING $want" ;; esac
  done
  if [ -z "$LINE" ]; then couldnot "persistence-grant" "the app logged nothing under tag $LOGCAT_TAG"
  elif [ -z "$MISSING" ]; then pass "persistence-grant" "$LINE"
  else fail "persistence-grant" "$LINE (missing:$MISSING)"; fi
else
  couldnot "persistence-grant" "LOGCAT_TAG is not set, so the app's own persistence line was never read"
fi

adb logcat -d > "$EV/logcat.txt" 2>/dev/null || true
[ -n "${SERVER_PID:-}" ] && kill "$SERVER_PID" 2>/dev/null
finish
