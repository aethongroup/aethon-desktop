#!/usr/bin/env python3
"""Open a built desktop app, get past the door, and photograph the room.

    python3 tools/desktop/open-proof.py --port 9333 --out shots --wait 25

WHY THIS EXISTS. The Al-Hayat room's desktop release 1.5.37 was built, signed and published with no lessons in
it, and nothing in the release process could tell: the build legs prove that an installer was produced, not that
opening it reaches the room. The Android lane has had that proof since the night the phone froze; the desktop had
none, which is how a package with no course could be published and called done.

So this drives the app the way the phone walk does, but through the app's own devtools socket instead of a
device's accessibility tree: fill the two fields, press the door's one button, wait, and read the page's own
state. The verdict is door=false and a view over 40 characters - the room is on the glass. A page that cannot be
asked is COULD-NOT-RUN naming the instrument, never a pass and never a verdict about the app.

The frame is captured through the same socket (Page.captureScreenshot), so the picture is of the page the verdict
was read from.
"""
import argparse
import base64
import importlib.util
import json
import os
import sys
import time

# The device walk's websocket, loaded from its file: the tool is page-state.py, and a hyphen is not an import.
_here = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('page_state', os.path.join(_here, '..', 'android', 'page-state.py'))
_mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_mod)
WS = _mod.WS

PRESS = """(async function(){
  function setv(id,v){var e=document.getElementById(id);if(!e)return false;
    e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true;}
  var n=setv('nameIn','saeed'), p=setv('pinIn','1234');
  var b=document.getElementById('nameBtn');
  if(!b) return JSON.stringify({err:'the door has no button on this page', filledName:n, filledPin:p});
  b.click();
  await new Promise(r=>setTimeout(r,4000));
  var v=document.getElementById('view');
  return JSON.stringify({
    door: !!document.getElementById('nameBtn'),
    hash: String(location.hash||''),
    viewLen: v ? String(v.innerHTML||'').trim().length : -1,
    viewText: v ? String(v.innerText||'').trim().replace(/\\s+/g,' ').slice(0,160) : '',
    hasContent: !!window.CONTENT,
    filledName: n, filledPin: p
  });
})()"""


def http_json(port, path):
    import urllib.request
    with urllib.request.urlopen('http://127.0.0.1:%d%s' % (port, path), timeout=10) as r:
        return json.load(r)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, required=True, help='the devtools port the app was started with')
    ap.add_argument('--out', default='shots', help='directory the frame is written to')
    ap.add_argument('--wait', type=int, default=25, help='how long to wait for the page to appear')
    ap.add_argument('--frame', default='01-room.png')
    a = ap.parse_args()

    deadline = time.time() + a.wait
    target = None
    while time.time() < deadline:
        try:
            pages = [p for p in http_json(a.port, '/json') if p.get('type') == 'page' and p.get('webSocketDebuggerUrl')]
            if pages:
                target = pages[0]
                break
        except Exception:
            pass
        time.sleep(1)
    if not target:
        print('COULD-NOT-RUN: the app answered no page on its devtools port %d within %ds, so nothing was opened'
              % (a.port, a.wait))
        return 3

    READY = """(function(){
      var v=document.getElementById('view');
      return JSON.stringify({door: !!document.getElementById('nameBtn'),
        viewLen: v ? String(v.innerHTML||'').trim().length : -1,
        ready: document.readyState});
    })()"""

    try:
        ws = WS(target['webSocketDebuggerUrl'], timeout=60)

        # THE PAGE IS NOT READY WHEN IT SAYS IT LOADED. The first dispatch pressed the door the same second the
        # socket reported "page finished loading" and the page had no button yet - "the door has no button on this
        # page" - which is a race, not a finding about the app. So the proof waits until the door is actually on
        # the page (or something is drawn), and only then fills and presses it.
        ready_deadline = time.time() + a.wait
        seen = {}
        while time.time() < ready_deadline:
            ws.send(json.dumps({'id': 0, 'method': 'Runtime.evaluate',
                                'params': {'expression': READY, 'returnByValue': True}}))
            while True:
                msg = json.loads(ws.recv())
                if msg.get('id') == 0:
                    break
            raw = ((msg.get('result') or {}).get('result') or {}).get('value')
            try:
                seen = json.loads(raw or '{}')
            except Exception:
                seen = {}
            if seen.get('door') or (isinstance(seen.get('viewLen'), int) and seen['viewLen'] > 0):
                print('the page is up: %s' % json.dumps(seen, ensure_ascii=False))
                break
            time.sleep(1)
        else:
            print('COULD-NOT-RUN: the app never drew a door or a view within %ds (last reading %s), so nothing was '
                  'pressed' % (a.wait, json.dumps(seen, ensure_ascii=False)))
            return 3

        ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate',
                            'params': {'expression': PRESS, 'awaitPromise': True, 'returnByValue': True}}))
        while True:
            msg = json.loads(ws.recv())
            if msg.get('id') == 1:
                break
        value = ((msg.get('result') or {}).get('result') or {}).get('value')
        if not value:
            print('COULD-NOT-RUN: the page answered the door press with no value, so what it did was not measured')
            return 3
        state = json.loads(value)

        os.makedirs(a.out, exist_ok=True)
        try:
            ws.send(json.dumps({'id': 2, 'method': 'Page.captureScreenshot', 'params': {'format': 'png'}}))
            while True:
                shot = json.loads(ws.recv())
                if shot.get('id') == 2:
                    break
            data = ((shot.get('result') or {}).get('data') or '')
            if data:
                path = os.path.join(a.out, a.frame)
                open(path, 'wb').write(base64.b64decode(data))
                print('frame: %s' % path)
        except Exception as e:
            print('COULD-NOT-RUN: the page could not be photographed (%s)' % str(e)[:120])
            return 3

        print('the page says: %s' % json.dumps(state, ensure_ascii=False))
        if state.get('err'):
            print('FAIL: %s' % state['err'])
            return 1
        if state.get('door'):
            print('FAIL: the page still has the door\'s own button after the press - the room never opened')
            return 1
        if not isinstance(state.get('viewLen'), int) or state['viewLen'] <= 40:
            print('FAIL: the door is gone but the page drew %r of view - look at the frame' % (state.get('viewLen'),))
            return 1
        if not state.get('hasContent'):
            print('FAIL: the room drew but the course is not in the package (window.CONTENT absent), so the lessons '
                  'never arrive on this platform')
            return 1
        print('PASS: the room drew with its course - door gone, view %d characters' % state['viewLen'])
        return 0
    except Exception as e:
        print('COULD-NOT-RUN: the page could not be driven through its devtools socket (%s)' % str(e)[:160])
        return 3


if __name__ == '__main__':
    sys.exit(main())
