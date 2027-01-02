#!/usr/bin/env bash
# The MAJLIS device gate: install the APK this run built, open it with no network, and judge the screen it draws.
#
# WHY IT IS A FILE. On 2027-01-02 this step measured 20,664 characters against GitHub's 21,000-character cap on one
# expression value - 336 to spare on a step that had already grown twice in a month. A cap that makes a workflow
# un-dispatchable is worse than a red: nothing runs, so nothing says anything. The body is unchanged; the one value the
# workflow supplied (steps.build.outputs.apk) is now $APK.
set -u
# THE ONE VALUE THE WORKFLOW SUPPLIES ARRIVES AS AN ARGUMENT, NOT AS AN ENVIRONMENT MAP UNDER `with:`.
# A mapping under a step's `with:` is not a string, and GitHub refuses the whole workflow file for it: the
# push that added one produced a run named after the file's path with no job in it, at 0s, while the repo's
# own parse checker passed the file because the YAML is valid. So the value travels the way the shell takes
# arguments, and an empty one is refused here rather than installed from.
APK="${1:-}"
: "${APK:?APK is not set: this gate would install nothing and then judge a screen that belongs to whatever was already on the device}"
if [ ! -f "$APK" ]; then
  echo "COULD-NOT-RUN: the APK this run built is not at $APK, so no device was asked to install anything - that is the build step, not the app"
  exit 3
fi
ADBSTATE=$(adb get-state 2>/dev/null || true)
if [ "$ADBSTATE" != "device" ]; then
  echo "COULD-NOT-RUN: the emulator is not answering adb, so the APK was never handed to a device - that is the runner, not the app"
  exit 3
fi
bash tools/release/apk-install-proof.sh --apk "$APK"
# The screen the app actually draws. A live process can sit behind a blank surface or a crash dialog, so
# the proof is the pixels, and they are kept as an artifact.
adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-first-screen.png"
# The frame that matters is the one AFTER the fetch settles: a first frame taken while the request is still in
# flight looks the same whether /home answers with rooms or dies silently, so it settles nothing. This waits,
# then records what the list became and says which of the two it saw.
sleep 8
adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-home-settled.png" || true
SET_FIELD=$(python3 tools/release/png-colour-share.py "$GITHUB_WORKSPACE/majlis-home-settled.png" f3f0e8 12 2>/dev/null | sed -n 's/.*share=\([0-9.]*\).*/\1/p' || true)
SET_ACCENT=$(python3 tools/release/png-colour-share.py "$GITHUB_WORKSPACE/majlis-home-settled.png" 0c6b4f 12 2>/dev/null | sed -n 's/.*share=\([0-9.]*\).*/\1/p' || true)
echo "settled home: field share ${SET_FIELD:-<none>}, accent share ${SET_ACCENT:-<none>} (a loading screen is field 0.8860, accent 0.0056; a filled home carries room cards and its accent share is higher)"
echo "- settled home: field ${SET_FIELD:-<none>}, accent ${SET_ACCENT:-<none>}" >> "$GITHUB_STEP_SUMMARY"
# THE WAY IN. A room card with no click listener is a room a person can see and cannot enter, so the cut opens
# one the way a person does - a tap on the first clickable thing under the "Open rooms" heading - and keeps the
# picture, with the gate's own texts printed beside it.
adb shell uiautomator dump /sdcard/home.xml >/dev/null 2>&1 || true
adb pull /sdcard/home.xml /tmp/home.xml >/dev/null 2>&1 || true
TAP=$(python3 tools/release/first-room-card-tap.py /tmp/home.xml "Open rooms" || true)
if [ -n "$TAP" ]; then
  echo "tapping the first room card at $TAP"
  adb shell input tap $TAP >/dev/null 2>&1
  sleep 5
  adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-gate.png" || true
  adb shell uiautomator dump /sdcard/gate.xml >/dev/null 2>&1 || true
  adb pull /sdcard/gate.xml /tmp/gate.xml >/dev/null 2>&1 || true
  GATE_TEXTS=$(python3 -c "import re;x=open('/tmp/gate.xml',encoding='utf-8').read();print(' | '.join(t for t in re.findall(r'text=\"([^\"]+)\"',x)[:8]))" 2>/dev/null || echo '<none>')
  echo "gate screen texts: $GATE_TEXTS"
  echo "- gate screen: ${GATE_TEXTS:-<none>}" >> "$GITHUB_STEP_SUMMARY"
  # THE JOIN ITSELF. The gate's primary asks the live server for a place in the room the cut tapped, which is
  # seeded demo data (the home says so in its own banner). The room and its owner are printed before the press,
  # so the report can name exactly which room this changed.
  # WHICH ROOM THIS RUN CHANGED, named from the gate's own hierarchy. The gate's first text node is the room
  # title; the second is the heading "Join this room?", which the earlier version printed as though it were the
  # room - a report describing something other than what happened. The first three nodes are printed beside it
  # so the reading can be checked rather than trusted.
  echo "join proof: room (the gate's first text node) = $(python3 -c "import re;x=open('/tmp/gate.xml',encoding='utf-8').read();t=re.findall(r'text=\"([^\"]+)\"',x);print(t[0] if t else '<none>')")"
  echo "join proof: the gate's first three texts = $(python3 -c "import re;x=open('/tmp/gate.xml',encoding='utf-8').read();t=re.findall(r'text=\"([^\"]+)\"',x);print(' | '.join(t[:3]) if t else '<none>')")"
  JOIN=$(python3 tools/release/first-room-card-tap.py /tmp/gate.xml --exact "Send join request" || true)
  if [ -n "$JOIN" ]; then
    adb shell input tap $JOIN >/dev/null 2>&1
    sleep 7
    adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-gate-after-join.png" || true
    adb shell uiautomator dump /sdcard/after.xml >/dev/null 2>&1 || true
    adb pull /sdcard/after.xml /tmp/after.xml >/dev/null 2>&1 || true
    AFTER_TEXTS=$(python3 -c "import re;x=open('/tmp/after.xml',encoding='utf-8').read();print(' | '.join(t for t in re.findall(r'text=\"([^\"]+)\"',x)[:9]))" 2>/dev/null || echo '<none>')
    echo "after the join press: $AFTER_TEXTS"
    echo "- after join: ${AFTER_TEXTS:-<none>}" >> "$GITHUB_STEP_SUMMARY"
    echo "the app's own join lines: $(adb logcat -d 2>/dev/null | grep -c 'join failed' || true) failure line(s), $(adb logcat -d 2>/dev/null | grep 'majlis' | grep -c 'join' || true) join line(s)"
    # THE SERVER'S OWN ANSWER, read back rather than inferred from a screen change: open the same room again
    # and see which gate it draws. A join that landed leaves a request the server remembers, so the gate comes
    # back as the pending screen (the hourglass), not as "Join this room?". A tap that silently did nothing
    # would leave the join screen exactly where it was, and that is the difference this reads.
    adb shell am force-stop app.majlis >/dev/null 2>&1
    adb shell am start -n app.majlis/.MainActivity >/dev/null 2>&1
    sleep 7
    adb shell uiautomator dump /sdcard/home2.xml >/dev/null 2>&1 || true
    adb pull /sdcard/home2.xml /tmp/home2.xml >/dev/null 2>&1 || true
    TAP2=$(python3 tools/release/first-room-card-tap.py /tmp/home2.xml "Open rooms" || true)
    if [ -n "$TAP2" ]; then
      adb shell input tap $TAP2 >/dev/null 2>&1
      sleep 5
      adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-gate-reopened.png" || true
      adb shell uiautomator dump /sdcard/gate2.xml >/dev/null 2>&1 || true
      adb pull /sdcard/gate2.xml /tmp/gate2.xml >/dev/null 2>&1 || true
      REOPEN=$(python3 -c "import re;x=open('/tmp/gate2.xml',encoding='utf-8').read();print(' | '.join(t for t in re.findall(r'text=\"([^\"]+)\"',x)[:6]))" 2>/dev/null || echo '<none>')
      echo "the gate reopened as: $REOPEN"
      # WHAT THE TRANSPORT ACTUALLY DID, from the app's own log: whether the server sent Set-Cookie, and what
      # the jar held at startup and after each answer (names and domains only - the app never logs a value).
      echo "--- the app's own lines about the session:"
      adb logcat -d 2>/dev/null | grep -E 'majlis.*(set-cookie|jar |cookie)' | tail -20 || true
      echo "- gate reopened as: ${REOPEN:-<none>}" >> "$GITHUB_STEP_SUMMARY"
    else
      echo "COULD-NOT-RUN: after the join the home held no room card to reopen, so the server's own answer was not read back."
    fi
  else
    echo "COULD-NOT-RUN: the gate's Send join request button was not in the hierarchy, so the join was never pressed."
  fi
else
  echo "COULD-NOT-RUN: no clickable room card was found under the Open rooms heading in the view hierarchy, so the gate screen was never opened and no frame of it exists."
fi
# THE ROOM BEAT: a student inside a room, posting, and still there after the app is restarted. It lives in
# tools/release/majlis-room-beat.sh because this step's inline script went past GitHub's 21000-character
# expression limit when the beat was written here, and the workflow stopped parsing at all.
# `|| exit $?` is load bearing: without it a beat that stopped on its own COULD-NOT-RUN left this script
# running and the run went green - measured in 53013949026, where the beat exited 3 and the step carried on
# into the offline proof. A skip that does not stop the step is the same defect as a check that passes on
# a step it never ran.
bash tools/release/majlis-room-beat.sh || exit $?
# THE BOTTOM OF THE LIST. The insets are applied once on NativeRoot, so the scrolling page should end above the
# navigation bar and the last room should be reachable in full. That is a claim about a scroll position, so it
# is photographed at the end of the scroll rather than argued from the code.
for i in 1 2 3 4 5 6; do adb shell input swipe 540 1400 540 500 120 >/dev/null 2>&1; done
sleep 2
adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-home-bottom.png" || true
echo "bottom frame captured: $(stat -c%s "$GITHUB_WORKSPACE/majlis-home-bottom.png" 2>/dev/null || echo 0) bytes"
# Two more states, captured while the network is still up so the screen has content to show. These are
# evidence frames, not gates: a wrong theme or a wrong direction is something a person reads off the picture,
# and this step says what it asked for and what it got rather than inventing a colour floor for it.
adb shell cmd uimode night yes >/dev/null 2>&1 || echo "COULD-NOT-RUN dark: cmd uimode refused on this image, so the dark frame is the light one and says so"
adb shell am force-stop app.majlis >/dev/null 2>&1
adb shell am start -n app.majlis/.MainActivity >/dev/null 2>&1
sleep 7
adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-dark.png" || true
echo "dark frame: field share $(python3 tools/release/png-colour-share.py "$GITHUB_WORKSPACE/majlis-dark.png" f3f0e8 12 2>/dev/null | sed -n 's/.*share=\([0-9.]*\).*/\1/p' || echo '<none>') of the light field (a light screen reads ~0.87, a dark one reads near 0)"
adb shell cmd uimode night no >/dev/null 2>&1 || true
adb shell cmd locale set-app-locales app.majlis --locales ar >/dev/null 2>&1 || echo "COULD-NOT-RUN arabic: cmd locale refused to set an app locale on this image"
adb shell am force-stop app.majlis >/dev/null 2>&1
adb shell am start -n app.majlis/.MainActivity >/dev/null 2>&1
sleep 7
adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-ar.png" || true
echo "arabic frame captured: $(stat -c%s "$GITHUB_WORKSPACE/majlis-ar.png" 2>/dev/null || echo 0) bytes"
# THE GATE IN ARABIC. Main asked for the owner line in Arabic, and a line whose direction depends on which
# side it starts on cannot be judged from an English frame. Same tap, with the Arabic heading as the anchor,
# and the gate's own texts printed so the order is in the log as well as in the picture.
adb shell uiautomator dump /sdcard/home-ar.xml >/dev/null 2>&1 || true
adb pull /sdcard/home-ar.xml /tmp/home-ar.xml >/dev/null 2>&1 || true
TAP_AR=$(python3 tools/release/first-room-card-tap.py /tmp/home-ar.xml "غرف مفتوحة" || true)
if [ -n "$TAP_AR" ]; then
  adb shell input tap $TAP_AR >/dev/null 2>&1
  sleep 5
  adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-gate-ar.png" || true
  adb shell uiautomator dump /sdcard/gate-ar.xml >/dev/null 2>&1 || true
  adb pull /sdcard/gate-ar.xml /tmp/gate-ar.xml >/dev/null 2>&1 || true
  GATE_AR_TEXTS=$(python3 -c "import re;x=open('/tmp/gate-ar.xml',encoding='utf-8').read();print(' | '.join(t for t in re.findall(r'text=\"([^\"]+)\"',x)[:9]))" 2>/dev/null || echo '<none>')
  echo "arabic gate texts: $GATE_AR_TEXTS"
  echo "- arabic gate: ${GATE_AR_TEXTS:-<none>}" >> "$GITHUB_STEP_SUMMARY"
else
  echo "COULD-NOT-RUN: no clickable room card was found under the Arabic Open rooms heading, so no Arabic gate frame exists."
fi
if [ ! -s "$GITHUB_WORKSPACE/majlis-first-screen.png" ]; then
  echo "COULD-NOT-RUN: the emulator produced no screenshot, so nothing proves what the app drew"
  exit 3
fi
echo "first screen captured: $(stat -c%s "$GITHUB_WORKSPACE/majlis-first-screen.png") bytes"
# THE PROOF THAT MATTERS FOR THE EMPTY SCREEN IS WITH THE RADIO OFF. A first screen that is fine while the
# network is up proves nothing about the case that produced the blank green field. So the device is cut off,
# the app is restarted cold, and what it draws is read back both as pixels and as text: uiautomator's dump
# carries the offline page's own words, which is a claim the picture alone cannot make.
echo "--- the no-cache case: the app goes away, and its WebView cache with it"
adb uninstall app.majlis >/dev/null 2>&1 || echo "the app was not installed before this point"
echo "--- cutting the device off the network"
adb root >/dev/null 2>&1 || true
sleep 2
adb shell svc wifi disable >/dev/null 2>&1 || true
adb shell svc data disable >/dev/null 2>&1 || true
adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || true
adb shell 'ip link set eth0 down' >/dev/null 2>&1 || echo "could not take eth0 down; the radio is the only cut this run has"
NET=$(adb shell 'ping -c1 -W2 1.1.1.1 >/dev/null 2>&1 && echo up || echo down' | tr -d '\r')
echo "network after the cut: $NET"
if [ "$NET" = "up" ]; then
  echo "COULD-NOT-RUN: the device still reaches the internet after the cut, so an offline screen taken here would not be evidence"
  exit 3
fi
echo "--- installing with no network and no cache"
adb install -r "$APK" >/dev/null || { echo "FAIL: the APK did not install on a device with no network"; exit 1; }
adb shell am start -n app.majlis/.MainActivity >/dev/null
sleep 4
adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-offline-4s.png" || true
sleep 12
adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-offline-16s.png" || true
# THE PICTURE IS THE EVIDENCE, BECAUSE A WEBVIEW'S TEXT IS INVISIBLE TO A UI DUMP. The bundled page is a full
# THE OFFLINE SCREEN, judged by what a person can read and do, with colour only as a backstop.
#
# Two earlier versions of this check went red on screens that were right: one demanded a bundled page the app
# no longer had, the next measured a brand colour the sweep had just replaced with the stylesheet's gradient.
# So: put the app in English, read the sentence and the button out of the view hierarchy, press the button and
# prove it retried, and only then ask the pixels whether anything was drawn at all.
adb shell cmd locale set-app-locales app.majlis --locales en >/dev/null 2>&1 || true
adb shell am force-stop app.majlis >/dev/null 2>&1
adb shell am start -n app.majlis/.MainActivity >/dev/null 2>&1
sleep 6
adb exec-out screencap -p > "$GITHUB_WORKSPACE/majlis-offline-16s.png" || true
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1 || true
SENT=$(grep -c "cannot reach the server" /tmp/ui.xml 2>/dev/null || echo 0)
RETRY=$(grep -c "Try again" /tmp/ui.xml 2>/dev/null || echo 0)
echo "view hierarchy: offline sentence nodes $SENT, retry button nodes $RETRY"
if [ ! -s /tmp/ui.xml ]; then
  echo "COULD-NOT-RUN: uiautomator produced no view hierarchy, so nothing about what a person can read here was measured. That is the instrument."
  exit 3
fi
if [ "$SENT" -lt 1 ] || [ "$RETRY" -lt 1 ]; then
  echo "FAIL: with no network the screen does not carry the product's offline sentence and a retry button (sentence nodes $SENT, retry nodes $RETRY). The frame is majlis-offline-16s.png"
  exit 1
fi
# The retry has to retry. Count the app's own attempts, press the button where the hierarchy says it is, and
# count again: a button that does nothing is the failure this catches.
# The pattern is "home failed", not "majlis home failed": logcat prints "W/majlis ( 1234): home failed: ...",
# so the tag and the message never sit next to each other. The first version of this check grepped for the
# pair, counted 0 before AND after, and blamed the button for the instrument's blindness.
BEFORE=$(adb logcat -d 2>/dev/null | grep -c "home failed" || true)
BOUNDS=$(grep -o 'text="Try again"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' /tmp/ui.xml | head -1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')
if [ -z "$BOUNDS" ]; then
  echo "COULD-NOT-RUN: the retry button is in the hierarchy but its bounds could not be read, so it was never pressed."
  exit 3
fi
set -- $BOUNDS
adb shell input tap $(( ($1 + $3) / 2 )) $(( ($2 + $4) / 2 )) >/dev/null 2>&1
sleep 6
AFTER=$(adb logcat -d 2>/dev/null | grep -c "home failed" || true)
echo "retry: the app's failed-attempt lines went from $BEFORE to $AFTER after the press"
if [ "$BEFORE" -eq 0 ]; then
  echo "COULD-NOT-RUN: the app's own log holds no failed-attempt line at all before the press, so the retry was not measured - that is the instrument (logcat unreadable or the app never logged), not the button."
  exit 3
fi
if [ "$AFTER" -le "$BEFORE" ]; then
  echo "FAIL: pressing the retry button did not make the app try again (failed-attempt lines $BEFORE -> $AFTER). A button that does nothing is worse than none."
  exit 1
fi
# Backstop only: something was drawn. The colour comes from the constant the code draws the primary with, so a
# restyle moves both together instead of turning this red.
PRIMARY=$(grep -A1 'Orientation.TOP_BOTTOM' majlis-src/android/src/app/majlis/ui/HomeScreen.java 2>/dev/null | grep -o '0xFF[0-9A-Fa-f]\{6\}' | head -1 | sed 's/0xFF//' || true)
FIELD=$(python3 tools/release/png-colour-share.py "$GITHUB_WORKSPACE/majlis-offline-16s.png" f3f0e8 12 | sed -n 's/.*share=\([0-9.]*\).*/\1/p')
echo "offline frame: field share $FIELD, primary constant ${PRIMARY:-<none>}"
if [ -z "$FIELD" ] || [ -z "$PRIMARY" ]; then
  echo "COULD-NOT-RUN: no field share or no primary colour constant could be read (field '$FIELD', primary '${PRIMARY}'), so the backstop was not measured. That is the instrument."
  exit 3
fi
if python3 -c "import sys; sys.exit(0 if float('$FIELD') > 0.5 else 1)"; then
  echo "PASS: with no network the app draws its own offline screen - the product's sentence and a retry button are in the view hierarchy, pressing it made the app try again ($BEFORE -> $AFTER failed attempts), and the screen was drawn (field share $FIELD of the app's own background). This reads the words and the action; the frame is there for a person to read the layout."
else
  echo "FAIL: with no network the screen is not the app's own field (share $FIELD, expected over 0.5). The frame is majlis-offline-16s.png"
  exit 1
fi

