#!/usr/bin/env python3
"""Run EON's own offline assertions inside the app's WebView over CDP.

Reads the page list from the WebView devtools socket, opens the page that is
the app itself, evaluates one expression, and writes the result as JSON. Prints
the JSON so the run log carries it too.
"""
import json
import sys
import urllib.request

import websocket  # websocket-client

JS = r"""
(async () => {
  const app = document.getElementById('app');
  const txt = (document.body && document.body.innerText) || '';
  const keys = (self.caches ? await caches.keys() : []);
  let entries = 0, hasEonJs = false, names = [];
  for (const k of keys) {
    const c = await caches.open(k);
    const reqs = await c.keys();
    entries = Math.max(entries, reqs.length);
    if (reqs.some(r => /eon\.js\?v=/.test(r.url))) hasEonJs = true;
    names.push(k + ':' + reqs.length);
  }
  const cover = document.querySelector('#eon-cover, .eon-cover, [data-eon-cover], #cover');
  let coverGone = true;
  if (cover) {
    const s = getComputedStyle(cover);
    coverGone = cover.hidden || s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0';
  }
  return JSON.stringify({
    origin: location.origin,
    href: location.href,
    online: navigator.onLine,
    hasServiceWorkerApi: !!navigator.serviceWorker,
    swController: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
    appChildElementCount: app ? app.childElementCount : -1,
    textLength: txt.length,
    textSample: txt.slice(0, 300),
    hasLockup: /EON/i.test(txt),
    upAt: (typeof window.__eonAppUpAt !== 'undefined') ? window.__eonAppUpAt : null,
    painted: !!(window.EONApi && window.EONApi.painted),
    coverGone: coverGone,
    cacheKeys: keys,
    cacheDetail: names,
    cacheEntries: entries,
    hasEonJsInCache: hasEonJs
  });
})()
"""


def page_targets(port):
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=10) as r:
        return json.load(r)


def main():
    port = sys.argv[1] if len(sys.argv) > 1 else "9222"
    out = sys.argv[2] if len(sys.argv) > 2 else "ev/cdp.json"
    targets = page_targets(port)
    pages = [t for t in targets if t.get("type") == "page"]
    if not pages:
        print("no page target on the devtools socket")
        return 2
    page = pages[0]
    ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=30)
    ws.send(json.dumps({
        "id": 1,
        "method": "Runtime.evaluate",
        "params": {"expression": JS, "awaitPromise": True, "returnByValue": True},
    }))
    result = None
    for _ in range(40):
        msg = json.loads(ws.recv())
        if msg.get("id") == 1:
            result = msg
            break
    ws.close()
    if not result:
        print("no reply from Runtime.evaluate")
        return 3
    try:
        value = result["result"]["result"]["value"]
        parsed = json.loads(value)
    except Exception:
        parsed = {"raw": result}
    parsed["targetUrl"] = page.get("url")
    text = json.dumps(parsed, indent=2)
    print(text)
    with open(out, "w") as f:
        f.write(text + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
