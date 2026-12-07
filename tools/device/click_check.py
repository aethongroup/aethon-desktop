#!/usr/bin/env python3
"""Does the app react to a tap inside the first second of launch?

REDLINE's rule: an opening screen must never eat the first click. The overlay is pointer-events:none for
its whole life, so a tap in the first second should reach the app and change something. This proves it on a
real device, in the only way that counts: tap a known control early, then read the app's own state and
require that it moved.

State, not pixels: the mode tabs are `#tabs button` with aria-selected and an `on` class (index.html:4551),
so "which mode is selected" is a fact the page states, not something inferred from a screenshot.

Two launches. The first is a warm-up that reads the tabs' own rectangles and which one is selected; the
second force-stops, relaunches, taps the next tab at 450 ms, and then re-reads the selection. The tap time is
measured from just before `am start`, and anything at or over 1000 ms is a FAIL, not a slow pass.
"""
import json
import subprocess
import sys
import time
import urllib.request

try:
    import websocket
except Exception:
    print('VERDICT NOT MEASURED [click]: websocket-client is not installed, so the app state cannot be read')
    sys.exit(1)

PKG = 'dev.aethongroup.prism'
ACT = PKG + '/.MainActivity'
PORT = 9223
TAP_AT_MS = 450
LIMIT_MS = 1000

TABS_JS = ("JSON.stringify(Array.from(document.querySelectorAll('#tabs button')).map(function(b){"
           "var r=b.getBoundingClientRect();"
           "return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),on:b.classList.contains('on'),"
           "sel:b.getAttribute('aria-selected'),label:(b.textContent||'').trim()};}))")


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True).stdout


def pid_of():
    for _ in range(30):
        for ln in sh('adb shell ps -A').splitlines():
            p = ln.split()
            if len(p) >= 9 and p[-1] == PKG:
                return p[1]
        time.sleep(0.5)
    return ''


def connect(p):
    sh('adb forward --remove-all')
    sh('adb forward tcp:%d localabstract:webview_devtools_remote_%s' % (PORT, p))
    for _ in range(15):
        try:
            tabs = json.load(urllib.request.urlopen('http://127.0.0.1:%d/json' % PORT, timeout=5))
            pages = [t for t in tabs if t.get('type') == 'page']
            if pages:
                return websocket.create_connection(pages[0]['webSocketDebuggerUrl'],
                                                   suppress_origin=True, timeout=30)
        except Exception:
            pass
        time.sleep(0.6)
    return None


def ev(ws, js, ident=[0]):
    ident[0] += 1
    ws.send(json.dumps({'id': ident[0], 'method': 'Runtime.evaluate',
                        'params': {'expression': js, 'returnByValue': True,
                                   'awaitPromise': True, 'userGesture': True}}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == ident[0]:
            return (m.get('result') or {}).get('result', {}).get('value')


def tabs_now(ws, tries=40):
    for _ in range(tries):
        v = ev(ws, TABS_JS)
        try:
            tabs = json.loads(v) if v else []
        except Exception:
            tabs = []
        if tabs:
            return tabs
        time.sleep(0.25)
    return []


def main():
    sh('adb logcat -c || true')
    sh('adb shell am force-stop ' + PKG)
    time.sleep(1)
    sh('adb shell am start -n ' + ACT)
    p = pid_of()
    if not p:
        print('VERDICT NOT MEASURED [click]: the app never started')
        return 1
    ws = connect(p)
    if ws is None:
        print('VERDICT NOT MEASURED [click]: no CDP socket, so the app state cannot be read')
        return 1
    warm = tabs_now(ws)
    if not warm:
        print('VERDICT NOT MEASURED [click]: no mode tabs in the page')
        return 1
    before = [i for i, t in enumerate(warm) if t['on']]
    before = before[0] if before else 0
    target = warm[(before + 1) % len(warm)]
    print('warm-up: %d tabs, selected index %d, target "%s" at %d,%d'
          % (len(warm), before, target['label'], target['x'], target['y']))
    try:
        ws.close()
    except Exception:
        pass

    # The launch that is actually measured.
    sh('adb shell am force-stop ' + PKG)
    time.sleep(1.5)
    t0 = time.time()
    sh('adb shell am start -n ' + ACT)
    time.sleep(TAP_AT_MS / 1000.0)
    sh('adb shell input tap %d %d' % (target['x'], target['y']))
    tap_ms = int((time.time() - t0) * 1000)
    print('tapped "%s" at %d ms after launch' % (target['label'], tap_ms))

    p2 = pid_of()
    ws2 = connect(p2) if p2 else None
    if ws2 is None:
        print('VERDICT NOT MEASURED [click]: the app state could not be read after the tap')
        return 1
    after = tabs_now(ws2)
    if not after:
        print('VERDICT NOT MEASURED [click]: no mode tabs after the tap')
        return 1
    now = [i for i, t in enumerate(after) if t['on']]
    now = now[0] if now else -1
    print('after the tap: selected index %d' % now)

    ok = True
    if tap_ms >= LIMIT_MS:
        print('FAIL [click]: the tap landed at %d ms, which is not inside the first second' % tap_ms)
        ok = False
    if now == before:
        print('FAIL [click]: the selection did not move - the tap was eaten (overlay, or a dead first frame)')
        ok = False
    if ok:
        print('VERDICT PASS [click]: a tap at %d ms moved the app from tab %d to tab %d'
              % (tap_ms, before, now))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
