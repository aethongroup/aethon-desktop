#!/usr/bin/env bash
# Render a known Arabic word in the fonts and sizes the console actually uses, and fail when the letters
# are not joined.
#
# Why this exists: on 2026-12-11 the console's login placeholders rendered as "البا سور د" - every letter
# correct, the word broken. The rule was not letter-spacing, as first assumed: input,textarea carried
# `font: ui-monospace, Menlo, monospace`, and a monospace font gives every glyph its own fixed cell, so
# Arabic loses its cursive joins. Nothing in the page's text was wrong, which is why reading the DOM,
# the strings or a screenshot-by-eye would all have passed it.
#
# The test is shaping, not text. A shaped Arabic word is narrower than the sum of its isolated letters
# (about 0.70 of it in a normal sans face); an unshaped one is exactly 1.00, because each letter sits in
# its own cell. So: measure the word, measure the letters one by one, and require a ratio below 0.90.
# Letter-spacing is checked the same way, by rendering the word with the element's own spacing and again
# with spacing off, and requiring the widths to match.
#
# usage: tools/arabic-join-check.sh [url]
# exit:  0 pass, 1 fail, 3 could not measure (a surface was missing, so the answer is not known)
set -euo pipefail
URL=${1:-https://sentrix.aethongroup.workers.dev}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
command -v google-chrome >/dev/null || { echo "COULD-NOT-RUN: no google-chrome, so nothing was rendered"; exit 3; }
curl -fsS -m 30 -o "$TMP/page.html" "$URL/?cb=$(date +%s)"
python3 - "$TMP/page.html" "$TMP/probe.html" <<'PY'
import sys
s = open(sys.argv[1], encoding='utf-8').read()
probe = r'''<script>(function(){
  function run(){
    try{
      document.documentElement.lang='ar'; document.documentElement.dir='rtl';
      var W='\u0627\u0644\u0628\u0627\u0633\u0648\u0631\u062f'; // الباسورد
      var cv=document.createElement('canvas').getContext('2d');
      function ratio(font){
        cv.font=font; var w=cv.measureText(W).width;
        var sum=[].reduce.call(W,function(a,c){return a+cv.measureText(c).width;},0);
        return sum>0? w/sum : 1;
      }
      function fontOf(cs){ return cs.fontStyle+' '+cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily; }
      var made=[];
      function mk(tag, cls, text){
        var e=document.createElement(tag);
        if(cls) e.className=cls;
        if(tag==='input') e.setAttribute('placeholder',W); else e.textContent=text||W;
        e.style.cssText='position:absolute;left:0;top:0;opacity:0;pointer-events:none';
        document.body.appendChild(e); made.push(e); return e;
      }
      var surfaces=[
        ['input',      mk('input',null)],
        ['textarea',   mk('textarea',null)],
        ['button',     mk('button',null)],
        ['button.g',   mk('button','g')],
        ['span.mut',   mk('span','mut')],
        ['span.failed',mk('span','failed')],
        ['div.br',     mk('div','br')]
      ];
      var out=[];
      surfaces.forEach(function(pair){
        var name=pair[0], e=pair[1];
        var cs=getComputedStyle(e);
        var r=ratio(fontOf(cs));
        function textWidth(el){
          try{ var r=document.createRange(); r.selectNodeContents(el); var b=r.getBoundingClientRect();
               if(b.width>0) return b.width; }catch(err){}
          return el.getBoundingClientRect().width;
        }
        var w1=textWidth(e);
        var ls=cs.letterSpacing;
        e.style.letterSpacing='normal';
        var w2=textWidth(e);
        e.style.letterSpacing=ls;
        out.push({surface:name, font:fontOf(cs), fontSize:cs.fontSize, family:cs.fontFamily.split(',')[0],
                  ratio:Math.round(r*1000)/1000, letterSpacing:ls,
                  widthWithSpacing:Math.round(w1*100)/100, widthNoSpacing:Math.round(w2*100)/100});
      });
      var pre=document.createElement('pre'); pre.id='ajr';
      pre.textContent=JSON.stringify(out);
      document.body.appendChild(pre);
      document.title='ajr-done';
    }catch(err){
      var pre=document.createElement('pre'); pre.id='ajr';
      pre.textContent=JSON.stringify([{error:String(err&&err.message||err)}]);
      document.body.appendChild(pre);
      document.title='ajr-error';
    }
  }
  if(document.readyState==='complete') setTimeout(run,0);
  else window.addEventListener('load',function(){ setTimeout(run,0); });
})();</script>'''
i = s.find('<head>')
if i < 0:
    print('COULD-NOT-RUN: the page has no head to hook'); sys.exit(3)
open(sys.argv[2], 'w', encoding='utf-8').write(s[:i+6] + probe + s[i+6:])
PY
timeout 120 google-chrome --headless=new --disable-gpu --no-sandbox --virtual-time-budget=8000 \
  --dump-dom "file://$TMP/probe.html" > "$TMP/dom.html" 2>/dev/null || true
python3 - "$TMP/dom.html" <<'PY'
import json, re, sys
d = open(sys.argv[1], encoding='utf-8', errors='replace').read()
m = re.search(r'<pre id="ajr">(.*?)</pre>', d, re.S)
if not m:
    print('COULD-NOT-RUN: the probe never wrote its reading, so nothing was measured'); sys.exit(3)
try:
    rows = json.loads(m.group(1).replace('&quot;','"').replace('&amp;','&').replace('&lt;','<').replace('&gt;','>'))
except Exception as e:
    print('COULD-NOT-RUN: the reading was unreadable (%s)' % e); sys.exit(3)
if not rows or 'error' in rows[0]:
    print('COULD-NOT-RUN: the probe failed: %s' % rows); sys.exit(3)
bad = []
for r in rows:
    if r['ratio'] >= 0.90:
        bad.append('%-12s NOT SHAPED  ratio %.3f  %s' % (r['surface'], r['ratio'], r['font']))
    if abs(r['widthWithSpacing'] - r['widthNoSpacing']) > 0.5:
        bad.append('%-12s SPACED      %s widens the word %.2f -> %.2f px' % (r['surface'], r['letterSpacing'], r['widthNoSpacing'], r['widthWithSpacing']))
    print('  %-12s ratio %.3f  spacing %-8s  %s' % (r['surface'], r['ratio'], r['letterSpacing'], r['font']))
if bad:
    print('FAIL: Arabic does not join in %d place(s):' % len(bad))
    for b in bad: print('  ' + b)
    sys.exit(1)
print('PASS: the known Arabic word is shaped and unsplit in every surface the console uses')
PY
