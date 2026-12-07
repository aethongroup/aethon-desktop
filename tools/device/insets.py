#!/usr/bin/env python3
"""Read the running PRISM WebView over the devtools socket and report what the page really sees:
the insets the shell handed it, the resolved CSS safe-area values, and where the top and bottom
chrome actually landed. Prints JSON, then a verdict, and exits non-zero when the layout breaks the
rule (content under the status bar / cutout, or under the gesture bar).

Usage: insets.py <pid of dev.aethongroup.prism>
"""
import json
import subprocess
import sys
import time
import urllib.request

PKG = 'dev.aethongroup.prism'

EXPR = r"""JSON.stringify((function(){
  var cs=getComputedStyle(document.documentElement);
  var pick=function(n){return (cs.getPropertyValue(n)||'').trim();};
  var px=function(v){var m=String(v).match(/-?[\d.]+/);return m?parseFloat(m[0]):null;};
  var topbar=document.getElementById('topbar');
  var modeBar=document.getElementById('modeBar');
  var first=topbar?topbar.querySelector('button,select,input,a'):null;
  var vv=window.visualViewport||{};
  return {
    nativeSat:pick('--native-sat'), nativeSab:pick('--native-sab'),
    nativeSal:pick('--native-sal'), nativeSar:pick('--native-sar'),
    sat:pick('--sat'), sab:pick('--sab'),
    satPx:px(pick('--sat')), sabPx:px(pick('--sab')),
    innerWidth:innerWidth, innerHeight:innerHeight,
    screenWidth:screen.width, screenHeight:screen.height,
    dpr:window.devicePixelRatio,
    vvHeight:vv.height||null, vvOffsetTop:vv.offsetTop||null, vvScale:vv.scale||null,
    topbarTop:topbar?Math.round(topbar.getBoundingClientRect().top):null,
    firstControlTop:first?Math.round(first.getBoundingClientRect().top):null,
    modeBarBottom:modeBar?Math.round(modeBar.getBoundingClientRect().bottom):null,
    openingScreen:!!document.getElementById('prismOpen'),
    docReady:document.readyState
  };
})())"""


def evaluate(pid, expr):
    subprocess.run(['adb', 'forward', 'tcp:9222',
                    'localabstract:webview_devtools_remote_' + pid],
                   check=True, capture_output=True)
    tabs = None
    for _ in range(20):
        try:
            tabs = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=10))
            break
        except Exception:
            time.sleep(1.5)
    if not tabs:
        raise SystemExit('devtools socket never answered for pid ' + pid)
    pages = [t for t in tabs if t.get('type') == 'page']
    if not pages:
        raise SystemExit('no page target: ' + json.dumps(tabs)[:400])
    page = pages[0]
    try:
        import websocket  # websocket-client
    except ImportError:
        raise SystemExit('PROBE-UNAVAILABLE: websocket-client is not installed on the runner')
    ws = websocket.create_connection(page['webSocketDebuggerUrl'],
                                     suppress_origin=True, timeout=30)
    ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate',
                        'params': {'expression': expr, 'awaitPromise': True,
                                   'returnByValue': True, 'userGesture': True}}))
    while True:
        msg = json.loads(ws.recv())
        if msg.get('id') == 1:
            res = msg.get('result', {})
            if 'exceptionDetails' in res:
                raise SystemExit('page threw: ' + json.dumps(res['exceptionDetails'])[:400])
            return json.loads(res['result']['value'])


def main():
    pid = sys.argv[1] if len(sys.argv) > 1 else ''
    if not pid:
        for _ in range(30):
            out = subprocess.run(['adb', 'shell', 'pidof', PKG],
                                 capture_output=True, text=True).stdout.split()
            if out:
                pid = out[0]
                break
            time.sleep(2)
    if not pid:
        raise SystemExit('NO-PROCESS: ' + PKG + ' was not running')

    d = evaluate(pid, EXPR)
    d['pid'] = pid
    d['url'] = 'asset'
    print(json.dumps(d, indent=1))

    problems = []
    if d['satPx'] is None:
        problems.append('--sat did not resolve')
    elif d['satPx'] <= 0:
        problems.append('the page got no top inset, so the cutout never reached it')
    if d['firstControlTop'] is not None and d['satPx'] is not None:
        if d['firstControlTop'] < d['satPx'] - 1:
            problems.append('the first top-bar control sits under the top inset (%s < %s)'
                            % (d['firstControlTop'], d['satPx']))
    if d['modeBarBottom'] is not None and d['sabPx'] is not None:
        limit = d['innerHeight'] - d['sabPx'] + 1
        if d['modeBarBottom'] > limit:
            problems.append('the mode bar runs under the bottom inset (%s > %s)'
                            % (d['modeBarBottom'], limit))
    if problems:
        print('VERDICT FAIL: ' + '; '.join(problems))
        raise SystemExit(1)
    print('VERDICT PASS: top inset %s, first control at %s, mode bar bottom %s of %s, bottom inset %s'
          % (d['satPx'], d['firstControlTop'], d['modeBarBottom'], d['innerHeight'], d['sabPx']))


if __name__ == '__main__':
    main()
