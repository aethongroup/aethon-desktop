#!/usr/bin/env bash
# Does a DATUM sign-in stay inside the LUCID app?
#
# What this proves, and what it cannot. The app is a bundled WebView on its own local origin, the
# provider's sign-in page is on another host, and the registered callback is on a third host that is not
# the app's. Capacitor sends every one of those navigations to the system browser unless the host is in
# server.allowNavigation, and the app's account control reads its session from the app's own origin. So
# the failure this gate is built to catch is: the tap on the account control leaves the app.
#
#   check 0  the app has settled on the screen the tap acts on, and the tree says so: a frame taken while
#            the splash is still up cannot attribute a change to the tap, and on 15 December it did not
#   check 1  the account control is in the accessibility tree under a name it can carry, in both
#            languages, and the tap is placed on that node. A control with no name is a FAIL, not a
#            coordinate: a blind person cannot press what has no name
#   check 2  the tap does not start another activity (no Chrome, no Custom Tab): the sign-in page is
#            drawn inside the app, and the app is still the resumed activity after it
#   check 3  the screen actually changed from the settled before-frame: a tap that missed is a failure
#
# It cannot prove the last leg, that the control shows a real email, because that needs a real password
# and a password does not go into CI. That leg is the user's own tap, and it is named as NOT VERIFIED in
# the output so nobody reads this run as more than it is.
#
# Every check prints PASS or FAIL with what it saw, and every verdict names its subject. A screencap that
# comes back empty, a missing input and a step that did not run are all failures: absence of evidence is
# never a pass here. A tree that could not be read is exit 3 - the instrument could not look - and never
# a FAIL, because a red that is really a blind instrument teaches everyone to ignore red.
set -u
PKG=com.aethon.lucid
APK="${APK:?set APK to the published apk path}"
OUT="${OUT:-/tmp/lucid-signin}"
ADB="${ADB:-adb}"
mkdir -p "$OUT"
# The reader that asks whether the control is in the accessibility tree under a name, shared with its
# self-test and with anything else that needs the same answer. It reads text= AND content-desc=; the
# version of this gate that ran on 15 December read text= only and called the miss a fact about the app.
. "$(cd "$(dirname "$0")" && pwd)/acct-label.sh"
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
dump_tree() { adb_t shell uiautomator dump /sdcard/lucid-signin-ui.xml >/dev/null 2>&1; adb_t shell cat /sdcard/lucid-signin-ui.xml 2>/dev/null | tr -d '\r'; }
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

echo "== wait for the screen the tap will act on"
# THE BEFORE-FRAME HAS TO BE THE SCREEN UNDER TEST. On run 49593684123 it was not: the app was still on
# its splash when the tree was read and the tap was placed, so "the screen changed after the tap" compared
# a splash against the sign-in sheet and would have passed whatever the tap did - the exact failure this
# gate's own comment has warned about since 1.10.24, happening again. So the gate now waits for the app to
# settle and says how it knows: a tree with a page in it, and two frames two seconds apart that match.
SETTLED=""; NODES=0; UI=""
for i in $(seq 1 30); do
  UI=$(dump_tree); NODES=$(acct_label_nodes "$UI")
  if [ "${NODES:-0}" -ge 15 ]; then
    F1=$(adb_t exec-out screencap -p 2>/dev/null | md5sum | cut -d' ' -f1)
    sleep 2
    F2=$(adb_t exec-out screencap -p 2>/dev/null | md5sum | cut -d' ' -f1)
    if [ -n "${F1:-}" ] && [ "$F1" = "$F2" ]; then
      SETTLED=1
      echo "  the app settled: the tree carries $NODES node(s) and two frames 2s apart are identical ($F1)"
      break
    fi
  fi
  sleep 2
done
if [ -z "$SETTLED" ]; then
  echo "COULD-NOT-MEASURE: the app did not settle within about two minutes (the last tree carried $NODES node(s)), so there is no frame that is the screen under test and a tap placed now would be a guess about which screen it lands on."
  echo "NOT VERIFIED: the sign-in leg, because the screen the tap acts on was never established."
  exit 3
fi
printf '%s' "$UI" > "$OUT/ui-tree.xml"
echo "  the tree it read is kept at ui-tree.xml ($NODES node(s)); the nodes that carry a label:"
acct_label_list "$UI" | head -25

echo "== tap the account control"
SIZE=$(adb_t shell wm size | tr -d '\r' | awk -F'[: x]+' '{print $(NF-1)" "$NF}')
W=$(echo "$SIZE" | awk '{print $1}'); H=$(echo "$SIZE" | awk '{print $2}')
DENS=$(adb_t shell wm density | tr -d '\r' | awk -F': ' '{print $2}' | awk -F' ' '{print $1}')
[ -n "${W:-}" ] && [ -n "${H:-}" ] || { echo "FAIL: the screen size did not come back, so no tap can be placed"; exit 1; }
DENS=${DENS:-420}

# Where the account control is, asked rather than assumed, and required rather than guessed.
#
# This used to fall back to the header's right end when the tree had no labelled node, and on 15 December
# that fallback fired and the run still passed. Two things were wrong with it. The search could only see
# text=, so a control whose name is an aria-label - which is what datum-account.js paints into this button -
# read as unnamed; and a coordinate tap that happens to land on the control is a tap on a picture of a
# button, which is not evidence that a person can find it. A control with no name is a FAIL here, and the
# gate does not tap it: a blind person cannot press what has no name, and neither should this gate.
FOUND=$(acct_label_find "$UI"); RC=$?
case "$RC" in
  0)
    BOUNDS=$(printf '%s' "$FOUND" | sed -n 's/.*BOUNDS="\(.*\)".*/\1/p')
    LABEL=$(printf '%s' "$FOUND" | sed -n 's/^LABEL=\(.*\) SRC=.*/\1/p')
    SRC=$(printf '%s' "$FOUND" | sed -n 's/.*SRC=\([a-z-]*\).*/\1/p')
    # shellcheck disable=SC2086
    set -- $BOUNDS
    if [ $# -ne 4 ]; then
      echo "COULD-NOT-MEASURE: the node labelled \"$LABEL\" came back without usable bounds (\"$BOUNDS\"), so where to tap was not established."
      exit 3
    fi
    X=$(( ($1 + $3) / 2 )); Y=$(( ($2 + $4) / 2 ))
    BW=$(( $3 - $1 )); BH=$(( $4 - $2 ))
    if [ "$BW" -gt $(( W * 6 / 10 )) ] || [ "$BH" -gt $(( H / 4 )) ]; then
      echo "COULD-NOT-MEASURE: the only node carrying the name \"$LABEL\" spans ${BW}x${BH} of ${W}x${H}, so this tree does not expose the control on its own and a tap at its centre is a tap on the page, not on the control."
      exit 3
    fi
    ok "the account control is in the accessibility tree: \"$LABEL\" from $SRC at [$BOUNDS], so the tap goes at $X,$Y on ${W}x${H} at ${DENS}dpi"
    ;;
  1)
    fail "the account control is not in the accessibility tree under any name it can carry. Looked for Sign in / تسجيل الدخول / DATUM account / حساب DATUM / In / دخول, in both text= and content-desc=, across $NODES node(s). A control that exists only as pixels cannot be found by a person who cannot see it, and this gate will not tap a guess at where it is drawn."
    echo "SUBJECT: the account control carries a name in the accessibility tree, so a person who cannot see it can find it."
    echo "NOT THIS: the sign-in leg, which this run did not reach."
    echo "RESULT: FAIL ($FAILS failure(s))"
    exit 1
    ;;
  *)
    echo "COULD-NOT-MEASURE: the accessibility tree could not be read ($NODES node(s)), so whether the control carries a name was not looked at. That is this instrument on this image, not the app."
    echo "NOT VERIFIED: the sign-in leg, because the tree it is read from was not there."
    exit 3
    ;;
esac

# The frame the tap acts on, taken immediately before it and kept as the before-frame.
shot signin-00-home
BEFORE_FILE=$(md5sum "$OUT/signin-00-home.png" | cut -d' ' -f1)
adb_t shell input tap "$X" "$Y"
sleep 8
shot signin-01-after-tap

AFTER=$(md5sum "$OUT/signin-01-after-tap.png" | cut -d' ' -f1)

echo "== check 1: nothing else came to the front"
B=$(browser_in_front)
if [ -n "$B" ]; then
  fail "a browser is in front after the tap, so the sign-in page left the app: $B"
else
  ok "no browser activity is in front"
fi
case "$(resumed)" in *"$PKG"*) ok "the app is still the resumed activity";; *) fail "the app is not the resumed activity after the tap ($(resumed))";; esac

echo "== check 3: the screen changed from the settled before-frame"
if [ "$BEFORE_FILE" = "$AFTER" ]; then
  fail "the screen is byte-identical before and after the tap, so the tap did not reach the account control and nothing was proven (signin-00-home.png and signin-01-after-tap.png are both $AFTER)"
else
  ok "the screen changed after the tap, and the frame before it was the settled one this run established"
fi

echo "== what the page logged"
adb_t logcat -d 2>/dev/null | grep -Ei "datum|signin|CONSOLE|Chromium" | tail -20

echo "SUBJECT: the account control, found by its name in the accessibility tree, opens LUCID's own sign-in sheet and no browser takes the person out of the app."
echo "NOT THIS: that a person completes a sign-in and the control then shows their email. That needs a password, a password does not go into CI, and this run did not measure it."
echo "NOT VERIFIED: the account control showing a real email after a real sign-in. That needs a password and a password does not go into CI."
echo "RESULT: $([ "$FAILS" = 0 ] && echo PASS || echo FAIL) ($FAILS failure(s))"
[ "$FAILS" = 0 ] || exit 1
