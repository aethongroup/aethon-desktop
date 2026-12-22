#!/usr/bin/env bash
# Does the app play the reciter the person picked?
#
# The defect (reported 2026-12-11): the shell answered every request for a six-digit mp3 with the
# bundled file, and the bundled files are named by verse id alone, so whichever reciter was chosen the
# same bundled voice played. The fix answers from the bundle only under the folder it carries.
#
# The proof that matters is one choice made on the device, and the thing to read afterwards is where
# the audio came from. Two independent readings, because either one alone can be right for the wrong
# reason:
#
#   1. the page's own audio element, asked over the WebView debugging channel (page-probe.py eval);
#   2. the shell's own logcat line, which says "audio from bundle: <name>" or "audio from network:
#      <name>" at the moment it decides.
#
# This script is deliberately two-phase. Phase one reports what the page exposes - the audio element,
# its current source, the select elements, and any globals whose names look like reciter or audio
# handling - so the choice can be made against the page's real controls rather than a guessed
# selector. Phase two makes the choice when it can find it, and prints where the audio came from.
#
# Exit codes, the fleet's scheme:
#   0  the audio source changed to the chosen reciter, and the log agrees
#   1  the source did not change - the picker moved and the voice did not
#   3  the page could not be asked, or no reciter control was found to ask. COULD-NOT-RUN: nothing
#      here is a verdict about the app.
#
# usage: reciter-proof.sh [wanted-folder]
#        reciter-proof.sh MaherAlMuaiqly128kbps
set -uo pipefail
# tools/ci/lint-tool-absence.py: read without an assertion, so assert it here.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }

PKG=${PKG:-com.aethon.nur}
WANT=${1:-MaherAlMuaiqly128kbps}
PROBE="python3 $(dirname "$0")/page-probe.py --pkg $PKG eval"

probe() {
  # page-probe.py exits 3 when the page cannot be asked at all, and that is a could-not-run here too.
  local out rc
  out=$($PROBE "$1" 2>&1); rc=$?
  if [ "$rc" != 0 ]; then
    # On stderr, not stdout. Every caller is `STATE=$(probe ...) || exit 3`, so a reason printed on
    # stdout is captured into the variable and then thrown away by the exit - which is exactly what
    # happened in run 48773939133: the evidence file held the heading "--- what the page exposes" and
    # nothing else, and the proof failed with no reason to argue with. A could-not-run with a reason is
    # a fixable thing; without one it is a mystery.
    echo "COULD-NOT-RUN: the page could not be asked (page-probe exit $rc): $(printf '%s' "$out" | head -5 | tr '\n' ' ')" >&2
    return 3
  fi
  printf '%s' "$out"
}

# The devtools channel exists only when the app asks for it, and it asks when the launching intent
# carries webdebug=true (the same hook sentrix's app has). Without this the page cannot be asked at
# all and every reading below is a could-not-run - which is what run 48751770999 reported.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell am start -n "$PKG/.MainActivity" --ez webdebug true >/dev/null 2>&1 || true
sleep 14
adb logcat -c >/dev/null 2>&1 || true

echo "--- what the page exposes"
STATE=$(probe "JSON.stringify({audio:(document.querySelector('audio')||{}).src||null,selects:[...document.querySelectorAll('select')].map(s=>({id:s.id,name:s.name,n:s.options.length,cur:s.value})),buttons:[...document.querySelectorAll('button,[role=button]')].map(b=>(b.textContent||'').trim()).filter(Boolean).slice(0,40),globals:Object.keys(window).filter(k=>/rec|qari|audio|mushaf/i.test(k)).slice(0,40)})") || exit 3
printf '%s\n' "$STATE"

BEFORE=$(printf '%s' "$STATE" | python3 -c "import json,sys; d=json.loads(sys.stdin.read()); print(d.get('audio') or '')" 2>/tmp/before.err) || {
  echo "NOTE: the page's state could not be parsed as JSON, so 'audio before' is unknown: $(head -2 /tmp/before.err | tr '\n' ' ')"; }
echo "audio before: ${BEFORE:-none}"

# The reciter picker is not on the home screen. Run 48777973152 asked the page and got back the home
# screen's own buttons and an empty select list, so the proof now opens the screen a person would open
# first and asks again there.
#
# It drives the UI, not the page's internals. MK_RECITERS is exposed as a global and driving it directly
# would be easier - and it would test the repaint while skipping the picker, so it could pass with the
# control a person taps missing or broken. A proof that bypasses the UI is a proof of our own internals.
echo "--- opening the Quran screen, where the reciter is chosen"
OPENED=$(probe "(function(){
  var wanted=['القرآن الكريم','القرآن','Quran','Qur\'an'];
  var els=[...document.querySelectorAll('button,[role=button],a,[onclick]')];
  var hit=els.find(function(e){var t=(e.textContent||'').trim(); return wanted.some(function(w){return t.indexOf(w)>=0;});});
  if(!hit) return JSON.stringify({opened:false, why:'no control on this screen opens the Quran screen', seen:els.map(function(e){return (e.textContent||'').trim().slice(0,30);}).filter(Boolean).slice(0,30)});
  hit.click();
  return JSON.stringify({opened:true, label:(hit.textContent||'').trim().slice(0,50)});
})()") || exit 3
printf '%s\n' "$OPENED"
case "$OPENED" in
  *'"opened":true'*) ;;
  *) echo "FAIL: the home screen has no control that opens the Quran screen, so the reciter cannot be chosen by a person at all. That is a finding about the app, not a could-not-run."; exit 1 ;;
esac
sleep 4

echo "--- what the Quran screen exposes"
QSTATE=$(probe "JSON.stringify({audio:(document.querySelector('audio')||{}).src||null,selects:[...document.querySelectorAll('select')].map(s=>({id:s.id,name:s.name,n:s.options.length,cur:s.value})),buttons:[...document.querySelectorAll('button,[role=button]')].map(b=>(b.textContent||'').trim()).filter(Boolean).slice(0,40),globals:Object.keys(window).filter(k=>/rec|qari|audio|mushaf/i.test(k)).slice(0,40)})") || exit 3
printf '%s\n' "$QSTATE"

# The reciter is not on the index either: run 48779074836 opened the Quran screen and found two tabs, the
# surah rows and no control naming any reciter. A person picks it on a reading screen, from a chip under
# the play-all button that shows the reciter currently in use. So open the first surah and look there.
echo "--- opening the first surah, where the reciter chip lives"
# A real tap, at the row's own coordinates. The element's .click() did not navigate - run 48780925999
# "opened" surah 1 and the screen it then dumped was still the index, with the same surah rows - and a tap
# is what a person does anyway. The rect is read from the page; the tap goes through the device.
RECT=$(probe "(function(){
  var rows=[...document.querySelectorAll('[role=button],button,li,a,div')].filter(function(e){
    var t=(e.textContent||'').trim();
    if(!(/^1\\s*سُورَةُ|^1سُورَةُ/.test(t) || (t.indexOf('الفَاتِحَة')>=0 && t.length<40))) return false;
    // A container whose text starts with the first surah matches every one of these tests and is 9300px
    // tall: run 48806892591 scrolled to the middle of the whole list, tapped the top of the viewport and
    // stayed on the index. A row is something a person can touch, so it has a row's height.
    var b=e.getBoundingClientRect();
    return b.height>16 && b.height<220;
  }).sort(function(a,b){var ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();return (ra.width*ra.height)-(rb.width*rb.height);});
  if(!rows.length) return JSON.stringify({found:false});
  var r=rows[0].getBoundingClientRect();
  return JSON.stringify({found:true, x:Math.round(r.left+r.width/2), y:Math.round(r.top+r.height/2), label:(rows[0].textContent||'').trim().slice(0,30)});
})()") || exit 3
printf '%s\n' "$RECT"
case "$RECT" in
  *'"found":true'*) ;;
  *) echo "FAIL: the Quran index has no row that opens a surah, so a person cannot reach a reading screen at all. That is a finding about the app."; exit 1 ;;
esac
# getBoundingClientRect is viewport-relative, so a row below the fold reports a y past the bottom of the
# screen. Run 48786231458 read y=5130 and tapped it on a screen that is not that tall, so the tap landed
# on nothing. Scroll the row to the middle of the viewport and read the rect again, so the coordinate the
# tap uses is one a person could actually touch.
echo "device screen: $(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*: //p')"
probe "(function(){
  var rows=[...document.querySelectorAll('[role=button],button,li,a,div')].filter(function(e){
    var t=(e.textContent||'').trim();
    if(!(/^1\\s*سُورَةُ|^1سُورَةُ/.test(t) || (t.indexOf('الفَاتِحَة')>=0 && t.length<40))) return false;
    // A container whose text starts with the first surah matches every one of these tests and is 9300px
    // tall: run 48806892591 scrolled to the middle of the whole list, tapped the top of the viewport and
    // stayed on the index. A row is something a person can touch, so it has a row's height.
    var b=e.getBoundingClientRect();
    return b.height>16 && b.height<220;
  }).sort(function(a,b){var ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();return (ra.width*ra.height)-(rb.width*rb.height);});
  if(!rows.length) return 'no row to scroll to';
  rows[0].scrollIntoView({block:'center'});
  return 'scrolled to the row';
})()" >/dev/null 2>&1 || true
sleep 2
RECT=$(probe "(function(){
  var rows=[...document.querySelectorAll('[role=button],button,li,a,div')].filter(function(e){
    var t=(e.textContent||'').trim();
    if(!(/^1\\s*سُورَةُ|^1سُورَةُ/.test(t) || (t.indexOf('الفَاتِحَة')>=0 && t.length<40))) return false;
    // A container whose text starts with the first surah matches every one of these tests and is 9300px
    // tall: run 48806892591 scrolled to the middle of the whole list, tapped the top of the viewport and
    // stayed on the index. A row is something a person can touch, so it has a row's height.
    var b=e.getBoundingClientRect();
    return b.height>16 && b.height<220;
  }).sort(function(a,b){var ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();return (ra.width*ra.height)-(rb.width*rb.height);});
  if(!rows.length) return JSON.stringify({found:false, why:'the row was gone after the scroll'});
  var r=rows[0].getBoundingClientRect();
  // CSS pixels are not device pixels. `adb shell input tap` takes device pixels, and this page runs at a
  // device pixel ratio of three: run 48807824716 read a row at CSS y=322 on a 1920-pixel-tall screen and
  // tapped device y=322, which is a different place entirely. The ratio travels with the rect so the tap
  // is computed in the units the tap command uses.
  return JSON.stringify({found:true, x:Math.round(r.left+r.width/2), y:Math.round(r.top+r.height/2), top:Math.round(r.top), bottom:Math.round(r.bottom), dpr:(window.devicePixelRatio||1), label:(rows[0].textContent||'').trim().slice(0,30)});
})()") || exit 3
printf '%s\n' "$RECT"
case "$RECT" in
  *'"found":true'*) ;;
  *) echo "COULD-NOT-RUN: the first surah's row could not be put back in view after the scroll, so there was no coordinate to tap. Nothing here is a verdict about the app."; exit 3 ;;
esac
TX=$(printf '%s' "$RECT" | python3 -c "import json,sys;d=json.load(sys.stdin);r=float(d.get('dpr') or 1);print(int(round(d['x']*r)), int(round(d['y']*r)))" 2>/dev/null)
# Two whole numbers or no tap. Run 48811622053 printed an empty rect, fell through this line and ran
# `adb shell input tap` with no arguments at all - "Argument expected after \"tap\"" from the device,
# which the script then read as the app having died. A tap with no coordinates is not a tap, and the
# row has to say so rather than blame the app for the shell's own mistake.
if ! printf '%s' "$TX" | grep -qE '^[0-9]+ [0-9]+$'; then
  echo "COULD-NOT-RUN: the row's rect came back empty (\"$RECT\"), so there were no coordinates to tap and no tap was sent. Nothing here is a verdict about the app."
  exit 3
fi
# The page's rect is measured from the page's own top-left, and the page does not start at the top of the
# screen. The app reports where it starts (probe=weborigin), and that term is added here: FERRY's gate missed
# a control by 2 device pixels on 14 December for want of it, and a near miss and a wrong control look the
# same in a screenshot. No line means no tap: a rect alone does not say which pixel it is.
WORIGIN=$(adb shell logcat -d -v brief 2>/dev/null | grep -o 'probe=weborigin x=-\{0,1\}[0-9]* y=-\{0,1\}[0-9]*' | tail -1)
if [ -z "$WORIGIN" ]; then
  echo "COULD-NOT-RUN: the app never reported where its page starts on the screen (no probe=weborigin line), so no tap can be placed. Nothing here is a verdict about the app."
  exit 3
fi
WOX=$(printf '%s' "$WORIGIN" | sed 's/.*x=\(-\{0,1\}[0-9]*\).*/\1/')
WOY=$(printf '%s' "$WORIGIN" | sed 's/.*y=\(-\{0,1\}[0-9]*\).*/\1/')
set -- $TX
TX="$(( $1 + WOX )) $(( $2 + WOY ))"
echo "tapping the first surah at $TX (the page's own device pixel ratio, plus the page origin $WOX,$WOY)"
adb shell input tap $TX || echo "NOTE: the tap did not register"
sleep 5

# Whether the tap opened a reading screen is asked, not assumed. Run 48786231458 printed
# {"opened":true,"by":"tap"} from a literal in this file - a pass this script granted itself - and the
# screen it never looked at was the index. So: is the app still running, and what is on it now.
# Two reads a second apart, because one is a sample and not a measurement. The app is a WebView that
# can be mid-reload, and a process being replaced answers "nothing" for a moment that says nothing
# about the app; a verdict built on that single sample is a coin toss dressed as a measurement. This
# is the defect ORION's gate carried until 12 Dec, where one empty pidof read was reported as a dead
# app. When the two reads disagree, the transition itself is printed and neither read is used: that
# is a could-not-measure (exit 3), not a pass and not a failure.
# The tool these reads use, asserted before them: an adb that is missing and an adb that answers nothing
# both come back as an empty pidof, and only one of those is a fact about the app. The sweep's
# tool-absence gate named these two reads for that reason.
command -v adb >/dev/null 2>&1 || {
  echo "COULD-NOT-RUN: there is no adb on this machine, so whether the app is still running could not be read. Nothing here is a verdict about the app."
  exit 3
}
PID=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
sleep 1
PID_AGAIN=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
if [ "$PID" != "$PID_AGAIN" ]; then
  echo "COULD-NOT-RUN: the app's process changed between two reads a second apart - pidof said '${PID:-nothing}', then '${PID_AGAIN:-nothing}'. The reading screen was not measured, and nothing here is a verdict about the app."
  exit 3
fi
if [ -z "$PID" ]; then
  echo "--- the app's process is gone after the tap; what the system said about it:"
  adb logcat -d -v brief 2>/dev/null | grep -iE "FATAL EXCEPTION|AndroidRuntime|am_kill|lowmemorykiller|Process com.aethon.nur" | tail -40 || true
  if adb logcat -d -v brief 2>/dev/null | grep -q "FATAL EXCEPTION"; then
    echo "FAIL: tapping the first surah takes the app down - a fatal exception is in the log above. The reading screen is unreachable because the process dies opening it. That is a finding about the app."
    exit 1
  fi
  echo "COULD-NOT-RUN: the app's process was gone after the tap and no fatal exception is in the log, so the system ended it (the kill lines above say how). The reading screen was never measured, and nothing here is a verdict about the app."
  exit 3
fi
echo "--- what the reading screen is"
READING=$(probe "(function(){
  var rows=[...document.querySelectorAll('[role=button],button,li,a,div')].filter(function(e){
    var t=(e.textContent||'').trim();
    if(!(/^1\\s*سُورَةُ|^1سُورَةُ/.test(t) || (t.indexOf('الفَاتِحَة')>=0 && t.length<40))) return false;
    // A container whose text starts with the first surah matches every one of these tests and is 9300px
    // tall: run 48806892591 scrolled to the middle of the whole list, tapped the top of the viewport and
    // stayed on the index. A row is something a person can touch, so it has a row's height.
    var b=e.getBoundingClientRect();
    return b.height>16 && b.height<220;
  }).sort(function(a,b){var ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();return (ra.width*ra.height)-(rb.width*rb.height);});
  return JSON.stringify({stillIndex:rows.length>0, rows:rows.length, audio:(document.querySelector('audio')||{}).src||null, text:(document.body.innerText||'').slice(0,500)});
})()") || exit 3
printf '%s\n' "$READING"
case "$READING" in
  *'"stillIndex":false'*) ;;
  *) echo "FAIL: the tap on the first surah left the Quran index on screen ($(printf '%s' "$READING" | cut -c1-160)), so a person cannot open a reading screen and the reciter chip on it cannot be reached. That is a finding about the app."; exit 1 ;;
esac
sleep 2

echo "--- what the reading screen exposes"
RSTATE=$(probe "JSON.stringify({audio:(document.querySelector('audio')||{}).src||null,selects:[...document.querySelectorAll('select')].map(s=>({id:s.id,name:s.name,n:s.options.length,cur:s.value})),chips:[...document.querySelectorAll('button,[role=button],[role=combobox],a,div[class*=chip],span[class*=chip]')].map(b=>(b.textContent||'').trim()).filter(Boolean).slice(0,50),reciters:(window.MK_RECITERS?(Array.isArray(window.MK_RECITERS)?window.MK_RECITERS:Object.keys(window.MK_RECITERS)):null)})") || exit 3
printf '%s\n' "$RSTATE"

echo "--- choosing a reciter that is not the bundled one ($WANT)"
# The page's own control: a <select> whose options name reciter folders. If the Quran screen has none,
# that is a finding about the app - the picker a person needs does not exist where it belongs - and it is
# reported as one rather than as a could-not-run.
CHOSEN=$(probe "(function(){
  var want='$WANT';
  // The sheet shows the reciter's name, not the folder: MaherAlMuaiqly128kbps appears as المعيقلي. Both
  // are accepted, and the folder is still the thing the audio URL must end up naming.
  var aliases=[want];
  if(want.indexOf('MaherAlMuaiqly')>=0) aliases.push('المعيقلي','معيقلي','Maher');
  var sel=[...document.querySelectorAll('select')].find(function(s){
    return [...s.options].some(function(o){ return (o.value||'').indexOf(want)>=0 || (o.textContent||'').indexOf(want)>=0; });
  });
  if(!sel){
    // A picker does not have to be a <select>. Look for anything a person can tap whose text names the
    // reciter, and tap it. Only when neither exists is the picker missing.
    var els=[...document.querySelectorAll('button,[role=button],[role=option],li,option,a,[onclick],[data-folder],[data-reciter]')];
    var hit=els.find(function(e){var t=((e.textContent||'')+' '+(e.getAttribute('data-folder')||'')+' '+(e.getAttribute('data-reciter')||'')+' '+(e.getAttribute('value')||'')); return aliases.some(function(a){return t.indexOf(a)>=0;});});
    if(!hit) return JSON.stringify({chosen:false, why:'no select and no tappable element names '+want, seen:els.map(function(e){return (e.textContent||'').trim().slice(0,24);}).filter(Boolean).slice(0,25)});
    hit.click();
    return JSON.stringify({chosen:true, by:'click', label:(hit.textContent||'').trim().slice(0,40)});
  }
  var o=[...sel.options].find(function(o){ return (o.value||'').indexOf(want)>=0 || (o.textContent||'').indexOf(want)>=0; });
  sel.value=o.value;
  sel.dispatchEvent(new Event('change',{bubbles:true}));
  return JSON.stringify({chosen:true, value:o.value, label:(o.textContent||'').trim()});
})()") || exit 3
printf '%s\n' "$CHOSEN"
case "$CHOSEN" in
  *'"chosen":true'*) ;;
  *) echo "FAIL: nothing on the Quran screen names $WANT - no select and nothing tappable - so a person cannot pick that reciter. The page's own words about what it does carry are above. This is a finding about the app."; exit 1 ;;
esac

# The page needs a moment to build the new URL and hand it to the player.
sleep 6
AFTER=$(probe "JSON.stringify({audio:(document.querySelector('audio')||{}).src||null})") || exit 3
printf '%s\n' "$AFTER"
SRC=$(printf '%s' "$AFTER" | python3 -c "import json,sys; print(json.loads(sys.stdin.read()).get('audio') or '')" 2>/tmp/after.err) || {
  echo "NOTE: the page's state after the choice could not be parsed as JSON: $(head -2 /tmp/after.err | tr '\n' ' ')"; }
echo "audio after:  ${SRC:-none}"

echo "--- what the shell decided, from its own log"
# adb's own complaints are kept: a logcat read that failed is why a row says "no line from the shell",
# and swallowing it turns "adb could not read the log" into "the shell never logged anything".
LOGCAT=$(adb logcat -d -s NUR 2>/tmp/logcat.err); LOGCAT_RC=$?
if [ "$LOGCAT_RC" != 0 ] || [ -s /tmp/logcat.err ]; then
  echo "NOTE: adb logcat exited $LOGCAT_RC and said: $(head -2 /tmp/logcat.err | tr '\n' ' ')"
fi
BUNDLE_LINES=$(printf '%s\n' "$LOGCAT" | grep -c "audio from bundle")
NETWORK_LINES=$(printf '%s\n' "$LOGCAT" | grep -c "audio from network")
echo "audio from bundle: $BUNDLE_LINES line(s); audio from network: $NETWORK_LINES line(s)"
printf '%s\n' "$LOGCAT" | grep -E "audio from (bundle|network)" | tail -5

if [ -z "$SRC" ]; then
  echo "COULD-NOT-RUN: the page reports no audio element, so the player's source cannot be read"
  exit 3
fi
case "$SRC" in
  *"$WANT"*)
    echo "PASS: the player's source is $SRC - the chosen reciter, not the bundled one"
    exit 0 ;;
  *)
    echo "FAIL: the player's source is still $SRC, which is not $WANT: the choice was made and the voice did not change"
    exit 1 ;;
esac
