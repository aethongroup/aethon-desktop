#!/usr/bin/env bash
# One tap on a control that raises an in-page card, on a real device, with the card's own sentence asserted.
#
# Why this exists: the IDENT wrapper is a WebView that does not wire onJsConfirm or onJsPrompt (neither
# string is in ident-2.2.97's classes.dex, while setWebChromeClient and setWebViewClient both are), so a
# native confirm would be answered false with nothing shown. The shipped payload makes no native dialog
# call at all - 0 alert, 0 confirm, 0 prompt in assets/app.js - and the three that were there in 2.2.86
# are now an in-page ask() card. What has never been proved is the tap itself: that pressing the control
# inside this wrapper raises the card where a person can see it.
#
# THE STATE COMES FIRST, because the control is drawn only when the app has something to clear: app.js
# renders "Clear the log" under `if(log.length)`, so a fresh install has no such button and a gate that
# taps for it would be a rule that cannot pass. So this builds the state through the app's own UI - the
# Templates view, which creates a workflow and logs it - and says CANNOT MEASURE rather than red when a
# control it needs is not on screen.
#
# usage: android-tap-card.sh [outdir]        (package from PKG, default app.sentrix)
# Exit 0 the card appeared and its sentence was on screen, 1 a measured failure, 3 insufficient evidence.
set -uo pipefail
DIR=${1:-${RUNNER_TEMP:-/tmp}/step17}
mkdir -p "$DIR"
PKG=${PKG:-app.sentrix}
WAIT=${WAIT:-1.2}

cannot(){ echo "CANNOT MEASURE: $*"; exit 3; }
# NO DEVICE TOOL, NO MEASUREMENT. Every reading below is adb's, and a machine without it answers empty - which
# reads as a card that never appeared. That is insufficient evidence (exit 3), never a failure of the app.
command -v adb >/dev/null 2>&1 || cannot "no adb on this machine, so no device was read and no card was tapped"
dump(){
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb shell cat /sdcard/ui.xml 2>/dev/null | tr -d '\r'
}
# Tap the first node whose text (or content-desc) contains the needle, case-insensitively.
# Prints the label it tapped, or nothing. Bounds are "left,top][right,bottom".
tap_text(){
  local needle="$1" xml
  xml=$(dump) || return 1
  local xy
  xy=$(printf '%s' "$xml" | python3 -c '
import sys,re
needle=sys.argv[1].lower()
x=sys.stdin.read()
for m in re.finditer(r"<node[^>]*>", x):
    tag=m.group(0)
    t=re.search(r"text=\"([^\"]*)\"", tag)
    d=re.search(r"content-desc=\"([^\"]*)\"", tag)
    label=((t.group(1) if t else "")+" "+(d.group(1) if d else "")).strip()
    if needle in label.lower():
        b=re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", tag)
        if b:
            l,t,r,bo=[int(v) for v in b.groups()]
            print(label, (l+r)//2, (t+bo)//2); break
' "$needle")
  [ -n "$xy" ] || return 1
  local label=${xy% * *}; local cx=${xy##* }; local rest=${xy% *}; local cy=${rest##* }
  echo "tap: $label at $cx,$cy"
  adb shell input tap "$cx" "$cy" >/dev/null 2>&1
  sleep "$WAIT"
}
on_screen(){ dump | grep -qF "$1"; }

echo "== the device: $(adb shell getprop ro.product.model 2>/dev/null | tr -d '\r') api $(adb shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r')"
adb shell am force-stop "$PKG" >/dev/null 2>&1
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || cannot "the app did not launch"
sleep 3

# 1. Build the state the control needs: one workflow, through the app's own Templates view.
tap_text "Templates" || cannot "no Templates control on screen, so the audit log cannot be given an entry"
tap_text "Use" || tap_text "Copy" || cannot "the Templates view offered nothing to use, so no audit entry exists"
sleep 1

# 2. The Audit view.
tap_text "Audit" || cannot "no Audit control on screen"
if ! tap_text "Clear the log"; then
  dump > "$DIR/ui-before-clear.xml" 2>/dev/null || true
  cannot "the Audit view has no 'Clear the log' control even after a workflow was used, so the tap has nothing to press (dump: $DIR/ui-before-clear.xml)"
fi

# 3. The card, in the language the device is in.
LANG_TAG=$(adb shell getprop persist.sys.locale 2>/dev/null | tr -d '\r'); LANG_TAG=${LANG_TAG:-en-US}
case "$LANG_TAG" in ar*) SENT="هتحذف سجل الجهاز" ;; *) SENT="Delete the local log? This cannot be undone." ;; esac
if on_screen "$SENT"; then
  adb exec-out screencap -p > "$DIR/card.png" 2>/dev/null || true
  echo "PASS: the tap raised the card and its sentence is on screen ($LANG_TAG): $SENT"
  echo "      screenshot: $DIR/card.png ($(wc -c < "$DIR/card.png" 2>/dev/null || echo 0) bytes)"
  exit 0
fi
adb exec-out screencap -p > "$DIR/card-missing.png" 2>/dev/null || true
dump > "$DIR/ui-after-tap.xml" 2>/dev/null || true
echo "FAIL: the tap did not raise the card - '$SENT' is not on screen after pressing 'Clear the log'"
echo "      screenshot: $DIR/card-missing.png, dump: $DIR/ui-after-tap.xml"
exit 1
