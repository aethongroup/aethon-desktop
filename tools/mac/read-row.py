#!/usr/bin/env python3
"""Ask the running LUCID app what its own update row is doing.

    python3 tools/mac/read-row.py --port 9333

The photograph shows what a person sees. This says why they see it: whether the bridge is there, what the
updater reports, whether the row exists in the document, whether it is hidden, where it sits and what its
computed style is. Without it a missing row is a guess between "not rendered", "rendered off-screen" and
"rendered and clipped", and those are three different fixes.

Exit 0 when the page answered, 3 when it could not be asked. A page that cannot be asked is never reported as
a page without a row.
"""
import argparse
import importlib.util
import json
import os
import sys
import urllib.request

_here = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('page_state', os.path.join(_here, '..', 'android', 'page-state.py'))
_mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_mod)
WS = _mod.WS

EXPR = r"""
(async () => {
  const U = window.aethonDesktop && window.aethonDesktop.update;
  let st = null, err = null;
  try { st = U ? await U.state() : null; } catch (e) { err = String((e && e.message) || e); }
  const side = document.getElementById('sidebar');
  const row = document.querySelector('#sidebar .upd-row');
  const cs = row ? getComputedStyle(row) : null;
  const r = row ? row.getBoundingClientRect() : null;
  const sr = side ? side.getBoundingClientRect() : null;
  let sw = null, cacheKeys = null;
  try {
    sw = navigator.serviceWorker ? { supported: true, controller: !!(navigator.serviceWorker.controller),
      controllerUrl: navigator.serviceWorker.controller ? navigator.serviceWorker.controller.scriptURL : null } : { supported: false };
    if (window.caches) cacheKeys = await caches.keys();
  } catch (e) { sw = { error: String((e && e.message) || e) }; }
  return JSON.stringify({
    protocol: location.protocol,
    readyState: document.readyState,
    htmlLength: document.documentElement ? document.documentElement.outerHTML.length : 0,
    bodyLength: document.body ? document.body.innerHTML.length : 0,
    title: document.title,
    serviceWorker: sw,
    caches: cacheKeys,
    bridge: !!U,
    stateError: err,
    state: st,
    row: row ? {
      text: row.textContent, hidden: row.hidden, dataUpd: row.getAttribute('data-upd'),
      display: cs.display, visibility: cs.visibility, color: cs.color, fontSize: cs.fontSize,
      top: r.top, bottom: r.bottom, height: r.height, width: r.width,
      parent: row.parentElement ? (row.parentElement.id || row.parentElement.className) : null
    } : null,
    sidebar: side ? {
      top: sr.top, bottom: sr.bottom, height: sr.height,
      overflow: getComputedStyle(side).overflow, tail: side.innerText.slice(-300)
    } : null,
    rowCount: document.querySelectorAll('#sidebar .upd-row').length
  });
})()
"""


def page_target(port):
    with urllib.request.urlopen('http://127.0.0.1:%d/json' % port, timeout=10) as r:
        targets = json.load(r)
    pages = [t for t in targets if t.get('type') == 'page']
    if not pages:
        raise IOError('the devtools endpoint listed no page: %r' % [t.get('type') for t in targets])
    return pages[0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=9333)
    ap.add_argument('--timeout', type=int, default=25)
    a = ap.parse_args()
    try:
        t = page_target(a.port)
    except Exception as e:
        print('COULD-NOT-RUN: no devtools page on port %d (%s) - the app was not started with '
              '--remote-debugging-port, so this run cannot say what the row is doing' % (a.port, e))
        return 3
    print('page: %s' % t.get('url'))
    try:
        ws = WS(t['webSocketDebuggerUrl'], timeout=a.timeout)
        ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {
            'expression': EXPR, 'awaitPromise': True, 'returnByValue': True}}))
        while True:
            msg = json.loads(ws.recv())
            if msg.get('id') == 1:
                break
    except Exception as e:
        print('COULD-NOT-RUN: the page did not answer (%s)' % e)
        return 3
    res = (msg.get('result') or {}).get('result') or {}
    if res.get('subtype') == 'error' or 'exceptionDetails' in (msg.get('result') or {}):
        print('COULD-NOT-RUN: the expression threw: %s' % json.dumps((msg.get('result') or {}).get('exceptionDetails'))[:400])
        return 3
    val = res.get('value')
    if not isinstance(val, str):
        print('COULD-NOT-RUN: the page returned no reading: %r' % (val,))
        return 3
    d = json.loads(val)
    print('page: protocol=%s readyState=%s title=%r html=%d bytes body=%d bytes' % (d.get('protocol'), d.get('readyState'), d.get('title'), d.get('htmlLength') or 0, d.get('bodyLength') or 0))
    print('service worker: %s' % json.dumps(d.get('serviceWorker'), ensure_ascii=False))
    print('cache keys: %s' % json.dumps(d.get('caches'), ensure_ascii=False))
    print('bridge present: %s' % d['bridge'])
    print('updater state: %s' % json.dumps(d['state'], ensure_ascii=False))
    if d.get('stateError'):
        print('state() threw: %s' % d['stateError'])
    print('rows matching #sidebar .upd-row: %s' % d['rowCount'])
    if d['row']:
        r = d['row']
        print('row: text=%r hidden=%s data-upd=%r display=%s visibility=%s top=%.1f bottom=%.1f height=%.1f parent=%r'
              % (r['text'], r['hidden'], r['dataUpd'], r['display'], r['visibility'], r['top'], r['bottom'], r['height'], r['parent']))
    else:
        print('row: NOT IN THE DOCUMENT')
    if d['sidebar']:
        s = d['sidebar']
        print('sidebar: top=%.1f bottom=%.1f height=%.1f overflow=%s' % (s['top'], s['bottom'], s['height'], s['overflow']))
        print('sidebar text (tail): %r' % s['tail'])
    return 0


if __name__ == '__main__':
    sys.exit(main())
