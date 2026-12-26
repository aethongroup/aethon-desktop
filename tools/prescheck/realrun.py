"""Real-clock runs: FERRY's mode screen, and IDENT at a true 390-wide phone viewport."""
import json
import os
import subprocess
import sys
import time

sys.path.insert(0, '/workspace/prescheck')
from cdpreal import Browser

HITS = r"""
(function(){
  var sel = 'button,a[href],input,select,textarea,[role=button],[onclick]';
  var out = [];
  [].slice.call(document.querySelectorAll(sel)).forEach(function(e){
    var r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (r.width <= 0 || r.height <= 0 || cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) <= 0.05) return;
    var cx = Math.round(r.x + r.width/2), cy = Math.round(r.y + r.height/2), top = document.elementFromPoint(cx, cy);
    out.push({label: (e.innerText||e.value||e.getAttribute('aria-label')||'').trim().replace(/\s+/g,' ').slice(0,32),
              x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
              hit: !!(top && (top === e || e.contains(top) || (top.contains && top.contains(e)))),
              top: top ? (top.tagName.toLowerCase() + (top.id ? '#'+top.id : '')) : null});
  });
  return {size: [window.innerWidth, window.innerHeight], splash: (function(){
      var sp = document.getElementById('splash');
      if (!sp || !sp.parentNode) return 'absent';
      var cs = getComputedStyle(sp);
      return (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) <= 0.05) ? 'gone' : 'up';
    })(), boxes: out};
})()
"""


def goto_new(b, url, cond=None, timeout=20.0, paint=True):
    """Navigate and judge the settle condition against the NEW document, then let it paint.

    Two bugs this closes, both of the same class - measuring one thing and picturing another:
    a settle condition evaluated against the previous document is satisfied instantly (the old page
    has no splash either), and a screenshot taken in the same millisecond as the measurement can
    still carry the previous frame.
    """
    try:
        b.evaluate('window.__prescheckNav = 1')
    except SystemExit:
        pass
    b.call('Page.navigate', url=url)
    t0 = time.time()
    ok = False
    while time.time() - t0 < timeout:
        time.sleep(0.2)
        try:
            fresh = b.evaluate('typeof window.__prescheckNav === "undefined" && document.readyState === "complete"')
        except SystemExit:
            continue
        if not fresh:
            continue
        if cond is None:
            ok = True
            break
        try:
            if b.evaluate(cond):
                ok = True
                break
        except SystemExit:
            pass
    if paint:
        try:
            b.evaluate('new Promise(function(r){requestAnimationFrame(function(){requestAnimationFrame(r)})})')
        except SystemExit:
            pass
        time.sleep(0.15)
    return ok


def serve(root, port):
    p = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                         cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    return p


def ferry():
    root = '/workspace/prescheck/products/ferry/www/www'
    srv = serve(root, 8792)
    try:
        b = Browser(500, 757, port=9334)
        try:
            url = 'http://127.0.0.1:8792/index.html'
            goto_new(b, url, timeout=15)
            b.evaluate("try{localStorage.setItem('ferry.screen','mix')}catch(e){}")
            t0 = time.time()
            ok = goto_new(b, url, cond="document.getElementById('splash')===null || getComputedStyle(document.getElementById('splash')).visibility==='hidden'", timeout=20)
            waited = round(time.time() - t0, 2)
            data = b.evaluate(HITS)
            png = '/workspace/prescheck/out/ferry-realtime.png'
            b.shot(png)
            print('FERRY settled:', ok, 'waited_s:', waited, 'splash:', data['splash'], 'size:', data['size'])
            reach = [x for x in data['boxes'] if x['hit']]
            print('controls:', len(data['boxes']), 'reachable:', len(reach))
            for x in data['boxes']:
                print('  %-22s %4d,%-4d %3dx%-3d hit=%s top=%s' % (x['label'], x['x'], x['y'], x['w'], x['h'], x['hit'], x['top']))
            print('png:', png)
        finally:
            b.close()
    finally:
        srv.terminate()


def ident(theme, tag):
    root = '/downloads/identweb'
    srv = serve(root, 8793)
    try:
        b = Browser(390, 844, port=9335)
        try:
            b.call('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
            url = 'http://127.0.0.1:8793/index.html'
            b.goto(url, timeout=15)
            b.evaluate("try{localStorage.setItem('sx-theme','%s')}catch(e){}" % theme)
            b.goto(url, settle="document.documentElement.getAttribute('data-theme')!==null", timeout=15)
            time.sleep(1.2)
            data = b.evaluate(HITS)
            png = '/workspace/prescheck/out/ident-390-%s.png' % tag
            b.shot(png)
            print('IDENT 390', tag, 'size', data['size'], 'theme', b.evaluate("document.documentElement.getAttribute('data-theme')"),
                  'controls', len(data['boxes']), 'reachable', len([x for x in data['boxes'] if x['hit']]))
            print('  tabs scroll:', b.evaluate("(function(){var t=document.querySelector('.tabs');return t?{scrollWidth:t.scrollWidth,clientWidth:t.clientWidth,overflow:getComputedStyle(t).overflowX}:null})()"))
            print('png:', png)
        finally:
            b.close()
    finally:
        srv.terminate()


if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'both'
    if which in ('ferry', 'both'):
        ferry()
    if which in ('ident', 'both'):
        ident('aurora', 'dark')
        ident('aurora-light', 'light')
