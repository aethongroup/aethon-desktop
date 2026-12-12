"""Talk to the Al-Hayat WebView's devtools socket on a device, through adb.

The app only opens that socket when it is launched with `--ez webdebug true`; a launch from the icon
never carries the extra, so this is the one thing that lets a harness see page content in a release
build. Everything worth asserting in Al-Hayat is page content, so without it a device run has one
blank WebView node and nothing to read.

  python3 tools/device/alhayat_cdp.py '<js expression>' ['<js expression>' ...]
  prints `JS <value>` per expression; NO-PROCESS / NO-CDP on the failure paths, exit 1.
"""
import json, subprocess, sys, time, urllib.request
try:
    import websocket
except ImportError:
    print('NO-WS: the websocket module is not installed here, so nothing on the device was read')
    sys.exit(3)

PKG = 'com.datum.alhayat'
pid = ''
for _ in range(20):
    out = subprocess.run(['adb', 'shell', 'ps', '-A'], capture_output=True, text=True).stdout
    for ln in out.splitlines():
        p = ln.split()
        if len(p) >= 9 and p[-1] == PKG:
            pid = p[1]
            break
    if pid:
        break
    time.sleep(2)
if not pid:
    print('NO-PROCESS')
    sys.exit(1)

page = None
for attempt in range(6):
    try:
        subprocess.run(['adb', 'forward', 'tcp:9222', 'localabstract:webview_devtools_remote_' + pid],
                       check=True, capture_output=True)
        tabs = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=10))
        page = [t for t in tabs if t.get('type') == 'page'][0]
        break
    except Exception as e:
        print('retry', attempt, str(e)[:60])
        time.sleep(4)
if page is None:
    print('NO-CDP')
    sys.exit(1)

ws = websocket.create_connection(page['webSocketDebuggerUrl'], suppress_origin=True, timeout=60)
n = [0]


def ev(js):
    n[0] += 1
    ws.send(json.dumps({'id': n[0], 'method': 'Runtime.evaluate',
                        'params': {'expression': js, 'awaitPromise': True, 'returnByValue': True,
                                   'userGesture': True}}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == n[0]:
            return m.get('result', {}).get('result', {}).get('value')


for expr in sys.argv[1:]:
    print('JS ' + str(ev(expr)))
