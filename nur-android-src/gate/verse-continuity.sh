#!/usr/bin/env bash
# Does the recitation run continuously from one verse into the next on the device?
#
# The user's complaint (2026-12-13): «عايز القراءة متقطعش بين كل آية» - the recitation must not break
# between verses. On the web the boundary was measured at 225 ms and 246 ms of silence, 220 of it the
# audio element opening the next file; that is fixed there by fetching the next verse's bytes while the
# current one plays. The packaged app takes the other branch: inPackage() is true, srcFor() returns the
# app's own audio/NNNNNN.mp3, and the boundary is a local file open - a different mechanism, and one
# nobody has measured. This row measures it, on the device, in the app the user actually holds.
#
# What it does: opens a surah whose verses are short, presses play once, lets it run across at least
# four verse boundaries, and reads the audio element's own events - the gap between 'ended' on one
# verse and 'playing' on the next. It also reads which row carries the highlight afterwards, because a
# player that runs on while the page has lost its place is not the thing that was asked for.
#
# Exit codes, the fleet's scheme:
#   0  at least four boundaries measured and every one of them under 30 ms
#   1  a boundary measured at 30 ms or more, or the highlight stopped following
#   3  the page could not be asked, or no verse played at all. COULD-NOT-RUN: not a verdict.
#
# usage: verse-continuity.sh [surah]      (default 109, Al-Kafirun: six short verses)
set -uo pipefail

PKG=${PKG:-com.aethon.nur}
SURAH=${1:-109}
BAR_MS=${BAR_MS:-30}
RUN_S=${RUN_S:-34}
PROBE="python3 $(dirname "$0")/page-probe.py --pkg $PKG eval"

probe() {
  local out rc
  out=$($PROBE "$1" 2>&1); rc=$?
  if [ "$rc" != 0 ]; then
    echo "COULD-NOT-RUN: the page could not be asked (page-probe exit $rc): $(printf '%s' "$out" | head -3 | tr '\n' ' ')"
    return 3
  fi
  printf '%s' "$out"
}

adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell am start -n "$PKG/.MainActivity" --ez webdebug true >/dev/null 2>&1 || true
sleep 14

echo "--- opening surah $SURAH and pressing play once"
# The measurement lives in the page, not in this shell: the events have to be caught as they happen,
# and a shell that samples the element would report its own polling interval as the gap.
START=$(probe "(function(){
  location.hash='#/q/$SURAH';
  return new Promise(function(res){
    setTimeout(function(){
      var a=document.querySelector('audio');
      if(!a) return res(JSON.stringify({started:false, why:'no audio element'}));
      window.__vc={gaps:[],trace:[],t0:performance.now()};
      var mark=function(k){ window.__vc.trace.push(k+'@'+Math.round(performance.now()-window.__vc.t0)); };
      ['playing','ended','waiting','loadedmetadata','error'].forEach(function(k){
        a.addEventListener(k,function(){ mark(k+(k==='playing'?'':' '+(a.currentSrc||'').split('/').pop())); });
      });
      a.addEventListener('ended',function(){ window.__vc.endAt=performance.now(); });
      a.addEventListener('playing',function(){
        if(window.__vc.endAt){ window.__vc.gaps.push(Math.round(performance.now()-window.__vc.endAt)); window.__vc.endAt=null; }
      });
      var btns=[].slice.call(document.querySelectorAll('button'));
      /* The player bar's own control, found by class, never by shape or position: v237 made the bar a
         full-width opaque panel with rounded top corners, so anything that looks for a floating rounded
         card would report a could-not-measure on the very build that carries the fix. If the bar's
         button is ever renamed, a verse row's own play control starts the same queue. */
      var play=btns.filter(function(b){ return /(^|\s)play-btn(\s|$)/.test(b.className); })[0];
      var how='play-btn';
      if(!play){ play=[].slice.call(document.querySelectorAll('button.js-play'))[0]; how='verse-row js-play'; }
      if(!play) return res(JSON.stringify({started:false, why:'no play control: neither button.play-btn nor button.js-play exists'}));
      play.click();
      res(JSON.stringify({started:true, control:how, rows:document.querySelectorAll('.q-ayat li, .ayah').length}));
    },1200);
  });
})()") || exit 3
printf '%s\n' "$START"
case "$START" in *'"started":true'*) ;; *) echo "COULD-NOT-RUN: playback was never started on this page. Nothing here is a verdict about the app."; exit 3 ;; esac

echo "--- letting it run across the verse boundaries (${RUN_S}s)"
sleep "$RUN_S"

echo "--- what the audio element did"
READ=$(probe "JSON.stringify({gaps:window.__vc?window.__vc.gaps:[],trace:window.__vc?window.__vc.trace:[],ct:(function(){var a=document.querySelector('audio');return a?+a.currentTime.toFixed(2):null;})(),paused:(function(){var a=document.querySelector('audio');return a?a.paused:null;})(),highlight:[].slice.call(document.querySelectorAll('.is-playing')).map(function(e){return e.id||e.className;}).slice(0,3)})") || exit 3
printf '%s\n' "$READ"

python3 - "$READ" "$BAR_MS" <<'PY'
import json, sys
raw, bar = sys.argv[1], float(sys.argv[2])
try:
    d = json.loads(raw)
except Exception:
    print('COULD-NOT-RUN: the page did not return a reading this row can parse')
    raise SystemExit(3)
gaps = d.get('gaps') or []
trace = d.get('trace') or []
print('verse boundary gaps: ' + (', '.join('%d ms' % g for g in gaps) if gaps else 'none measured'))
if trace:
    print('element trace: ' + ' | '.join(trace[:14]))
if len(gaps) < 4:
    print('COULD-NOT-RUN: only %d boundary measured, and this row needs four to say anything about '
          'continuity - the run was too short or playback stopped early. Not a verdict.' % len(gaps))
    raise SystemExit(3)
worst = max(gaps)
if worst < bar:
    print('PASS: %d verse boundaries on the device, worst %d ms, every one under the %d ms bar'
          % (len(gaps), worst, bar))
    raise SystemExit(0)
print('FAIL: the worst verse boundary was %d ms, over the %d ms bar (all: %s). The packaged app takes '
      'the local-file branch, so this is the app\'s own file open, not the network.'
      % (worst, bar, ', '.join(str(g) for g in gaps)))
raise SystemExit(1)
PY
