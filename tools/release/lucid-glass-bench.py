#!/usr/bin/env python3
"""What ORION-style glass costs on a real Android device, measured, not guessed.

The question this answers: backdrop-filter with blur and saturate is the expensive part of the
LUCID 7 look. A still frame cannot show its cost, and a headless browser cannot measure it either -
headless is vsync-locked and reports the same 16.7 ms with the blur on and off, which is why this
runs on a device.

It attaches to the running LUCID WebView over adb (the same route as android_cdp.py), builds a
stack of glass panels with the exact tokens from the design (blur 26px, saturate 1.9, grain, rim,
glow), overlays them on the live app so there is real content behind them, then runs a fixed frame
loop that scrolls and streams text so every frame repaints. It runs that loop twice: once with
backdrop-filter live and once with it off, with everything else identical.

Prints one JSON object with both runs and a verdict. Exit 0 measured, 2 NOT MEASURED (no device, no
WebView, or the loop did not produce frames) - never a pass it did not earn.

usage: lucid-glass-bench.py [--pkg com.aethon.lucid] [--frames 180] [--panels 4] [--port 9222]
"""
import argparse
import json
import subprocess
import sys
import time
import urllib.request


def sh(*args):
    try:
        return subprocess.run(args, capture_output=True, text=True).stdout
    except OSError:
        return ''


def find_pid(pkg):
    for _ in range(40):
        for ln in sh('adb', 'shell', 'ps', '-A').splitlines():
            p = ln.split()
            if len(p) >= 9 and p[-1] == pkg:
                return p[1]
        time.sleep(3)
    return None


def device_name():
    model = sh('adb', 'shell', 'getprop', 'ro.product.model').strip()
    sdk = sh('adb', 'shell', 'getprop', 'ro.build.version.sdk').strip()
    return (model + ' sdk' + sdk).strip()


BENCH = r"""
(async () => {
  const FRAMES = __FRAMES__, N = __PANELS__;
  const CSS = `
  .__gbpanel{
    position:relative;border-radius:20px;padding:14px 15px;
    background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,0) 46%),
      url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .10 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>"),
      rgba(24,16,50,.52);
    background-blend-mode:normal,soft-light,normal;
    -webkit-backdrop-filter:blur(26px) saturate(1.9);backdrop-filter:blur(26px) saturate(1.9);
    border:1px solid rgba(255,255,255,.12);
    box-shadow:inset 0 1px 0 rgba(255,255,255,.42),inset 0 -1px 0 rgba(0,0,0,.32),inset 0 0 20px rgba(124,92,255,.30),0 22px 54px rgba(0,0,0,.46);
    color:#F4F1FF;font:14px/1.55 sans-serif;
  }`;
  let host = document.getElementById('__gb');
  if (!host) {
    host = document.createElement('div'); host.id = '__gb';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:none;display:flex;flex-direction:column;gap:12px;padding:16px;overflow:hidden';
    const st = document.createElement('style'); st.id = '__gbcss'; st.textContent = CSS; document.head.appendChild(st);
    for (let i = 0; i < N; i++) {
      const p = document.createElement('div'); p.className = '__gbpanel';
      p.innerHTML = '<div style="font-size:10px;letter-spacing:.16em;text-transform:uppercase;opacity:.7">LUCID</div>' +
        '<p style="margin-top:8px">The difference is the goal, not the machine, and that is why the two get mixed up in ordinary speech.</p>';
      host.appendChild(p);
    }
    document.body.appendChild(host);
  }
  const panels = [...document.querySelectorAll('.__gbpanel')];
  const scroller = document.scrollingElement || document.documentElement;

  async function run(label) {
    const deltas = []; let last = performance.now(); let n = 0;
    await new Promise(done => {
      function step(t) {
        deltas.push(t - last); last = t;
        host.style.transform = 'translateY(' + (n % 2 ? 2 : 0) + 'px)';
        scroller.scrollTop = (n % 2 ? 40 : 0);
        panels.forEach(p => {
          const el = p.querySelector('p');
          if (el) el.textContent = el.textContent.slice(-180) + ' w' + (n % 7);
        });
        if (++n < FRAMES) requestAnimationFrame(step); else done();
      }
      requestAnimationFrame(step);
    });
    deltas.shift();
    const sorted = [...deltas].sort((a, b) => a - b);
    const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    const worst = sorted[sorted.length - 1];
    const over = deltas.filter(d => d > 32).length / deltas.length * 100;
    return { label, frames: deltas.length, avgMs: +avg.toFixed(2), p95Ms: +p95.toFixed(2),
             worstMs: +worst.toFixed(2), over32msPct: +over.toFixed(1),
             fps: +(1000 / avg).toFixed(1) };
  }

  const on = await run('glass_on');
  panels.forEach(p => { p.style.webkitBackdropFilter = 'none'; p.style.backdropFilter = 'none'; });
  await new Promise(r => setTimeout(r, 400));
  const off = await run('glass_off');
  host.remove(); const st = document.getElementById('__gbcss'); if (st) st.remove();
  return JSON.stringify({ glass_on: on, glass_off: off });
})()
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pkg', default='com.aethon.lucid')
    ap.add_argument('--frames', type=int, default=180)
    ap.add_argument('--panels', type=int, default=4)
    ap.add_argument('--port', type=int, default=9222)
    a = ap.parse_args()
    if not sh('adb', 'version'):
        print('NOT MEASURED: adb is not on this machine, so there is no device to measure')
        return 2
    pid = find_pid(a.pkg)
    if not pid:
        print('NOT MEASURED: ' + a.pkg + ' is not running on the device, so there is no WebView to measure')
        return 2
    page = None
    for attempt in range(6):
        try:
            subprocess.run(['adb', 'forward', 'tcp:%d' % a.port, 'localabstract:webview_devtools_remote_' + pid],
                           check=True, capture_output=True)
            tabs = json.load(urllib.request.urlopen('http://127.0.0.1:%d/json' % a.port, timeout=10))
            page = [t for t in tabs if t.get('type') == 'page'][0]
            break
        except Exception as e:
            print('retry %d %s' % (attempt, str(e)[:60]), file=sys.stderr)
            time.sleep(4)
    if page is None:
        print('NOT MEASURED: the WebView debug socket did not answer, so nothing was measured')
        return 2
    import websocket
    ws = websocket.create_connection(page['webSocketDebuggerUrl'], suppress_origin=True, timeout=180)
    n = [0]

    def ev(js):
        n[0] += 1
        ws.send(json.dumps({'id': n[0], 'method': 'Runtime.evaluate',
                            'params': {'expression': js, 'awaitPromise': True, 'returnByValue': True}}))
        while True:
            m = json.loads(ws.recv())
            if m.get('id') == n[0]:
                r = m.get('result', {})
                if 'exceptionDetails' in r:
                    return {'error': str(r['exceptionDetails'])[:300]}
                return r.get('result', {}).get('value')

    out = ev(BENCH.replace('__FRAMES__', str(a.frames)).replace('__PANELS__', str(a.panels)))
    ws.close()
    if not out or (isinstance(out, dict) and out.get('error')):
        print('NOT MEASURED: the bench loop did not return numbers: ' + str(out)[:300])
        return 2
    try:
        r = json.loads(out)
    except Exception:
        print('NOT MEASURED: the bench loop returned something that is not JSON: ' + str(out)[:300])
        return 2
    if not r.get('glass_on', {}).get('frames') or not r.get('glass_off', {}).get('frames'):
        print('NOT MEASURED: no frames were produced, so the numbers mean nothing: ' + out)
        return 2
    r['device'] = device_name()
    r['panels'] = a.panels
    on, off = r['glass_on'], r['glass_off']
    r['verdict'] = ('glass costs %.1f fps of %.1f and %+.1f ms at p95' %
                    (off['fps'] - on['fps'], off['fps'], on['p95Ms'] - off['p95Ms']))
    print(json.dumps(r))
    return 0


if __name__ == '__main__':
    sys.exit(main())
