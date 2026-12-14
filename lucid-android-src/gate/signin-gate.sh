#!/usr/bin/env bash
# Does a DATUM sign-in stay inside the LUCID app?
#
# What this proves, and what it cannot. The app is a bundled WebView on its own local origin, the
# provider's sign-in page is on another host, and the registered callback is on a third host that is not
# the app's. Capacitor sends every one of those navigations to the system browser unless the host is in
# server.allowNavigation, and the app's account control reads its session from the app's own origin. So
# the failure this gate is built to catch is: the tap on "Se connecter" leaves the app.
#
#   check 1  the tap does not start another activity (no Chrome, no Custom Tab): the sign-in page is
#            drawn inside the app, and the app is still the resumed activity after it
#   check 2  the screen actually changed: a tap that missed is a failure, not a pass
#
# It cannot prove the last leg, that the control shows a real email, because that needs a real password
# and a password does not go into CI. That leg is the user's own tap, and it is named as NOT VERIFIED in
# the output so nobody reads this run as more than it is.
#
# Every check prints PASS or FAIL with what it saw. A screencap that comes back empty, a missing input
# and a step that did not run are all failures: absence of evidence is never a pass here.
set -u
PKG=com.aethon.lucid
APK="${APK:?set APK to the published apk path}"
OUT="${OUT:-/tmp/lucid-signin}"
ADB="${ADB:-adb}"
mkdir -p "$OUT"
# Everything this gate says, kept in a file as well as printed. On 14 December it failed twice for 1.10.48 and
# left nothing to read: the emulator action does not surface the inner script's stdout in the job log, and the
# evidence artifact was empty because no screenshot had been taken yet. A gate that cannot say why it failed is
# the same defect as a gate that cannot fail - so the log starts before the first command that can go wrong.
exec > >(tee -a "$OUT/gate.log") 2>&1
FAILS=0
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
ok() { echo "PASS: $*"; }
adb_t() { timeout 90 "$ADB" "$@"; }
shot() {
  local sz
  adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null
  sz=$(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0)
  echo "  shot $1.png ($sz bytes)"
  if [ "$sz" -lt 1000 ]; then fail "the screencap for $1 came back empty ($sz bytes), so there is no photograph of that step"; fi
}
resumed() { adb_t shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity|topResumedActivity" | head -2 | tr -d '\r'; }
focused() { adb_t shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'; }
# A browser started by this tap is the failure this gate exists for. Checked as an activity that is
# resumed or visible, not as a package that merely exists.
browser_in_front() {
  adb_t shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity|topResumedActivity" \
    | grep -Ei "chrome|browser|webview_shell|customtabs" | tr -d '\r'
}

echo "== install"
adb_t install -r "$APK" >/dev/null 2>&1 || { echo "FAIL: the apk did not install"; exit 1; }
adb_t shell pm list packages | grep -q "$PKG" || { echo "FAIL: $PKG is not installed after install"; exit 1; }

echo "== launch"
adb_t shell am force-stop "$PKG"
adb_t shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || { echo "FAIL: the app did not start"; exit 1; }
for i in $(seq 1 20); do
  case "$(focused)" in *"$PKG"*) break;; esac
  sleep 2
done
sleep 8
# The notification sheet 1.10.47 asks for on first launch sits over the app, and on 1.10.48 it was the only
# thing this gate failed: "the app is not in front after launch (mCurrentFocus=...GrantPermissionsActivity...)"
# while check 1 and check 2 both passed. So it is answered here - and the answer is proved, because a tap that
# does not land is not evidence about the app. FERRY's lane learned that on DocumentsUI the same night: a
# synthetic click opened nothing while a drag on the same surface did.
if printf '%s' "$(focused)" | grep -q 'GrantPermissionsActivity'; then
  shot signin-00b-permission-sheet
  adb_t shell uiautomator dump /sdcard/lucid-perm.xml >/dev/null 2>&1
  PERM=$(adb_t shell cat /sdcard/lucid-perm.xml 2>/dev/null)
  BOUNDS=$(printf '%s' "$PERM" | tr '>' '\n' | grep -iE 'text="(Allow|While using the app)"' | head -1 \
            | grep -oE 'bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '[0-9]+' | tr '\n' ' ')
  if [ -z "$BOUNDS" ]; then
    fail "the notification sheet is in front and its Allow button was not in the tree, so the sheet could not be answered (focused: $(focused))"
  else
    set -- $BOUNDS
    PX=$(( ($1 + $3) / 2 )); PY=$(( ($2 + $4) / 2 ))
    adb_t shell input tap "$PX" "$PY"
    sleep 3
    case "$(focused)" in
      *GrantPermissionsActivity*)
        echo "COULD-NOT-MEASURE: the notification sheet was tapped at $PX,$PY and it is still in front, so no tap reaches it on this image and the sign-in rows below say nothing about the app"
        shot signin-00c-permission-still-there
        echo "NOT VERIFIED: the sign-in leg, because a system sheet this gate cannot dismiss is in the way"
        exit 3 ;;
      *) ok "the notification sheet was answered and the app is in front again" ;;
    esac
  fi
fi
case "$(focused)" in *"$PKG"*) ok "the app is in front after launch";; *) fail "the app is not in front after launch ($(focused))";; esac
shot signin-00-home

echo "== tap the account control"
SIZE=$(adb_t shell wm size | tr -d '\r' | awk -F'[: x]+' '{print $(NF-1)" "$NF}')
W=$(echo "$SIZE" | awk '{print $1}'); H=$(echo "$SIZE" | awk '{print $2}')
DENS=$(adb_t shell wm density | tr -d '\r' | awk -F': ' '{print $2}' | awk -F' ' '{print $1}')
[ -n "${W:-}" ] && [ -n "${H:-}" ] || { echo "FAIL: the screen size did not come back, so no tap can be placed"; exit 1; }
DENS=${DENS:-420}
# Where the account control is, asked rather than assumed.
#
# This used to be a fixed 88% across and 40dp down, from the belief that the header sits just under the
# status bar. On the 1.10.24 build the header is drawn lower than that: the tap landed in empty space
# above it, the screen did not change, and the gate said so. Earlier runs had reported PASS on the same
# tap, because the first screenshot was still the splash and the second caught the home screen - the
# screen changed for a reason that had nothing to do with the tap. A coordinate that misses is a gate
# that measures nothing, so the control is looked up in the accessibility tree, by its text, and the
# fixed point is only a fallback that names itself in the output.
CONTROL=""
UI=$(adb_t shell uiautomator dump /sdcard/lucid-signin-ui.xml >/dev/null 2>&1; adb_t shell cat /sdcard/lucid-signin-ui.xml 2>/dev/null | tr -d '\r')
if [ -n "$UI" ]; then
  # Every node with a label, with its bounds; the first one whose label is the account control wins.
  CONTROL=$(printf '%s' "$UI" | grep -o '<node[^>]*>' | grep -Ei 'text="[^"]*(sign in|sign-in|account|profile|تسجيل الدخول|الحساب)' | head -1)
fi
if [ -n "$CONTROL" ]; then
  BOUNDS=$(printf '%s' "$CONTROL" | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')
  LABEL=$(printf '%s' "$CONTROL" | sed -n 's/.*text="\([^"]*\)".*/\1/p')
  if [ -n "$BOUNDS" ]; then
    X=$(( ( $(echo "$BOUNDS" | awk '{print $1}') + $(echo "$BOUNDS" | awk '{print $3}') ) / 2 ))
    Y=$(( ( $(echo "$BOUNDS" | cut -d' ' -f2) + $(echo "$BOUNDS" | cut -d' ' -f4) ) / 2 ))
    echo "  the account control is the node labelled \"$LABEL\" at $BOUNDS, so the tap goes at $X,$Y on ${W}x${H} at ${DENS}dpi"
  else
    CONTROL=""
  fi
fi
if [ -z "$CONTROL" ]; then
  # No labelled node: the app is a WebView and its accessibility tree is not always exposed on this image.
  # The fallback is the header's right end at 90dp, which is where the control is drawn on the current
  # layout, and it says so, so a green from this path is read as the guess it is.
  X=$(( W * 79 / 100 ))
  Y=$(( DENS * 90 / 160 ))
  echo "  NOT FOUND IN THE ACCESSIBILITY TREE: falling back to the header's right end at 90dp and tapping $X,$Y on ${W}x${H} at ${DENS}dpi"
fi
BEFORE=$(adb_t exec-out screencap -p 2>/dev/null | md5sum | cut -d' ' -f1)
adb_t shell input tap "$X" "$Y"
sleep 8
shot signin-01-after-tap

AFTER=$(md5sum "$OUT/signin-01-after-tap.png" | cut -d' ' -f1)
BEFORE_FILE=$(md5sum "$OUT/signin-00-home.png" | cut -d' ' -f1)

echo "== check 1: nothing else came to the front"
B=$(browser_in_front)
if [ -n "$B" ]; then
  fail "a browser is in front after the tap, so the sign-in page left the app: $B"
else
  ok "no browser activity is in front"
fi
case "$(resumed)" in *"$PKG"*) ok "the app is still the resumed activity";; *) fail "the app is not the resumed activity after the tap ($(resumed))";; esac

echo "== check 2: the screen changed"
if [ "$BEFORE_FILE" = "$AFTER" ]; then
  fail "the screen is byte-identical before and after the tap, so the tap did not reach the account control and nothing was proven (signin-00-home.png and signin-01-after-tap.png are both $AFTER)"
else
  ok "the screen changed after the tap"
fi

echo "== what the page logged"
adb_t logcat -d 2>/dev/null | grep -Ei "datum|signin|CONSOLE|Chromium" | tail -20

echo "NOT VERIFIED: the account control showing a real email after a real sign-in. That needs a password and a password does not go into CI."
echo "RESULT: $([ "$FAILS" = 0 ] && echo PASS || echo FAIL) ($FAILS failure(s))"
[ "$FAILS" = 0 ] || exit 1
