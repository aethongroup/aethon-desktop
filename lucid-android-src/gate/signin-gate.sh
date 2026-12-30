#!/usr/bin/env bash
# Does a DATUM sign-in stay inside the LUCID app?
#
# What this proves, and what it cannot. The app is a bundled WebView on its own local origin, the
# provider's sign-in page is on another host, and the registered callback is on a third host that is not
# the app's. Capacitor sends every one of those navigations to the system browser unless the host is in
# server.allowNavigation, and the app's account control reads its session from the app's own origin. So
# the failure this gate is built to catch is: the tap on the account control leaves the app.
#
#   check 0  the app has settled on the screen the tap acts on, and the tree says so: the account control
#            is in it and its bounds are the same on two reads 2s apart. A splash carries no control, so
#            it never settles; a screen that animates does, which is what it should have been all along
#   check 1  the account control is in the accessibility tree under a name it can carry, in both
#            languages, and the tap is placed on that node. A control with no name is a FAIL, not a
#            coordinate: a blind person cannot press what has no name
#   check 2  the tap does not start another activity (no Chrome, no Custom Tab): the sign-in page is
#            drawn inside the app, and the app is still the resumed activity after it
#   check 3  the labelled nodes actually changed from the settled before-frame: a tap that missed is a
#            failure. The tree, not the pixels - an animated screen's pixels always change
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
# The self-test runs the settle rule on fixture trees and needs no device and no APK; everything else
# refuses to run without one, because a gate with no subject has nothing to say.
if [ "${1:-}" = "--self-test" ]; then APK="${APK:-self-test}"; else APK="${APK:?set APK to the published apk path}"; fi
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

settle_walk() {  # settle_walk <previous dump> <current dump>: prints the settled bounds, 0 when it settled
  local prev=$1 cur=$2 n b
  n=$(acct_label_nodes "$cur")
  [ "${n:-0}" -ge 15 ] || return 1
  b=$(acct_label_find "$cur" | sed -n 's/.*BOUNDS="\([^"]*\)".*/\1/p')
  [ -n "$b" ] || return 1
  local pb
  pb=$(acct_label_find "$prev" 2>/dev/null | sed -n 's/.*BOUNDS="\([^"]*\)".*/\1/p')
  [ "$b" = "$pb" ] || return 1
  printf '%s' "$b"
  return 0
}
self_test_settle() {
  local fails=0 node='<node text="" content-desc="" bounds="[0,0][10,10]"/>'
  local splash="<hierarchy>$(for k in 1 2 3 4 5; do printf '%s' "$node"; done)</hierarchy>"
  local home_a="<hierarchy>$(for k in $(seq 1 14); do printf '%s' "$node"; done)<node text=\"Sign in\" content-desc=\"\" bounds=\"[779,189][931,283]\"/>$(for k in $(seq 1 6); do printf '%s' "$node"; done)</hierarchy>"
  local home_b="<hierarchy>$(for k in $(seq 1 14); do printf '%s' "$node"; done)<node text=\"Sign in\" content-desc=\"\" bounds=\"[700,150][900,250]\"/>$(for k in $(seq 1 6); do printf '%s' "$node"; done)</hierarchy>"
  local aria="<hierarchy>$(for k in $(seq 1 20); do printf '%s' "$node"; done)<node text=\"\" content-desc=\"Sign in\" bounds=\"[816,168][1024,256]\"/>$(for k in $(seq 1 4); do printf '%s' "$node"; done)</hierarchy>"
  local thin="<hierarchy>$(for k in $(seq 1 5); do printf '%s' "$node"; done)<node text=\"Sign in\" content-desc=\"\" bounds=\"[779,189][931,283]\"/></hierarchy>"
  local out
  out=$(settle_walk "$splash" "$splash")
  [ -z "$out" ] && echo "PASS self-test: a splash screen never settles, because it carries no account control" \
    || { echo "SELF-TEST FAIL: a splash screen settled at [$out]"; fails=$((fails+1)); }
  out=$(settle_walk "$home_a" "$home_a")
  [ -n "$out" ] && echo "PASS self-test: an animating home screen settles on a control that holds still ($out)" \
    || { echo "SELF-TEST FAIL: a home screen with a stable control did not settle"; fails=$((fails+1)); }
  out=$(settle_walk "$home_a" "$home_b")
  [ -z "$out" ] && echo "PASS self-test: a control that moved between the two reads has not settled" \
    || { echo "SELF-TEST FAIL: a moving control settled at [$out]"; fails=$((fails+1)); }
  out=$(settle_walk "$aria" "$aria")
  [ -n "$out" ] && echo "PASS self-test: a control named by its aria-label settles (content-desc, not text)" \
    || { echo "SELF-TEST FAIL: a control carrying only content-desc did not settle"; fails=$((fails+1)); }
  out=$(settle_walk "$thin" "$thin")
  [ -z "$out" ] && echo "PASS self-test: a tree too thin to be a page does not settle, control or not" \
    || { echo "SELF-TEST FAIL: a five-node tree settled at [$out]"; fails=$((fails+1)); }
  [ $fails -gt 0 ] && { echo "SELF-TEST FAIL: $fails case(s)"; return 1; }
  echo "selftest: 5/5 case(s) behaved"
  return 0
}
if [ "${1:-}" = "--self-test" ]; then
  self_test_settle || exit $?
  # The frame reader's own cases, in both directions: identical frames are 0 percent, a sheet over the
  # screen is above the threshold, a spinner is below it, and a file that is not a screencap is refused.
  python3 "$(cd "$(dirname "$0")" && pwd)/raw-frame-diff.py" --self-test || exit $?
  exit 0
fi

echo "== install"
adb_t install -r "$APK" >/dev/null 2>&1 || { echo "FAIL: the apk did not install"; exit 1; }
adb_t shell pm list packages | grep -q "$PKG" || { echo "FAIL: $PKG is not installed after install"; exit 1; }

echo "== launch"
adb_t shell am force-stop "$PKG"
# A START THE SYSTEM REFUSED IS NOT THE APP FAILING TO START. Until 2026-12-23 this line was
#   am start ... >/dev/null 2>&1 || { echo "FAIL: the app did not start"; exit 1; }
# so a guest still booting its activity manager - which answers "Too early to start activity" - was reported
# as a failure of the build, and the gate then measured nothing at all. The wait, the retry and the app-in-front
# requirement now live in gate-common/launch-app.sh, which every gate in the fleet is adopting.
# SOURCED BY THE SCRIPT'S OWN LOCATION, NOT THE CALLER'S DIRECTORY. With a bare relative path this line
# resolved against the working directory, so a gate started from anywhere but the repo root silently had no
# aethon_launch - and the branch that follows then read "command not found" as "the app did not come up".
_gate_dir=$(cd "$(dirname "$0")" && pwd)
. "$_gate_dir/../../gate-common/launch-app.sh" 2>/dev/null || true
command -v aethon_launch >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gate-common/launch-app.sh could not be sourced from $_gate_dir/../../gate-common, so no launch could be made and nothing was measured about this build."; exit 3; }
aethon_wait_for_boot 180 || { echo "COULD-NOT-RUN: the guest never finished booting (sys.boot_completed was not 1 after 180s), so no launch could be started on it and nothing about this build was measured."; exit 3; }
aethon_launch "$PKG" "$PKG/.MainActivity" "$OUT/launch.txt"
case $? in
  0) ;;
  2) echo "COULD-NOT-RUN: the system refused every start with \"Too early to start activity\", so no launch ever reached $PKG and nothing about this build was measured. This is the emulator, not the app."; exit 3 ;;
  *) echo "FAIL: the app did not come to the front in three launches (the launches' own words are in $OUT/launch.txt)"; exit 1 ;;
esac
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
# gate's own comment has warned about since 1.10.24, happening again.
#
# IT USED TO ASK FOR TWO IDENTICAL SCREENCAPS, and on 2026-12-18 that wall stopped the gate on every LUCID
# cut: run 50228333748 read "the app did not settle within about two minutes (the last tree carried 58
# node(s))" while the artifact's own photograph showed the home screen drawn whole, Sign in button and all.
# LUCID's home animates - the orb, the online dot - so two frames are never identical and no real screen
# could ever satisfy that condition. A gate whose condition no real screen can satisfy is not a strict
# gate, it is a wall, and it cost 1.10.72 as well: that tag has no release because this gate could not
# pass for it either.
#
# So what settles now is the control the tap acts on: it is in the tree, and its bounds are the same on
# two reads two seconds apart. That is stricter where it matters - a splash carries no control at all, so
# the failure above still refuses - and it no longer asks a screen to stop moving. The frames are still
# taken and still printed, as evidence, and this gate says plainly that they differ on a screen that
# animates rather than pretending that is a problem.

SETTLED=""; NODES=0; UI=""; PREV_UI=""; SB=""
for i in $(seq 1 30); do
  UI=$(dump_tree); NODES=$(acct_label_nodes "$UI")
  if [ -n "$PREV_UI" ]; then
    SB=$(settle_walk "$PREV_UI" "$UI")
    if [ -n "$SB" ]; then
      SETTLED=1
      F1=$(adb_t exec-out screencap -p 2>/dev/null | md5sum | cut -d' ' -f1)
      sleep 2
      F2=$(adb_t exec-out screencap -p 2>/dev/null | md5sum | cut -d' ' -f1)
      if [ -n "${F1:-}" ] && [ "$F1" = "$F2" ]; then
        echo "  the app settled: the account control is at [$SB] on two reads 2s apart, the tree carries $NODES node(s), and two frames 2s apart are identical ($F1)"
      else
        echo "  the app settled: the account control is at [$SB] on two reads 2s apart and the tree carries $NODES node(s). The frames differ ($F1 / $F2), which is what a screen with an animation on it does - the control holding still is what this gate acts on, not a still picture."
      fi
      break
    fi
  fi
  PREV_UI=$UI
  sleep 2
done
if [ -z "$SETTLED" ]; then
  echo "COULD-NOT-MEASURE: the account control never held still within about two minutes (the last tree carried $NODES node(s)), so there is no frame that is the screen under test and a tap placed now would be a guess about which screen it lands on."
  echo "NOT VERIFIED: the sign-in leg, because the screen the tap acts on was never established."
  exit 3
fi
printf '%s' "$UI" > "$OUT/ui-tree.xml"
printf '%s' "$UI" > "$OUT/ui-tree-before.xml"
# A COUNT THAT DOES NOT SAY WHICH SIDE IT IS FROM IS HALF A MEASUREMENT. On 2026-12-30 this gate kept only the
# before dump and printed only the labelled count, so "the labelled nodes are identical" was checkable and "the
# tree is identical" was not - the after-tree was thrown away. Both dumps are kept now, both total counts are
# printed, and so is the split between nodes that are on the screen and nodes that exist in the DOM with
# bounds [0,0][0,0]. Eleven of this app's 29 labelled nodes are that second kind: present in the tree, drawn
# nowhere, and counted by the old message as if they were on screen.
onscreen_nodes() { printf '%s' "${1-}" | grep -o '<node[^>]*>' | grep -vc 'bounds="\[0,0\]\[0,0\]"'; }
echo "  the tree it read is kept at ui-tree-before.xml ($NODES node(s), $(onscreen_nodes "$UI") of them on the screen); the nodes that carry a label:"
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
    POINT=$(acct_label_point "$FOUND")
    if [ $? -ne 0 ]; then
      echo "COULD-NOT-MEASURE: the node labelled \"$LABEL\" came back without usable bounds (\"$BOUNDS\"), so where to tap was not established."
      exit 3
    fi
    set -- $POINT
    X=$1; Y=$2; BW=$3; BH=$4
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

# The frame the tap acts on, taken immediately before it and kept as the before-frame. The tree is kept
# beside it, because on a screen that animates the frame cannot tell a tap that landed from one that did
# not - and a check that always passes is not a check.
shot signin-00-home
# THE RAW FRAME, for the pixel judgement below. `screencap` without -p writes a 12-byte header and then
# RGBA, which is the only form this gate can compare without a decoder on the runner.
raw_shot() { adb_t exec-out screencap > "$OUT/$1.raw" 2>/dev/null; local sz; sz=$(stat -c%s "$OUT/$1.raw" 2>/dev/null || echo 0); echo "  raw $1.raw ($sz bytes)"; }
raw_shot signin-00-home
BEFORE_FILE=$(md5sum "$OUT/signin-00-home.png" | cut -d' ' -f1)
LABELLED_BEFORE=$(acct_label_list "$UI")
adb_t shell input tap "$X" "$Y"
sleep 8
shot signin-01-after-tap
raw_shot signin-01-after-tap

AFTER=$(md5sum "$OUT/signin-01-after-tap.png" | cut -d' ' -f1)

echo "== check 1: nothing else came to the front"
B=$(browser_in_front)
if [ -n "$B" ]; then
  fail "a browser is in front after the tap, so the sign-in page left the app: $B"
else
  ok "no browser activity is in front"
fi
case "$(resumed)" in *"$PKG"*) ok "the app is still the resumed activity";; *) fail "the app is not the resumed activity after the tap ($(resumed))";; esac

echo "== check 3: the tap opened the sheet"
UI_AFTER=$(dump_tree)
printf '%s' "$UI_AFTER" > "$OUT/ui-tree-after.xml"
LABELLED_AFTER=$(acct_label_list "$UI_AFTER")
NODES_AFTER=$(acct_label_nodes "$UI_AFTER")
echo "  the tree after the tap is kept at ui-tree-after.xml ($NODES_AFTER node(s), $(onscreen_nodes "$UI_AFTER") of them on the screen); before it was $NODES node(s), $(onscreen_nodes "$UI") on the screen"
echo "  the frames are $BEFORE_FILE and $AFTER: $([ "$BEFORE_FILE" = "$AFTER" ] && echo identical || echo different). Kept as evidence, not as the verdict on its own - a screen with an animation on it never gives two identical frames."
# THE TREE IS THE FIRST INSTRUMENT AND IT IS NOT ALWAYS ABLE TO SEE THE SHEET. On 2026-12-30 the labelled
# nodes were identical before and after a tap that had opened the sheet: LUCID's sign-in modal comes from
# datumhq's auth-modal.v1.js and is drawn in an iframe, which uiautomator does not expose as labelled nodes,
# and the run's own screenshot showed "Welcome back", Email, Password, Sign in and Continue with DATUM. The
# gate called that "the tap did not reach the account control" - a red over a working app, which is worse
# than no gate. So there are three answers now, and none of them is a free pass:
#   the tree changed                    the strongest evidence, unchanged from before
#   the tree did not, but the page's own click probe names the control it clicked AND the screen changed by
#                                       more than an animation can (measured on the pixels, threshold and
#                                       grid printed with the number), so the tap landed and something was drawn
#   neither                             FAIL, with the sentence a person can act on
# The probe alone cannot pass, because a click that opens nothing is the defect this gate is for; the pixels
# alone cannot pass, because a spinner moves pixels and a probe that names the control is what says the tap
# went where this gate aimed it.
CLICK=$(adb_t logcat -d 2>/dev/null | grep -E 'probe=click tag=button id=datumAccountBtn' | grep -E 'ev=click' | tail -1)
if [ "$LABELLED_BEFORE" != "$LABELLED_AFTER" ]; then
  ok "the labelled nodes changed after the tap, and the tree before it was the settled one this run established"
else
  echo "  the labelled nodes are identical before and after the tap ($(printf '%s' "$LABELLED_AFTER" | grep -c . ) labelled of $NODES before and $NODES_AFTER after), so this tree cannot see what the tap did; the pixels and the page's own probe decide"
  if [ -z "$CLICK" ]; then
    fail "the tap did not reach the account control: the tree saw no change, and the page's own click probe logged no click on it (the tap went to $X,$Y), so nothing about the sheet was proven"
  else
    echo "  the page's click probe: $(printf '%s' "$CLICK" | sed 's/.*Msg: //')"
    RDIFF="$OUT/signin-01-after-tap.raw"
    python3 "$(cd "$(dirname "$0")" && pwd)/raw-frame-diff.py" "$OUT/signin-00-home.raw" "$RDIFF" --threshold=25 --stride=24 --delta=12
    case $? in
      0) ok "the tap reached the account control (the page logged the click) and the screen changed by more than an animation can, so the sheet was drawn where this tree does not label it" ;;
      1) fail "the tap reached the account control, and the screen did not change beyond what an animation does, so the sheet was not drawn and nothing was proven" ;;
      *) echo "COULD-NOT-MEASURE: the two frames could not be compared, so whether the sheet was drawn was not measured. That is this instrument on this image, not the app."
         echo "NOT VERIFIED: the sheet, because the frames it is read from could not be read."
         echo "RESULT: FAIL ($FAILS failure(s))"
         exit 3 ;;
    esac
  fi
fi

echo "== what the page logged"
adb_t logcat -d 2>/dev/null | grep -Ei "datum|signin|CONSOLE|Chromium" | tail -20

echo "SUBJECT: the account control, found by its name in the accessibility tree, opens LUCID's own sign-in sheet and no browser takes the person out of the app."
echo "NOT THIS: that a person completes a sign-in and the control then shows their email. That needs a password, a password does not go into CI, and this run did not measure it."
echo "NOT VERIFIED: the account control showing a real email after a real sign-in. That needs a password and a password does not go into CI."
echo "RESULT: $([ "$FAILS" = 0 ] && echo PASS || echo FAIL) ($FAILS failure(s))"
[ "$FAILS" = 0 ] || exit 1
