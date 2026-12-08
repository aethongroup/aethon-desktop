#!/usr/bin/env python3
"""Record what the app's own WebView asks for on a cold start, and what comes back.

The launcher icons render as the app's "OR" fallback on the phone and as full colour
tiles on the web. A screenshot shows the symptom and nothing else, so this asks the
page itself: every request it makes, the scheme and status of each, every failure with
its reason, and everything the console logged. No guessing about CORS or the file://
origin - the log says which it was.

usage: netcapture.py [--seconds 25] [--out ev/netlog.json]
"""
import argparse
import json
import subprocess
import sys
import time
import urllib.request


def sh(*a):
    try:
        return subprocess.run(a, capture_output=True, text=True).stdout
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pkg', default='com.aethon.orion')
    ap.add_argument('--port', type=int, default=9222)
    ap.add_argument('--seconds', type=float, default=25)
    ap.add_argument('--out', default='ev/netlog.json')
    a = ap.parse_args()

    pid = find_pid(a.pkg)
    if not pid:
        print('FAIL: %s is not running, so its WebView was never asked' % a.pkg)
        return 1
    page = None
    for _ in range(6):
        try:
            subprocess.run(['adb', 'forward', 'tcp:%d' % a.port,
                            'localabstract:webview_devtools_remote_' + pid],
                           check=True, capture_output=True)
            tabs = json.load(urllib.request.urlopen(
                'http://127.0.0.1:%d/json' % a.port, timeout=10))
            pages = [t for t in tabs if t.get('type') == 'page']
            # The app can hold more than one page target: the bridge test that opens a
            # link in its own window leaves one behind, and run 47949930348's capture
            # attached to https://example.com/ and reported a bundle it had never seen.
            # The bundle's page is the target whose URL is the app's own assets.
            mine = [t for t in pages
                    if '/assets/www/index.html' in (t.get('url') or '')
                    or 'android_asset/www/index.html' in (t.get('url') or '')]
            if not mine:
                print('FAIL: no page target is the app\'s own page; the targets were: %s'
                      % ', '.join((t.get('url') or '?') for t in pages))
                return 1
            page = mine[0]
            break
        except Exception as e:
            print('retry: %s' % str(e)[:80], file=sys.stderr)
            time.sleep(3)
    if not page:
        print('FAIL: the WebView debug socket did not answer')
        return 1
    print('attaching to %s  (%s)' % (page.get('url'), page.get('title')))

    import websocket
    ws = websocket.create_connection(page['webSocketDebuggerUrl'],
                                     suppress_origin=True, timeout=30)
    n = [0]

    def send(method, params=None):
        n[0] += 1
        ws.send(json.dumps({'id': n[0], 'method': method, 'params': params or {}}))
        return n[0]

    for dom in ('Network.enable', 'Page.enable', 'Log.enable', 'Runtime.enable'):
        send(dom)
    time.sleep(0.6)
    # A reload is the cold start: it replays every request the page makes on open.
    send('Page.reload', {'ignoreCache': True})

    reqs, resps, fails, logs, console, exceptions = {}, {}, [], [], [], []
    started = time.time()
    idle_since = None
    ws.settimeout(1.0)
    while time.time() - started < a.seconds:
        try:
            m = json.loads(ws.recv())
        except Exception:
            continue
        meth = m.get('method')
        p = m.get('params') or {}
        if meth == 'Network.requestWillBeSent':
            r = p.get('request') or {}
            reqs[p.get('requestId')] = {'url': r.get('url'), 'method': r.get('method')}
            idle_since = None
        elif meth == 'Network.responseReceived':
            r = p.get('response') or {}
            resps[p.get('requestId')] = {'status': r.get('status'),
                                         'mime': r.get('mimeType'),
                                         'url': r.get('url')}
        elif meth == 'Network.loadingFailed':
            f = {'url': (reqs.get(p.get('requestId')) or {}).get('url'),
                 'error': p.get('errorText'),
                 'blocked': p.get('blockedReason'),
                 'cors': p.get('corsErrorStatus')}
            fails.append(f)
        elif meth == 'Log.entryAdded':
            e = p.get('entry') or {}
            logs.append({'level': e.get('level'), 'text': (e.get('text') or '')[:300],
                         'url': (e.get('url') or '')[:160]})
        elif meth == 'Runtime.consoleAPICalled':
            args = ' '.join(str(x.get('value', x.get('description', '')))
                            for x in (p.get('args') or []))[:300]
            console.append({'type': p.get('type'), 'text': args})
        elif meth == 'Runtime.exceptionThrown':
            d = p.get('exceptionDetails') or {}
            exceptions.append({'text': (d.get('text') or '')[:200],
                               'url': (d.get('url') or '')[:160]})
    ws.close()

    out = {'page': page.get('url'), 'requests': list(reqs.values()),
           'responses': resps, 'failed': fails, 'log': logs,
           'console': console, 'exceptions': exceptions}
    with open(a.out, 'w') as f:
        json.dump(out, f, indent=1)

    def scheme(u):
        u = u or ''
        return u.split(':')[0] if ':' in u else '(none)'

    by_scheme = {}
    for r in reqs.values():
        by_scheme[scheme(r['url'])] = by_scheme.get(scheme(r['url']), 0) + 1
    print('requests: %d  by scheme: %s' % (len(reqs), by_scheme))
    statuses = {}
    for rid, r in resps.items():
        statuses[r['status']] = statuses.get(r['status'], 0) + 1
    print('responses by status: %s' % statuses)
    print('failed requests: %d' % len(fails))
    for f in fails[:25]:
        print('  FAILED %s  error=%s blocked=%s cors=%s'
              % (f['url'], f['error'], f['blocked'], f['cors']))
    icons = [r for r in reqs.values() if '/assets/' in (r['url'] or '')]
    print('icon requests (url contains /assets/): %d' % len(icons))
    for r in icons[:8]:
        st = (resps.get(next((k for k, v in reqs.items() if v is r), '')) or {}).get('status')
        print('  %s -> %s' % (r['url'], st))
    print('console: %d entries, exceptions: %d' % (len(console), len(exceptions)))
    for c in console[:15]:
        print('  [%s] %s' % (c['type'], c['text']))
    for e in exceptions[:8]:
        print('  EXC %s %s' % (e['text'], e['url']))
    for l in logs[:12]:
        print('  LOG [%s] %s %s' % (l['level'], l['text'], l['url']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
