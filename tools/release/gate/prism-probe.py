#!/usr/bin/env python3
"""Ask the PRISM page what it drew, over its own WebView DevTools socket.

Every assertion comes from PRISM's markup, not from another product's: the shell is #app, the About
button is #btnAbout, the file picker is #fileIn, the projects panel opens from #btnProjects and a new
project is #btnPmNew. A probe that cannot reach the page fails rather than reporting a blank value.
"""
import json, os, subprocess, sys, time, urllib.request

ADB = "adb"
PKG = "dev.aethongroup.prism"
PORT = 9222
MODE = os.environ.get("MODE", "full")


def out(**kw):
    print(json.dumps(kw, sort_keys=True), flush=True)


def fail(msg, **kw):
    out(ok=False, why=msg, **kw)
    sys.exit(1)


def connect():
    pid = subprocess.run([ADB, "shell", "pidof", PKG], capture_output=True, text=True).stdout.strip()
    if not pid:
        fail("the app has no process, so there is no page to ask")
    sock = "webview_devtools_remote_%s" % pid.split()[0]
    subprocess.run([ADB, "forward", "--remove", "tcp:%d" % PORT], capture_output=True)
    f = subprocess.run([ADB, "forward", "tcp:%d" % PORT, "localabstract:%s" % sock], capture_output=True, text=True)
    if f.returncode != 0:
        fail("no DevTools socket on %s: %s" % (sock, (f.stderr or f.stdout).strip()))
    for _ in range(30):
        try:
            tabs = json.load(urllib.request.urlopen("http://127.0.0.1:%d/json" % PORT, timeout=5))
            pages = [t for t in tabs if t.get("type") == "page"]
            if pages:
                break
        except Exception:
            pass
        time.sleep(1)
    else:
        fail("the socket never listed a page target")
    want = [t for t in pages if "index.html" in (t.get("url") or "") or "localhost" in (t.get("url") or "")]
    if not want:
        fail("no page target is the app's bundle", urls=[t.get("url") for t in pages])
    tgt = want[0]
    import websocket
    ws = websocket.create_connection(tgt["webSocketDebuggerUrl"], suppress_origin=True, timeout=60)
    seq = [0]

    def ev(js):
        seq[0] += 1
        ws.send(json.dumps({"id": seq[0], "method": "Runtime.evaluate",
                            "params": {"expression": js, "returnByValue": True, "awaitPromise": True, "userGesture": True}}))
        while True:
            m = json.loads(ws.recv())
            if m.get("id") == seq[0]:
                if "error" in m:
                    fail("Runtime.evaluate failed: %s" % m["error"])
                r = m["result"]
                if r.get("exceptionDetails"):
                    fail("the page threw: %s" % json.dumps(r["exceptionDetails"])[:300])
                return r["result"].get("value")
    return ws, ev


def main():
    ws, ev = connect()
    out(ok=True, probe="page", href=ev("location.href"), title=ev("document.title || ''"),
        css_width=ev("document.documentElement.clientWidth"), dpr=ev("window.devicePixelRatio"))
    shell = ev('JSON.stringify({app:!!document.getElementById("app"),about:!!document.getElementById("btnAbout"),picker:!!document.getElementById("fileIn"),projects:!!document.getElementById("btnProjects"),newp:!!document.getElementById("btnPmNew"),text:(document.body.innerText||"").length})')
    sh = json.loads(shell)
    out(ok=True, probe="shell", **sh)
    if not sh["app"]:
        fail("PRISM shell #app is not in the page")
    if sh["text"] < 200:
        fail("the app rendered nothing", text=sh["text"])

    if MODE == "width":
        _w = ev("document.documentElement.clientWidth")
        if str(_w) != "360":
            fail("the page is %s CSS px wide, not 360, so the display override did not take and this is not a 360 pass" % _w, probe="width-360", css_width=_w)
        out(ok=True, probe="width-360", css_width=_w,
            overflow_x=ev("document.documentElement.scrollWidth - document.documentElement.clientWidth"),
            wide=ev("""(function(){var w=document.documentElement.clientWidth,bad=[];
              document.querySelectorAll('body *').forEach(function(e){var r=e.getBoundingClientRect();
                if(r.width>0&&r.right>w+1){bad.push((e.id?'#'+e.id:e.tagName)+' right='+Math.round(r.right));}});
              return bad.slice(0,10);})()"""))
        ws.close(); out(ok=True, probe="done", mode=MODE); return

    opened = ev("""(function(){var b=document.getElementById('btnProjects');
      if(!b) return 'no projects button'; b.click(); return 'clicked';})()""")
    out(ok=True, probe="projects-panel", result=opened,
        visible=ev("(function(){var p=document.getElementById('pmod'); if(!p) return 'no #pmod'; return getComputedStyle(p).display+'/'+(p.hidden?'hidden':'shown');})()"))
    time.sleep(1.5)
    made = ev("""(function(){var b=document.getElementById('btnPmNew');
      if(!b) return 'no new-project button'; b.click(); return 'clicked';})()""")
    time.sleep(2.5)
    out(ok=True, probe="new-project", result=made,
        after=ev("""(function(){var ids=['btnExport','addTrack','btnPlay','fileIn'];
          var o={}; ids.forEach(function(i){var e=document.getElementById(i); o[i]=e?getComputedStyle(e).display!=='none':false;});
          o.text=(document.body.innerText||'').length; return o;})()"""))
    ws.close()
    out(ok=True, probe="done", mode=MODE)


if __name__ == "__main__":
    main()
