#!/usr/bin/env bash
# Render a known Arabic word in the fonts and sizes the console actually uses, and fail when the letters
# are not joined - and prove the guard that keeps them joined is doing something.
#
# Two defects, one class. On 2026-12-11 the login placeholders read as "البا سور د": every letter
# correct, the word broken. The cause was not letter-spacing, as first assumed - Chromium does not track
# inside a shaped Arabic run, measured at 55.55 px with 0 px, 2.24 px and 3 px tracking alike. The cause
# was input,textarea carrying ui-monospace: a monospace face gives every glyph its own fixed cell, so
# Arabic loses its joins. Tracking does still land on the gaps BETWEEN Arabic words (129.66 px plain vs
# 123.66 px under the guard), which is what the guard removes.
#
# The test is shaping, not text. A shaped Arabic word is narrower than the sum of its isolated letters
# (about 0.71 in a normal sans face); an unshaped one is exactly 1.00, because each letter sits in its
# own cell. So: measure the word, measure the letters one by one, require a ratio below 0.90.
#
# The guard half is a control, not a screenshot: the same page is measured twice, once as served and
# once with the guard block removed. The guard fixture must be flat in the first and must NOT be flat in
# the second. If it is flat in both, the fixture cannot fail and this exits 3 rather than claiming a pass.
#
# usage: tools/arabic-join-check.sh [url]
# exit:  0 pass, 1 fail, 3 could not measure (so the answer is not known)
set -euo pipefail
URL=${1:-https://sentrix.aethongroup.workers.dev}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
command -v google-chrome >/dev/null || { echo "COULD-NOT-RUN: no google-chrome, so nothing was rendered"; exit 3; }
curl -fsS -m 30 -o "$TMP/page.html" "$URL/?cb=$(date +%s)"

python3 - "$TMP/page.html" "$TMP/probe.html" "$TMP/control.html" <<'PY'
import re, sys
src, out_probe, out_control = sys.argv[1], sys.argv[2], sys.argv[3]
page = open(src, encoding='utf-8').read()

PROBE = r'''<script>(function(){
  function run(){
    try{
      document.documentElement.lang='ar'; document.documentElement.dir='rtl';
      var W='\u0627\u0644\u0628\u0627\u0633\u0648\u0631\u062f';
      var P='\u0627\u0644\u0628\u0627\u0633\u0648\u0631\u062f \u0643\u0644\u0645\u0629';
      var cv=document.createElement('canvas').getContext('2d');
      function ratio(font){
        cv.font=font; var w=cv.measureText(W).width;
        var sum=[].reduce.call(W,function(a,c){return a+cv.measureText(c).width;},0);
        return sum>0? w/sum : 1;
      }
      function fontOf(cs){ return cs.fontStyle+' '+cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily; }
      function textWidth(el){
        try{ var r=document.createRange(); r.selectNodeContents(el); var b=r.getBoundingClientRect();
             if(b.width>0) return b.width; }catch(e){}
        return el.getBoundingClientRect().width;
      }
      function mk(tag, cls){
        var e=document.createElement(tag);
        if(cls) e.className=cls;
        if(tag==='input') e.setAttribute('placeholder',W); else e.textContent=W;
        e.style.cssText='position:absolute;left:0;top:0;opacity:0;pointer-events:none';
        document.body.appendChild(e); return e;
      }
      var surfaces=[['input',mk('input',null)],['textarea',mk('textarea',null)],
                    ['button',mk('button',null)],['button.g',mk('button','g')],
                    ['span.mut',mk('span','mut')],['span.failed',mk('span','failed')],
                    ['div.br',mk('div','br')]];
      var out={surfaces:[],guard:{}};
      surfaces.forEach(function(pair){
        var name=pair[0], e=pair[1], cs=getComputedStyle(e);
        var w1=textWidth(e), ls=cs.letterSpacing;
        e.style.letterSpacing='normal'; var w2=textWidth(e); e.style.letterSpacing=ls;
        out.surfaces.push({surface:name, font:fontOf(cs), ratio:Math.round(ratio(fontOf(cs))*1000)/1000,
                           letterSpacing:ls, widthWithSpacing:Math.round(w1*100)/100,
                           widthNoSpacing:Math.round(w2*100)/100});
      });
      function phrase(track){
        var s=document.createElement('span');
        s.textContent=P; s.style.cssText='position:absolute;left:0;top:0;opacity:0;letter-spacing:'+track;
        document.body.appendChild(s); var w=textWidth(s); s.remove(); return Math.round(w*100)/100;
      }
      out.guard={tracked:phrase('3px'), plain:phrase('normal')};
      // The rule that caused this, named at the rule: a monospace stack that WINS on an Arabic
      // surface. Winning is the condition, not merely matching - input,textarea carries ui-monospace in
      // the base rule and is overridden under html[lang=ar], so a matching-only scan would go red on a
      // healthy page. Remove the override and this fires, which is what makes it a check.
      var mono=/monospace|ui-monospace|menlo|consolas|courier|monaco|sf mono/i, hits=[];
      for (var si=0; si<document.styleSheets.length; si++){
        var rules; try{ rules=document.styleSheets[si].cssRules; }catch(e){ continue; }
        for (var ri=0; ri<rules.length; ri++){
          var rule=rules[ri];
          if(!rule.style || !rule.selectorText) continue;
          var ff=rule.style.fontFamily||rule.style.font||'';
          if(!mono.test(ff)) continue;
          var reaches=false;
          surfaces.forEach(function(pair){ try{
            if(pair[1].matches(rule.selectorText) && mono.test(getComputedStyle(pair[1]).fontFamily)) reaches=true;
          }catch(e){} });
          if(reaches) hits.push({selector:rule.selectorText, font:ff});
        }
      }
      out.monospace=hits;
      var pre=document.createElement('pre'); pre.id='ajr'; pre.textContent=JSON.stringify(out);
      document.body.appendChild(pre); document.title='ajr-done';
    }catch(err){
      var pre=document.createElement('pre'); pre.id='ajr';
      pre.textContent=JSON.stringify({error:String(err&&err.message||err)});
      document.body.appendChild(pre); document.title='ajr-error';
    }
  }
  if(document.readyState==='complete') setTimeout(run,0);
  else window.addEventListener('load',function(){ setTimeout(run,0); });
})();</script>'''

GUARD = re.compile(r'html\[lang\^="ar"\] \*,\s*html\[dir="rtl"\] \*,\s*\[lang\^="ar"\] \*,\s*\[dir="rtl"\]\s*\*\s*\{[^}]*\}')
if not GUARD.search(page):
    print('COULD-NOT-RUN: the served page carries no Arabic tracking guard, so there is nothing to prove')
    sys.exit(3)
i = page.find('<head>')
if i < 0:
    print('COULD-NOT-RUN: the page has no head to hook'); sys.exit(3)
open(out_probe, 'w', encoding='utf-8').write(page[:i+6] + PROBE + page[i+6:])
open(out_control, 'w', encoding='utf-8').write(GUARD.sub('', page[:i+6] + PROBE + page[i+6:], count=1))
PY

render () { timeout 110 google-chrome --headless=new --disable-gpu --no-sandbox --virtual-time-budget=8000 \
  --dump-dom "file://$1" > "$2" 2>/dev/null || true; }
render "$TMP/probe.html"   "$TMP/dom-probe.html"
render "$TMP/control.html" "$TMP/dom-control.html"

python3 - "$TMP/dom-probe.html" "$TMP/dom-control.html" <<'PY'
import json, re, sys
def read(path):
    d = open(path, encoding='utf-8', errors='replace').read()
    m = re.search(r'<pre id="ajr">(.*?)</pre>', d, re.S)
    if not m: return None
    raw = m.group(1).replace('&quot;','"').replace('&amp;','&').replace('&lt;','<').replace('&gt;','>')
    try: return json.loads(raw)
    except Exception: return None
served, control = read(sys.argv[1]), read(sys.argv[2])
if not served or 'error' in served:
    print('COULD-NOT-RUN: the probe never produced a reading (%s)' % served); sys.exit(3)
bad = []
for r in served['surfaces']:
    if r['ratio'] >= 0.90:
        bad.append('%-12s NOT SHAPED  ratio %.3f  %s' % (r['surface'], r['ratio'], r['font']))
    if abs(r['widthWithSpacing'] - r['widthNoSpacing']) > 0.5:
        bad.append('%-12s SPACED      %s widens the word %.2f -> %.2f px' % (r['surface'], r['letterSpacing'], r['widthNoSpacing'], r['widthWithSpacing']))
    print('  %-12s ratio %.3f  spacing %-8s  %s' % (r['surface'], r['ratio'], r['letterSpacing'], r['font']))
for h in served.get('monospace') or []:
    bad.append('monospace    RULE REACHES ARABIC TEXT  %s { font-family: %s }' % (h['selector'], h['font']))
if served.get('monospace'):
    print('  monospace    %d rule(s) put a monospace face on an Arabic surface' % len(served['monospace']))
else:
    print('  monospace    no monospace rule reaches an Arabic surface')
g = served['guard']
print('  guard        phrase with 3px tracking %.2f px, plain %.2f px' % (g['tracked'], g['plain']))
if abs(g['tracked'] - g['plain']) > 0.5:
    bad.append('guard        INEFFECTIVE  tracking still widens Arabic words: %.2f vs %.2f px' % (g['tracked'], g['plain']))
if not control or 'error' in control:
    print('COULD-NOT-RUN: the control page produced no reading, so the guard fixture is unproven'); sys.exit(3)
cg = control['guard']
print('  control      same page with the guard removed: %.2f px vs %.2f px' % (cg['tracked'], cg['plain']))
if abs(cg['tracked'] - cg['plain']) <= 0.5:
    print('COULD-NOT-RUN: the guard fixture stays flat with the guard removed, so it cannot fail and proves nothing')
    sys.exit(3)
if bad:
    print('FAIL: Arabic does not join in %d place(s):' % len(bad))
    for b in bad: print('  ' + b)
    sys.exit(1)
print('PASS: the known Arabic word is shaped and unsplit in every surface, and the guard is measured doing its job')
PY
