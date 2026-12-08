#!/usr/bin/env python3
"""Ask the PRISM page one question over its own WebView DevTools socket.

The parity gate drives the shell through the page's own buttons and functions, so every assertion is
about the app that is installed on the device, not about the source tree. This is deliberately a
one-expression tool: the bash gate decides what to ask and what the answer has to be, so a new check
never needs a new Python file.

Usage: prism-parity-probe.py '<javascript expression>'
Prints one JSON object: {"ok": true, "value": ...} or {"ok": false, "why": "..."} and exits non-zero.
"""
import json, os, subprocess, sys, time, urllib.request

ADB = os.environ.get("ADB", "adb")
PKG = "dev.aethongroup.prism"
PORT = int(os.environ.get("PROBE_PORT", "9222"))


def out(obj):
    print(json.dumps(obj, sort_keys=True), flush=True)


def fail(msg, **kw):
    out(dict(ok=False, why=msg, **kw))
    sys.exit(1)


def connect():
    pid = subprocess.run([ADB, "shell", "pidof", PKG], capture_output=True, text=True).stdout.strip()
    if not pid:
        fail("the app has no process, so there is no page to ask")
    sock = "webview_devtools_remote_%s" % pid.split()[0]
    subprocess.run([ADB, "forward", "--remove", "tcp:%d" % PORT], capture_output=True)
    f = subprocess.run([ADB, "forward", "tcp:%d" % PORT, "localabstract:%s" % sock],
                       capture_output=True, text=True)
    if f.returncode != 0:
        fail("no DevTools socket on %s: %s" % (sock, (f.stderr or f.stdout).strip()))
    pages = []
    for _ in range(30):
        try:
            tabs = json.load(urllib.request.urlopen("http://127.0.0.1:%d/json" % PORT, timeout=5))
            pages = [t for t in tabs if t.get("type") == "page"]
            if pages:
                break
        except Exception:
            pass
        time.sleep(1)
    if not pages:
        fail("the socket never listed a page target")
    want = [t for t in pages if "index.html" in (t.get("url") or "") or "appassets" in (t.get("url") or "")]
    if not want:
        fail("no page target is the app's bundle", urls=[t.get("url") for t in pages])
    import websocket
    ws = websocket.create_connection(want[0]["webSocketDebuggerUrl"], suppress_origin=True, timeout=60)
    return ws


def main():
    if len(sys.argv) < 2:
        fail("usage: prism-parity-probe.py '<js expression>'")
    js = sys.argv[1]
    ws = connect()
    seq = 0
    try:
        seq += 1
        ws.send(json.dumps({"id": seq, "method": "Runtime.evaluate", "params": {
            "expression": js, "returnByValue": True, "awaitPromise": True, "userGesture": True}}))
        while True:
            m = json.loads(ws.recv())
            if m.get("id") == seq:
                if "error" in m:
                    fail("Runtime.evaluate failed: %s" % m["error"])
                r = m["result"]
                if r.get("exceptionDetails"):
                    fail("the page threw: %s" % json.dumps(r["exceptionDetails"])[:300])
                out({"ok": True, "value": r["result"].get("value")})
                return
    finally:
        try:
            ws.close()
        except Exception:
            pass


if __name__ == "__main__":
    main()
