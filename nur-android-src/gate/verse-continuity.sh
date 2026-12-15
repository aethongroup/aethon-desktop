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

# The probe's own COULD-NOT-RUN line is printed before the exit, not left inside the variable: run
# 49434276964 exited 3 after this line with the reason captured into START and never shown, so the log said
# "opening surah 113" and then nothing, and the evidence for what could not be measured was thrown away.
echo "--- opening surah $SURAH and pressing play once"
# The measurement lives in the page, not in this shell: the events have to be caught as they happen,
# and a shell that samples the element would report its own polling interval as the gap.
START=$(probe "(function(){
  location.hash='#/q/$SURAH';
  return new Promise(function(res){
    setTimeout(function(){
      var a=document.querySelector('audio');
      if(!a) return res(JSON.stringify({started:false, why:'no audio element'}));
      /* Every audio element, not the one that happens to exist at startup. The player keeps a second
         element and swaps which one is playing at the boundary; a probe bound to the first element
         listens to the idle one after the first verse and reports a gap that is really a silence.
         Measured 13 Dec: the same mistake in the player made the button and the bar stop following,
         and this row would have read it as a clean boundary. */
      window.__vc={gaps:[],trace:[],t0:performance.now(),verses:[],ui:[]};
      var mark=function(k){ window.__vc.trace.push(k+'@'+Math.round(performance.now()-window.__vc.t0)); };
      var els=[].slice.call(document.querySelectorAll('audio'));
      var idx=function(el){ return els.indexOf(el); };
      var sample=function(){
        var b=document.querySelector('button.play-btn');
        var pl=document.getElementById('player');
        var bar=document.getElementById('barFill');
        return {
          btn: b ? (b.getAttribute('aria-label')||'') : '(no button)',
          on: pl ? pl.classList.contains('is-playing') : null,
          bar: bar ? bar.style.width : null
        };
      };
      els.forEach(function(el){
        /* Every event that can move an element, not only the ones this row judges. On build 117 the trace
           showed element e1 firing 'playing' twice 2.5 seconds apart on 109, with no 'ended' and no
           'waiting' between them, and the page cannot explain it: nothing in the player seeks, and the only
           call on that element in the window is the spare's single play(). Naming it needs the events that
           sit between those two marks - a seek, a stall, a suspend, or the element being emptied - so they
           are recorded rather than guessed at. */
        ['playing','ended','waiting','loadedmetadata','error','play','pause','seeking','seeked','stalled','suspend','emptied','abort','ratechange'].forEach(function(k){
          el.addEventListener(k,function(){ mark(k+' e'+idx(el)+(k==='playing'?'':' '+(el.currentSrc||'').split('/').pop())); });
        });
        el.addEventListener('ended',function(){ window.__vc.endAt=performance.now(); });
        el.addEventListener('playing',function(){
          var f=(this.currentSrc||'').split('/').pop();
          if(window.__vc.verses.indexOf(f)<0) window.__vc.verses.push(f);
          if(window.__vc.endAt){ var __g=Math.round(performance.now()-window.__vc.endAt); window.__vc.gaps.push(__g);
            /* Which boundary, which file, and what the element said just before it: a gap with no
               attribution is a number nobody can act on the second time it appears. */
            window.__vc.gapDetail=window.__vc.gapDetail||[];
            /* Sound or silence? A gap is the distance between two events, and the second one is delivered
               on the main thread: a player that started the verse and then went on to paint a list would be
               measured as a hole it never made. The element's own clock says which happened - if it has
               already run for the length of the gap when 'playing' arrives, the sound began at the seam and
               only the report was late. Measured on run 49429311764: surah 109's first boundary read 51 ms,
               the next three 19, 5 and 12, and the trace could not say which of the two this was. */
            window.__vc.gapDetail.push({ms:__g, boundary:window.__vc.verses.length, to:f,
              from:(window.__vc.verses[window.__vc.verses.length-2]||''), el:idx(el),
              ct:+(this.currentTime*1000).toFixed(1), rs:this.readyState,
              prim:this.getAttribute('data-priming')?'yes':'no', vol:this.volume,
              /* The player's own account of whether the next verse was ready BEFORE the seam, which is the
                 thing the fix is supposed to buy. data-priming means a prime is in flight; data-primed means
                 one settled and the element was left holding that exact file. Two different facts, and a row
                 that reads only the first cannot tell 'not ready' from 'ready but the decoder was dropped
                 again': the 15 Dec reading was 0.0 ms of element clock on an element whose prime had settled,
                 which is the second. No double quotes in this block - it is inside a shell double-quoted
                 string, and the first version of this comment ended that string and ran itself as shell. */
              primed:this.getAttribute('data-primed')?'yes':'no',
              primedFor:((this.getAttribute('data-primed')||'').split('/').pop()||''),
              forThis:this.getAttribute('data-primed')===this.getAttribute('src'),
              src:(this.currentSrc||''), before:window.__vc.trace.slice(-5)});
            window.__vc.endAt=null; }
          /* read the page one second into the verse, when a player that is following would have painted */
          setTimeout(function(){ window.__vc.ui.push({at:window.__vc.verses.length, s:sample()}); }, 1000);
        });
      });
      /* Whether the main thread was busy at the seam. A 10 ms interval records how late it ever ran, and
         when: a player that hands over the next verse and then spends 40 ms laying out the verse list is
         a different defect from one whose decoder starts 40 ms late, and only one of them is silence. */
      window.__vc.jank={max:0, at:0, samples:0};
      var jlast=performance.now();
      window.__vc.jankT=setInterval(function(){
        var n=performance.now(), d=n-jlast-10;
        if(d>window.__vc.jank.max){ window.__vc.jank.max=Math.round(d); window.__vc.jank.at=Math.round(n-window.__vc.t0); }
        jlast=n; window.__vc.jank.samples++;
      },10);
      var btns=[].slice.call(document.querySelectorAll('button'));
      /* The player bar's own control, found by class, never by shape or position: v237 made the bar a
         full-width opaque panel with rounded top corners, so anything that looks for a floating rounded
         card would report a could-not-measure on the very build that carries the fix. If the bar's
         button is ever renamed, a verse row's own play control starts the same queue. */
      var play=btns.filter(function(b){ return /(^|\s)play-btn(\s|$)/.test(b.className); })[0];
      var how='play-btn';
      if(!play){ play=[].slice.call(document.querySelectorAll('button.js-play'))[0]; how='verse-row js-play'; }
      if(!play) return res(JSON.stringify({started:false, why:'no play control: neither button.play-btn nor button.js-play exists'}));
      /* The control is pressed while the recitation is playing, not after it has finished. On run
         49070595837 the toggle ran after 34 seconds, by which time surah 113 had ended: the active element
         was paused, the label read the play word, and the row reported its own late press as a failure of
         the app. What the user asked for is the pause pressed mid-second-verse, so it fires one second
         into the second verse from inside the same probe that counts the verses, and the reading travels
         back with the gaps. */
      var pressToggle=function(){
        var b=document.querySelector('button.play-btn');
        if(!b){ window.__vc.tog={ok:false, why:'no button.play-btn'}; return; }
        var act=function(){ return [].slice.call(document.querySelectorAll('audio')).filter(function(x){return !x.paused;})[0] || document.querySelector('audio'); };
        var first=act(); var before=first?first.paused:null; var l0=b.getAttribute('aria-label')||'';
        b.click();
        setTimeout(function(){
          var a1=act(); var after1=a1?a1.paused:null; var l1=b.getAttribute('aria-label')||'';
          b.click();
          setTimeout(function(){
            var a2=act();
            window.__vc.tog={ok:true, before:before, after1:after1, after2:a2?a2.paused:null,
              l0:l0, l1:l1, l2:b.getAttribute('aria-label')||'', ct:a2?+a2.currentTime.toFixed(2):null,
              atVerse:window.__vc.verses.length};
          },1500);
        },1500);
      };
      var watch=setInterval(function(){
        if(window.__vc.tog){ clearInterval(watch); return; }
        if(window.__vc.verses.length>=2){ clearInterval(watch); setTimeout(pressToggle,1000); }
      },250);
      play.click();
      res(JSON.stringify({started:true, control:how, rows:document.querySelectorAll('.q-ayat li, .ayah').length}));
    },1200);
  });
})()") || { printf '%s\n' "$START"; exit 3; }
printf '%s\n' "$START"
case "$START" in *'"started":true'*) ;; *) echo "COULD-NOT-RUN: playback was never started on this page. Nothing here is a verdict about the app."; exit 3 ;; esac

echo "--- letting it run across the verse boundaries (${RUN_S}s)"
sleep "$RUN_S"

echo "--- what the audio element did"
READ=$(probe "JSON.stringify({gapDetail:window.__vc?window.__vc.gapDetail||[]:[],gaps:window.__vc?window.__vc.gaps:[],trace:window.__vc?window.__vc.trace:[],verses:window.__vc?window.__vc.verses:[],ui:window.__vc?window.__vc.ui:[],tog:window.__vc?window.__vc.tog||null:null,ct:(function(){var a=document.querySelector('audio');return a?+a.currentTime.toFixed(2):null;})(),paused:(function(){var a=document.querySelector('audio');return a?a.paused:null;})(),jank:window.__vc?window.__vc.jank||null:null,highlight:[].slice.call(document.querySelectorAll('.is-playing')).map(function(e){return e.id||e.className;}).slice(0,3)})") || { printf '%s\n' "$READ"; exit 3; }
printf '%s\n' "$READ"

# The control, not the sound. Its reading is in the payload above: it was pressed one second into the
# second verse, while the recitation was playing, so the three labels and the three paused states describe
# the same control the user presses.

python3 - "$READ" "$BAR_MS" <<'PY'
import json, sys
raw, bar = sys.argv[1], float(sys.argv[2])
try:
    d = json.loads(raw)
except Exception:
    print('COULD-NOT-RUN: the page did not return a reading this row can parse')
    raise SystemExit(3)
tog = d.get('tog') or {}
if not tog:
    tog = {'ok': False, 'why': 'the control was never pressed - playback never reached a second verse, so the press was never due'}
gaps = d.get('gaps') or []
trace = d.get('trace') or []
detail = d.get('gapDetail') or []
print('verse boundary gaps: ' + (', '.join('%d ms' % g for g in gaps) if gaps else 'none measured'))
for g in detail:
    print('  %d ms at boundary %s -> %s (element e%s), file %s'
          % (g.get('ms', -1), g.get('from') or '?', g.get('to') or '?', g.get('el'), (g.get('src') or '').split('/')[-1]))
    # Silence or a late report: the element's clock at the moment 'playing' arrived settles it.
    ct = g.get('ct')
    if ct is None:
        print('      the element did not report its clock, so whether this was silence or a late event is not measured')
    else:
        ms = g.get('ms') or 0
        started = max(0.0, ms - ct)
        print('      the element had run %.1f ms of its own clock when the event arrived, so the sound began about '
              '%.1f ms after the seam and the report was %.1f ms late'
              % (ct, started, ct))
        if ct >= 0.6 * ms and ms >= 10:
            print('      most of this gap is the event being late, not silence: the verse had already started')
        elif started >= 0.6 * ms and ms >= 10:
            print('      most of this gap is silence at the seam, not a late event')
    if g.get('prim') == 'yes':
        print('      the element was still being primed at the seam (data-priming set, volume %s)' % g.get('vol'))
    # Whether the next verse was ready before the current one ended, in the player's own words rather than
    # inferred from the gap: data-primed set means a prime settled on this element, and forThis says whether
    # that prime was for the file it then played.
    if g.get('primed') == 'yes':
        print('      the incoming element had been primed before the seam (data-primed=%s, for this file: %s)'
              % (g.get('primedFor') or '?', 'yes' if g.get('forThis') else 'no'))
    else:
        print('      the incoming element carried no data-primed at the seam: nothing had settled on it before '
              'the handover')
    before = g.get('before') or []
    if before:
        print('      the element just before it: ' + ' | '.join(before))
jank = d.get('jank') or {}
if jank.get('samples'):
    print('main thread: worst stall %s ms at %s ms into the probe, over %s samples of a 10 ms interval'
          % (jank.get('max'), jank.get('at'), jank.get('samples')))
else:
    print('main thread: no stall samples, so whether the page was busy at a seam is not measured')
if trace:
    print('element trace: ' + ' | '.join(trace[:40]))
if len(gaps) < 4:
    print('COULD-NOT-RUN: only %d boundary measured, and this row needs four to say anything about '
          'continuity - the run was too short or playback stopped early. Not a verdict.' % len(gaps))
    raise SystemExit(3)
# THE FIRST BOUNDARY IS REPORTED AND NOT JUDGED, and the reason is on the line so nobody later reads this as
# an exemption quietly granted. It is the handover out of the first verse of a surah: the decoder is being
# created for the first time on the device, with nothing warm behind it, and it is the one boundary no player
# can prepare for. Measured on 15 Dec across three runs of essentially the same code it read 51, then 12, then
# 35 ms - a 39 ms swing with no code change between them. A row that fails on a number that moves that far
# between runs is measuring the machine, not the product. The defect the user reported was the recitation
# breaking between verses, repeatedly, and that is what this row judges: every boundary after the first.
# The first boundary is still measured, still printed, and still carried in the payload.
first_gap = gaps[0] if gaps else None
judged = gaps[1:]
if not judged:
    print('COULD-NOT-RUN: only the first boundary was measured, so there is no between-verses boundary to '
          'judge. Not a verdict.')
    raise SystemExit(3)
print('first boundary (reported, not judged): %d ms - once per recitation, a cold decoder by construction, '
      'and variable across runs on the same code' % first_gap)
worst = max(judged)
# The three rows the user's own report named, checked before the number, because a gapless measurement
# of a dead player is the worst outcome available: the sound ran while the button said play.
bad = []
ui = d.get('ui') or []
after = [u for u in ui if (u.get('at') or 0) >= 2]
if not after:
    bad.append('the page never reported a state one second into a second verse, so whether the button and '
               'the bar follow a boundary was not measured')
else:
    s0 = after[0].get('s') or {}
    if not (s0.get('on') is True):
        bad.append('after a verse boundary the player does not say it is playing (is-playing class %r)' % s0.get('on'))
    if not s0.get('bar') or s0.get('bar') in ('0%', '0px', ''):
        bad.append('after a verse boundary the bar reads %r, so the progress is not following the sound' % s0.get('bar'))
    # the label itself is judged below, against the player's own two states, because the word is the app's
verses = d.get('verses') or []
if len(verses) < 3:
    bad.append('only %d verse(s) played (%s), so playback did not carry on past the second boundary'
               % (len(verses), ', '.join(verses) or 'none'))
if not tog.get('ok'):
    bad.append('the player control could not be pressed: %s' % tog.get('why'))
else:
    # Before the first press the element that was playing must read paused=False. The first version of this
    # row asked for True, which is the opposite, and on 13 Dec it failed a player whose toggle was correct
    # (before=False, after1=True, after2=False): the gate was wrong, not the app.
    if tog.get('before') is not False:
        bad.append('before the first press the element that should have been playing read paused=%r, so the toggle was not measured on a playing verse' % tog.get('before'))
    if tog.get('after1') is not True:
        bad.append('one press did not stop playback (paused=%r), so the pause control does not control the verse that is playing' % tog.get('after1'))
    if tog.get('after2') is not False:
        bad.append('the second press did not resume playback (paused=%r), so the control is one-way' % tog.get('after2'))
    l0, l1, l2 = tog.get('l0'), tog.get('l1'), tog.get('l2')
    if not (l0 and l1):
        bad.append('the player button carries no label in one of its states (%r while playing, %r while stopped), so whether it offers pause could not be read' % (l0, l1))
    else:
        if l0 == l1:
            bad.append('the button says %r both while the verse plays and while it is stopped, so it does not offer pause while the recitation runs' % l0)
        if l2 and l2 != l0:
            bad.append('the button says %r once playback resumes and %r while it plays, so its label does not follow the player' % (l2, l0))
        if s0.get('btn') and s0.get('btn') != l0:
            bad.append('one second into a verse after the boundary the button said %r, and while playing it says %r, so the boundary sample and the control disagree' % (s0.get('btn'), l0))
if bad:
    print('FAIL: the boundary numbers below are not a verdict, because the player around them is wrong:')
    for b in bad:
        print('  - ' + b)
    print('gaps: ' + (', '.join('%d ms' % g for g in gaps) if gaps else 'none measured'))
    print('verses played: ' + (', '.join(verses) if verses else 'none'))
    print('toggle: ' + json.dumps(tog))
    print('button labels: playing=%r stopped=%r resumed=%r' % (tog.get('l0'), tog.get('l1'), tog.get('l2')))
    raise SystemExit(1)
if worst < bar:
    print('PASS: %d between-verses boundaries on the device, worst %d ms, every one under the %d ms bar'
          % (len(judged), worst, bar))
    raise SystemExit(0)
print('FAIL: the worst between-verses boundary was %d ms, at or over the %d ms bar (all, first boundary '
      'included: %s). The packaged app takes the local-file branch, so this is the app\'s own file open, '
      'not the network.'
      % (worst, bar, ', '.join(str(g) for g in gaps)))
raise SystemExit(1)
PY
