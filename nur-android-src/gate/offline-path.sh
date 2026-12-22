#!/usr/bin/env bash
# Does "Available offline" mean anything in the packaged app?
#
# The NUR lane went to build the per-surah offline split and found the prerequisite is not established:
# offline.js checks only window.caches, not whether a service worker controls the page. In the package the
# page is served from appassets.androidplatform.net through WebViewAssetLoader, and if no worker controls
# it then a download stores 67 MB, the card says "Available offline", and every verse still goes to the
# network when played - srcFor() returns the everyayah URL for anything the package does not carry, and
# nothing intercepts it.
#
# So this asks the packaged app three things, in the order that makes a failure legible:
#   1. navigator.serviceWorker.controller.scriptURL   - is a worker controlling this page at all
#   2. typeof window.caches                            - does the page even have the cache API
#   3. download one surah through the app's own card, put the phone in flight mode, and play it
# Only the third answers the question; the first two say why. A verse that plays in flight mode means the
# path works. A verse that does not means the download card in the shipped package is claiming something it
# cannot do, which outranks the split.
#
# usage: offline-path.sh [surah]        (default 108, Al-Kawthar: three verses, quick to download)
# exit:  0 the verse played with no network, 1 it did not, 3 nothing could be measured
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
HERE=$(cd "$(dirname "$0")" && pwd)
PKG=${PKG:-com.aethon.nur}
SURAH=${1:-108}
OUT=${OUT:-/tmp/nur-offline}
# How long to wait for the card to say the surah is offline. Overridable so the verdicts can be driven
# from constructed readings without a three-minute wait per case.
WAIT_S=${WAIT_S:-180}
ADB=${ADB:-adb}
# PROBE is overridable so the verdicts below can be driven from constructed readings - a gate that has
# only ever been seen passing on a device has not been seen failing.
PROBE=${PROBE:-python3 $HERE/page-probe.py --pkg $PKG eval}
mkdir -p "$OUT"
FAILS=0
CNR=0
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
cnr()  { echo "COULD-NOT-RUN: $*"; CNR=$((CNR+1)); }
note() { echo "  $*"; }

probe() {
  local o rc
  o=$($PROBE "$1" 2>&1); rc=$?
  if [ "$rc" != 0 ]; then
    echo "COULD-NOT-RUN: the page could not be asked (page-probe exit $rc): $(printf '%s' "$o" | head -3 | tr '\n' ' ')"
    return 3
  fi
  printf '%s' "$o"
}

PAGE_PROBE=${PAGE_PROBE:-python3 $HERE/page-probe.py --pkg $PKG}
pageprobe() {  # a named page-probe command; its answer, or COULD-NOT-ASK
  local o rc
  o=$($PAGE_PROBE "$1" 2>&1); rc=$?
  if [ "$rc" != 0 ]; then
    echo "COULD-NOT-ASK"
    return 3
  fi
  printf '%s' "$o"
}

shot() { "$ADB" exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; note "shot $1.png ($(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0) bytes)"; }

airplane() {  # on|off, and say which of the two switches actually moved
  "$ADB" shell cmd connectivity airplane-mode "$1" >/dev/null 2>&1
  local wifi data
  wifi=$("$ADB" shell settings get global wifi_on 2>/dev/null | tr -d '\r')
  data=$("$ADB" shell settings get global mobile_data 2>/dev/null | tr -d '\r')
  note "airplane-mode $1 (wifi_on=$wifi mobile_data=$data)"
}

networks() {  # what the device thinks it has, so a "no network" claim is measured and not assumed
  "$ADB" shell dumpsys connectivity 2>/dev/null | grep -m2 -E 'Active default network|NetworkAgentInfo' | tr -d '\r' | sed 's/^/  /'
}

echo "--- opening surah $SURAH in the packaged app"
"$ADB" shell am force-stop "$PKG" >/dev/null 2>&1 || true
"$ADB" shell am start -n "$PKG/.MainActivity" --ez webdebug true >/dev/null 2>&1 || true
sleep 14
OPEN=$(probe "(function(){location.hash='#/q/$SURAH'; return location.hash;})()") || { echo "VERDICT: COULD-NOT-RUN - the page could not be opened, so nothing about the offline path was measured"; exit 3; }
note "hash: $OPEN"
sleep 6

echo "--- 1. is a service worker controlling the packaged page"
WORKER=$(probe "String((navigator.serviceWorker && navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL) || 'none')") || WORKER="COULD-NOT-ASK"
echo "  serviceWorker.controller.scriptURL: $WORKER"

echo "--- 2. does the page have the cache API at all"
CACHES=$(probe "typeof window.caches") || CACHES="COULD-NOT-ASK"
KEYS=$(probe "(function(){return (window.caches && caches.keys) ? 'has-keys' : 'no-keys';})()") || KEYS="COULD-NOT-ASK"
echo "  typeof window.caches: $CACHES ($KEYS)"

echo "--- 3. download this surah through the app's own card, then play it with no network"
# The control is found in the page, by its own text, and only pressed if it exists: a tap on a guessed
# position is how a gate types into the launcher instead of the app.
# The card's control, found by the page's own markup and guarded before anything is tapped: the page says
# where the control's centre is and what is drawn at that point, and the tap is sent only if that point is
# the control. Then CSS pixels become the device's pixels through a measured ratio - the page's viewport
# against the device's own screen. On 2026-12-13 this row read the rect at CSS (272,360) and tapped
# (686,344): CSS numbers handed to `input tap`, which is what a device-pixel coordinate looks like when
# nothing converted it. The button was where it had always been, and the row blamed the app.
#
# Read the ratio as viewport-to-screen, not as a density. This page is 390 CSS wide on a 1080-wide screen,
# so the tap for a CSS (272,360) centre is (753,997) - about 2.77x, which is not a devicePixelRatio any
# phone reports. On a WebView that fills the screen the two agree, and the printed line says both so the
# number can be checked rather than trusted: css=272,360 scale=2.7692 (device 1080px / viewport 390css,
# dpr 2.769). When they do not agree the measured ratio wins and the line says so, because a WebView can
# be inset inside the screen it is drawn on and dpr alone would then be the guess.
CTRL=$(pageprobe press-download) || CTRL="COULD-NOT-ASK"
printf '%s' "$CTRL" > "$OUT/download-control.json"
echo "  download control: $CTRL"
if [ "$CTRL" = "COULD-NOT-ASK" ] || [ -z "${CTRL:-}" ]; then
  cnr "the page could not be asked for the download control, so the download was not driven and the offline claim was not tested"
else
  DEVW=$("$ADB" shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*: \([0-9]*\)x[0-9]*.*/\1/p')
  read -r FOUND GOK DX DY GNOTE < <(python3 - "$OUT/download-control.json" "${DEVW:-0}" <<'PY'
import json, sys
try:
    d = json.load(open(sys.argv[1], encoding='utf-8'))
except Exception as e:
    print("0 0 0 0 the page's answer could not be read: %s" % e)
    raise SystemExit
devw = int(sys.argv[2] or 0)
if not d.get("found"):
    print("0 0 0 0 %s" % (d.get("why") or "the page named no control"))
    raise SystemExit
at = d.get("at") or {}
g = d.get("guard") or {}
dpr = float(d.get("dpr") or 1) or 1.0
iw = int(d.get("innerWidth") or 0)
# The ratio between the page's viewport and the device's screen is a measurement; dpr is a claim.
# When the two disagree the measurement is used, and the disagreement is printed - a tap computed from
# a scale nobody checked is how this row got its coordinate wrong in the first place.
scale = (float(devw) / iw) if (devw and iw) else dpr
note = "css=%s,%s scale=%.4f (device %spx / viewport %scss, dpr %.3f)" % (
    at.get("x"), at.get("y"), scale, devw or "?", iw or "?", dpr)
if devw and iw and abs(iw * dpr - devw) > 2:
    note += " - dpr and the screen disagree about where a CSS pixel is; the measured ratio is used"
print("1 %d %d %d %s" % (1 if g.get("ok") else 0,
                         round(float(at.get("x") or 0) * scale),
                         round(float(at.get("y") or 0) * scale), note))
PY
)
  # The press point is a page rect scaled to device pixels, and it is still measured from the page's own
  # top-left. The app says where that is; without the line there is no press, because a rect alone does not
  # say which pixel of the screen it is.
  WORIGIN=$(adb shell logcat -d -v brief 2>/dev/null | grep -o 'probe=weborigin x=-\{0,1\}[0-9]* y=-\{0,1\}[0-9]*' | tail -1)
  if [ -z "$WORIGIN" ]; then
    cnr "the app never reported where its page starts on the screen (no probe=weborigin line), so the press point is not a pixel on the screen and no press was sent"
    exit 3
  fi
  WOX=$(printf '%s' "$WORIGIN" | sed 's/.*x=\(-\{0,1\}[0-9]*\).*/\1/')
  WOY=$(printf '%s' "$WORIGIN" | sed 's/.*y=\(-\{0,1\}[0-9]*\).*/\1/')
  echo "  where the press would land: ${GNOTE:-the page said nothing} (plus the page origin $WOX,$WOY)"
  if [ "${FOUND:-0}" != "1" ]; then
    cnr "the page has no download control for this surah, so the download was not driven and the offline claim was not tested"
  elif [ "${GOK:-0}" != "1" ]; then
    cnr "the press was not sent: the point it would use is not the download control ($(printf '%s' "$CTRL" | python3 -c 'import json,sys
try: d=json.load(sys.stdin)
except Exception: print("the page did not answer"); raise SystemExit
g=d.get("guard") or {}
print("%s; at that point: %s.%s \"%s\"" % (g.get("why"), g.get("tag"), g.get("cls"), g.get("text")))' 2>/dev/null)), so this is the harness coordinate and not the app"
  else
    X=$DX; Y=$DY
    # What the screen looked like before the press, so "nothing happened" can be told apart from
    # "the download happened and the player is broken". A byte-identical frame before and after is
    # not a playback reading; it is a press that did nothing, and it has to say so.
    shot offline-before-press
    BEFORE_SHA=$(sha256sum "$OUT/offline-before-press.png" 2>/dev/null | cut -d' ' -f1)
    BEFORE_TXT=$(probe "String((document.body.innerText||'').length)" 2>/dev/null || echo could-not-ask)
    # The page logs every press before anything can fail ("[nur-off] press ..."), so the log says
    # whether the tap reached the control at all. That is the difference between a harness that
    # missed and an app that ignored the press, and without it the row cannot tell them apart.
    "$ADB" logcat -c >/dev/null 2>&1 || true
    "$ADB" shell input tap "$X" "$Y"
    note "pressed the download control at $X,$Y; waiting up to 180s for it to finish"
    DONE=no
    for i in $(seq 1 $((WAIT_S / 5))); do
      sleep 5
      S=$(probe "(function(){var t=document.body.innerText||''; return /offline|متاح|متوفر/i.test(t)?'says-offline':'not-yet';})()" 2>/dev/null || echo could-not-ask)
      if [ "$S" = "says-offline" ]; then DONE=yes; note "the card says the surah is available offline after $((i*5))s"; break; fi
    done
    [ "$DONE" = yes ] || note "the card never said offline; the play below still runs, because the question is what plays, not what the card says"
    shot offline-after-download
    AFTER_SHA=$(sha256sum "$OUT/offline-after-download.png" 2>/dev/null | cut -d' ' -f1)
    # What the page itself said about the press, and what it thinks its own capabilities are. Both
    # go into the artifact: the log line answers "did the tap land", the line after it answers "and
    # then what", and diag() answers whether the page has a store at all.
    "$ADB" logcat -d 2>/dev/null | grep -F "[nur-off]" | tail -20 > "$OUT/nur-off.log" || true
    PRESS_LINE=$(grep -m1 -F "[nur-off] press" "$OUT/nur-off.log" 2>/dev/null || true)
    FAIL_LINE=$(grep -m1 -F "[nur-off] fail" "$OUT/nur-off.log" 2>/dev/null || true)
    echo "  the page's own press line: ${PRESS_LINE:-ABSENT - the page logs every press and logged none}"
    echo "  the line after it: ${FAIL_LINE:-no failure line}"
    DIAG=$(probe "(function(){try{return JSON.stringify(window.NUR_OFF&&window.NUR_OFF.diag?window.NUR_OFF.diag():'no-diag');}catch(e){return 'diag-threw:'+e.message;}})()" 2>/dev/null || echo could-not-ask)
    printf '%s\n' "$DIAG" > "$OUT/nur-off-diag.json"
    echo "  window.NUR_OFF.diag(): $DIAG"
    AFTER_TXT=$(probe "String((document.body.innerText||'').length)" 2>/dev/null || echo could-not-ask)
    # The press has to have done something before the playback verdict means anything. Two signals,
    # because either alone can miss: the frame's bytes, and the page's own text length (a card that
    # goes from "download" to "downloading"/"offline" changes its text without necessarily changing
    # the pixels much on a still screen).
    if [ -n "${BEFORE_SHA:-}" ] && [ "$BEFORE_SHA" = "${AFTER_SHA:-}" ] && [ "${BEFORE_TXT:-}" = "${AFTER_TXT:-}" ]; then
      if [ -z "${PRESS_LINE:-}" ]; then
        cnr "the tap never reached the download control: the page logs every press and logged none, so this is the harness coordinate and not the app"
      else
        fail "the press produced no change: the page logged '$PRESS_LINE' and the frame after 180s is byte-identical to the frame before it ($BEFORE_SHA) with the page's text unchanged, so the control was pressed and the card did not react"
      fi
      PLAYED=not-run-press-did-nothing
    else
      note "the screen changed after the press (frame ${BEFORE_SHA%${BEFORE_SHA#???????}} -> ${AFTER_SHA%${AFTER_SHA#???????}}, text length $BEFORE_TXT -> $AFTER_TXT)"
    fi
    if [ "${PLAYED:-}" = "not-run-press-did-nothing" ]; then
      echo "--- flight mode on, then play: NOT RUN - the press produced no change, so a playback reading would be about a screen nobody moved"
    else
    echo "--- flight mode on, then play"
    airplane on
    networks
    sleep 3
    # The control the packaged app actually renders. The first version of this looked only for
    # button/a/[role=button] whose text or aria-label matched play or استمع, and on 2026-12-13 the
    # packaged app answered "none" - so nothing was pressed, the audio element that was already loaded
    # (readyState 4, paused, currentTime 0) was read anyway, and the row concluded "the download stored
    # nothing". That verdict was about the probe, not the product. The search is wider now: any element
    # carrying a play word in its label, title, class or data attribute, and the player bar's own
    # control by class, which is how the verse-continuity row finds it. If none of that exists the row
    # fails loudly and says the app has no play control, which is a product finding and not a reading
    # about the store.
    # The control the packaged app actually renders, asked of the page by its own markup. This used to be
    # an inline search for a button whose label said play, and on 2026-12-13 it answered "none" about a
    # screen that plays perfectly well: the reading screen draws li.q-ayah rows with no button inside
    # them, the row is the control, and it carries is-playing while it plays. page-probe now tries that
    # shape first, then a story row's button.js-play, then a named control; it refuses to press a point
    # that is not the control (COULD-NOT-RUN, not a finding about the app) and reads is-playing back off
    # the same element afterwards, so "pressed and playing" is one answer from one element.
    PLAY=$(pageprobe play) || PLAY="COULD-NOT-ASK"
    note "play control: $PLAY"
    case "$PLAY" in
      *'"none": true'*|*'"none":true'*)
        INV=$(printf '%s' "$PLAY" | python3 -c 'import json,sys
try: d=json.load(sys.stdin)
except Exception: print("inventory unreadable"); raise SystemExit
print("verse rows (.ayah): %s, q-ayah rows (.q-ayah): %s, visible buttons: %s, labels: %s" % (d.get("ayahRows"), d.get("qAyahRows"), d.get("buttons"), ", ".join(d.get("labels") or []) or "none"))' 2>/dev/null)
        note "what the screen has instead: ${INV:-inventory unreadable}"
        fail "the packaged app renders no play control on this surah, so playback was never driven - that is a finding about the app, not about the download (${INV:-no inventory})"
        PLAYED=no-play-control; SKIP=1 ;;
      *'"pressed": false'*|*'"pressed":false'*)
        cnr "the play press was not sent: the point it would use is not the play control ($(printf '%s' "$PLAY" | cut -c1-220)), so playback was not driven and this is the harness, not the app"
        PLAYED=press-not-sent; SKIP=1 ;;
      *'"clicked": true'*|*'"clicked":true'*)
        note "the page pressed its own play control; the reading below is the player's own clock" ;;
      *) cnr "the page could not be asked for a play control, so whether it has one was not measured" ;;
    esac
    sleep 8
    if [ "${SKIP:-0}" = 1 ]; then
      echo "  the state of the player was not read: there was no control to press, so its state says nothing about the download"
    else
    STATE=$(probe "(function(){
      var a=[].slice.call(document.querySelectorAll('audio'));
      return JSON.stringify(a.map(function(e){return {src:(e.currentSrc||e.src||'').split('/').slice(-2).join('/'), paused:e.paused, t:+e.currentTime.toFixed(2), rs:e.readyState};}));
    })()") || STATE="COULD-NOT-ASK"
    echo "  audio elements after 8s with no network: $STATE"
    shot offline-playing
    airplane off
    PLAYED=$(printf '%s' "$STATE" | python3 -c '
import json,sys
try: a=json.load(sys.stdin)
except Exception: print("could-not-read"); raise SystemExit
ok=[e for e in a if (not e.get("paused")) and e.get("t",0)>0.5]
print("playing" if ok else "not-playing")' 2>/dev/null || echo could-not-read)
    case "$PLAYED" in
      playing) echo "PASS: a verse played with the phone in flight mode, so the packaged page really serves it without the network" ;;
      not-playing) fail "no verse played with the phone in flight mode: the download stored nothing the player uses, so 'Available offline' is a claim the package cannot keep" ;;
      *) cnr "whether a verse played could not be read from the page ($STATE)" ;;
    esac
    fi
    fi
  fi
fi

echo "--- the three readings, in one place"
echo "  serviceWorker.controller.scriptURL = $WORKER"
echo "  typeof window.caches = $CACHES"
echo "  offline playback in flight mode = ${PLAYED:-not-run}"
if [ "$CNR" -gt 0 ]; then echo "VERDICT: COULD-NOT-RUN - $CNR thing(s) above could not be measured, so this is not a pass and not a red"; exit 3; fi
if [ "$FAILS" -gt 0 ]; then echo "VERDICT: FAILED - $FAILS row(s) red"; exit 1; fi
echo "VERDICT: PASS - the packaged app plays a downloaded surah with no network"
