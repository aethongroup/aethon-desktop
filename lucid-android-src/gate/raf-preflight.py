#!/usr/bin/env python3
"""Which page is the bench attached to, and is it producing frames?

Run 47936079278 put LUCID in front (the screenshot shows its home screen), the bench's
DevTools call opened, and then nothing came back for 180 s. That is what a WebView that
is not animating looks like from outside - or what attaching to the wrong target looks
like. This asks both questions before the bench spends three minutes per run:

  1. every DevTools target the app exposes: type, url, title, and how many there are
  2. ten frames from the target the bench would pick, with a 40 s ceiling

A target that answers ten frames in a reasonable time is one the bench can measure. A
target that does not is a target the bench will hang on, and the run should say so here
instead of timing out twice.
"""
import json
import subprocess
import sys
import time
import urllib.request

import websocket

PKG = 'com.aethon.lucid'
PORT = 9222


def adb(*a):
    return subprocess.run(['adb', *a], capture_output=True, text=True).stdout


def find_pid():
    for _ in range(40):
        for ln in adb('shell', 'ps', '-A').splitlines():
            p = ln.split()
            if len(p) >= 9 and p[-1] == PKG:
                return p[1]
        time.sleep(3)
    return ''


def main():
    pid = find_pid()
    if not pid:
        print('FAIL: %s is not running, so there is no WebView to measure' % PKG)
        return 1
    print('pid %s' % pid)
    subprocess.run(['adb', 'forward', 'tcp:%d' % PORT, 'localabstract:webview_devtools_remote_' + pid],
                   check=False, capture_output=True)
    targets = None
    for attempt in range(6):
        try:
            targets = json.load(urllib.request.urlopen('http://127.0.0.1:%d/json' % PORT, timeout=10))
            break
        except Exception as exc:
            print('retry %d %s' % (attempt, str(exc)[:60]))
            time.sleep(4)
    if not targets:
        print('FAIL: the WebView debug socket did not answer, so nothing was measured')
        return 1

    print('--- %d target(s)' % len(targets))
    for t in targets:
        print('  type=%-8s url=%-60s title=%s' % (t.get('type'), (t.get('url') or '')[:60], (t.get('title') or '')[:30]))

    pages = [t for t in targets if t.get('type') == 'page']
    if not pages:
        print('FAIL: the app exposes no page target, so the bench has nothing to attach to')
        return 1
    page = pages[0]
    print('--- the bench would attach to: %s' % (page.get('url') or '')[:80])

    js = ("(async()=>{var t0=performance.now(),n=0;"
          "await new Promise(function(r){function s(){if(++n>=10)r();else requestAnimationFrame(s)}"
          "requestAnimationFrame(s)});"
          "return JSON.stringify({frames:n,ms:Math.round(performance.now()-t0),"
          "vis:document.visibilityState,hidden:document.hidden,url:(location.href||'').slice(0,80)});})()")
    try:
        ws = websocket.create_connection(page['webSocketDebuggerUrl'], suppress_origin=True, timeout=40)
        ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate',
                            'params': {'expression': js, 'awaitPromise': True, 'returnByValue': True}}))
        while True:
            m = json.loads(ws.recv())
            if m.get('id') == 1:
                break
        ws.close()
    except Exception as exc:
        print('FAIL: ten frames did not come back from that target: %s' % str(exc)[:160])
        return 1

    value = m.get('result', {}).get('result', {}).get('value')
    if not value:
        print('FAIL: the target answered without frames: %s' % json.dumps(m)[:300])
        return 1
    d = json.loads(value)
    print('--- rAF: %s frames in %s ms, visibility %s (hidden=%s), page %s'
          % (d['frames'], d['ms'], d['vis'], d['hidden'], d['url']))
    if d['frames'] < 10:
        print('FAIL: only %s of ten frames arrived' % d['frames'])
        return 1
    if d['ms'] > 3000:
        print('note: ten frames took %s ms, so the device is slow enough that 180 frames '
              'will take %.0f s per pass' % (d['ms'], d['ms'] / 10 * 180 / 1000))
    print('PASS: that target is producing frames')
    return 0


if __name__ == '__main__':
    sys.exit(main())
