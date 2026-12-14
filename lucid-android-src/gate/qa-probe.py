#!/usr/bin/env python3
"""The DOM-level half of the LUCID device gate, asked over the WebView's DevTools socket.

Why this exists: the release APK has no DevTools socket, and it will not be given one, because that
weakens the shipped app to make our testing easier. So the numbers the pixels cannot give - the CSS
viewport width at 360, whether the settings panel actually scrolls, whether a sent message becomes a
node - are read from a QA variant built from the same tree, and the report says which binary each
verdict came from.

Every probe prints one JSON line. A probe that cannot reach the page is a FAIL, never a pass: an
unmeasured value and a passing value must not look the same.
"""
import json, os, subprocess, sys, time, urllib.request

ADB = "adb"
PKG = "com.aethon.lucid.qa"
PORT = 9222


def sh(*args, **kw):
    return subprocess.run(args, capture_output=True, text=True, **kw).stdout.strip()


def out(**kw):
    print(json.dumps(kw, sort_keys=True), flush=True)


def fail(msg, **kw):
    out(ok=False, why=msg, **kw)
    sys.exit(1)


def connect():
    pid = sh(ADB, "shell", "pidof", PKG)
    if not pid:
        fail("the QA variant has no process, so there is no WebView to ask")
    sock = "webview_devtools_remote_%s" % pid.split()[0]
    sh(ADB, "forward", "--remove", "tcp:%d" % PORT)
    fwd = subprocess.run([ADB, "forward", "tcp:%d" % PORT, "localabstract:%s" % sock],
                         capture_output=True, text=True)
    if fwd.returncode != 0:
        fail("adb forward to %s failed: %s" % (sock, (fwd.stderr or fwd.stdout).strip()))
    for _ in range(40):
        try:
            raw = urllib.request.urlopen("http://127.0.0.1:%d/json/list" % PORT, timeout=3).read()
            targets = json.loads(raw)
            if targets:
                break
        except Exception:
            pass
        time.sleep(0.5)
    else:
        fail("the DevTools socket never listed a target, so nothing here was measured")
    # A WebView can hold more than one page target. Pick the bundle's own page, and say so if there
    # is none - a probe that silently reads the wrong page is how a green reading becomes a lie.
    pages = [t for t in targets if t.get("type") == "page"]
    if not pages:
        fail("no page target on the socket, only: %s" % [t.get("type") for t in targets])
    want = [t for t in pages if "index.html" in (t.get("url") or "") or "localhost" in (t.get("url") or "")]
    if not want:
        fail("no page target is the app's own bundle", urls=[t.get("url") for t in pages])
    tgt = want[0]
    out(ok=True, probe="target", url=tgt.get("url"), title=tgt.get("title"))
    import websocket
    ws = websocket.create_connection(tgt["webSocketDebuggerUrl"], suppress_origin=True, timeout=30)
    seq = [0]

    def ev(expr):
        seq[0] += 1
        ws.send(json.dumps({"id": seq[0], "method": "Runtime.evaluate",
                            "params": {"expression": expr, "returnByValue": True, "awaitPromise": True}}))
        while True:
            msg = json.loads(ws.recv())
            if msg.get("id") == seq[0]:
                if "error" in msg:
                    fail("Runtime.evaluate failed: %s" % msg["error"])
                r = msg["result"]
                if r.get("exceptionDetails"):
                    fail("the page threw: %s" % json.dumps(r["exceptionDetails"])[:400])
                return r["result"].get("value")

    return ws, ev


def width_probe(ev):
    """The 360px layout, measured rather than eyeballed: the CSS viewport, anything sticking out
    past it, and where the composer sits against the visible height."""
    # Both rects are needed at their resting place, with the keyboard down and something in the field: the
    # send button has no box at all while the composer is empty (it measured 0x0 at both widths on run
    # 47989604256), and a focused field lifts the bar with the keyboard. So: blur, then give the field a
    # value the way the app's own typing does, without focusing it.
    ev("""(function(){var a=document.activeElement; if(a&&a.blur) a.blur();
      var i=document.getElementById('input');
      if(i){ i.value='x'; i.dispatchEvent(new Event('input',{bubbles:true})); }
      return 1;})()""")
    time.sleep(0.4)
    out(ok=True, probe="width-360", css_width=ev("document.documentElement.clientWidth"),
        dpr=ev("window.devicePixelRatio"),
        overflow_x=ev("document.documentElement.scrollWidth - document.documentElement.clientWidth"),
        wide=ev("""(function(){var w=document.documentElement.clientWidth,bad=[];
          document.querySelectorAll('body *').forEach(function(e){
            var r=e.getBoundingClientRect();
            if(r.width>0 && r.right>w+1){bad.push((e.id?'#'+e.id:e.tagName)+' right='+Math.round(r.right));}
          });
          return bad.slice(0,12);})()"""),
        composer=ev("""(function(){var c=document.getElementById('composer'); if(!c) return 'none';
          var r=c.getBoundingClientRect(); return {top:Math.round(r.top), bottom:Math.round(r.bottom), w:Math.round(r.width), vh:window.innerHeight};})()"""),
        # The send button by its own id, in the same reading as the composer, so the device gate taps the
        # element rather than a percentage of the screen.
        send=ev("""(function(){var b=document.getElementById('sendBtn'); if(!b) return 'none';
          var r=b.getBoundingClientRect(); var cs=getComputedStyle(b);
          return {top:Math.round(r.top), bottom:Math.round(r.bottom),
          left:Math.round(r.left), right:Math.round(r.right), w:Math.round(r.width),
          display:cs.display, visibility:cs.visibility, opacity:cs.opacity, vh:window.innerHeight};})()"""))
    ev("(function(){var i=document.getElementById('input'); if(i){ i.value=''; i.dispatchEvent(new Event('input',{bubbles:true})); } return 1;})()")



def shot(name):
    """A frame taken from inside the probe, so the picture and the numbers are the same moment."""
    path = os.path.join(os.environ.get("OUT", "/tmp/lucid-qa"), name + ".png")
    with open(path, "wb") as f:
        f.write(subprocess.run([ADB, "exec-out", "screencap", "-p"], capture_output=True).stdout)
    return os.path.getsize(path)


def halo_probe(ev):
    """The composer's weight, in both themes at the width the run is at.

    A bright ring in a screenshot can be a focus state, a theme's glass, or a software renderer
    blooming a backdrop filter, and comparing a dark 412 frame with a light 360 frame moves all three
    at once. So: the same width, both themes, focused and blurred, with the computed style reported
    beside each frame.
    """
    width = ev("document.documentElement.clientWidth")
    for _ in range(2):
        theme = ev("document.documentElement.dataset.theme || 'none'")
        for state in ("focused", "blurred"):
            if state == "focused":
                ev("(function(){var c=document.getElementById('composer');var t=c&&c.querySelector('textarea');if(t)t.focus();return 1;})()")
            else:
                ev("(function(){var a=document.activeElement;if(a&&a.blur)a.blur();return 1;})()")
            time.sleep(0.5)
            out(ok=True, probe="halo", width=width, theme=theme, state=state,
                focus_within=ev("(function(){var c=document.getElementById('composer');return c?c.matches(':focus-within'):'no composer';})()"),
                shadow=ev("(function(){var c=document.getElementById('composer');return c?getComputedStyle(c).boxShadow:'none';})()"),
                border=ev("(function(){var c=document.getElementById('composer');return c?getComputedStyle(c).borderColor:'none';})()"),
                backdrop=ev("(function(){var c=document.getElementById('composer');return c?getComputedStyle(c).backdropFilter:'none';})()"),
                shot_bytes=shot("halo-%s-%s-%s" % (width, theme, state)))
        switched = ev("(function(){var b=document.getElementById('themeBtn');if(!b)return 'no themeBtn';b.click();return 'clicked';})()")
        out(ok=True, probe="halo-theme-switch", to=switched, now=ev("document.documentElement.dataset.theme || 'none'"))
        time.sleep(0.8)

REFUSAL = "cannot sign in"

def auth_probe(ev):
    """The sign-in sheet, opened from the page's own control, and the sentence that must not be there.

    The defect was a sheet that refused before anything was typed: "This address cannot sign in. Open the
    app on its main address". So the row opens the sheet, reads its text, and reports both the sentence's
    presence and the origin that produced it. A control that cannot be found is a could-not-run, never a
    pass - the sheet not opening is not the same as the sheet being clean.
    """
    before = ev("document.body.innerText.length")
    found = ev("""(function(){
      var b=[].slice.call(document.querySelectorAll('button,a,[role=button],div[onclick]'));
      var want=b.filter(function(e){var t=((e.textContent||'')+' '+(e.getAttribute('aria-label')||'')).toLowerCase();
        return /sign in|sign-in|log in|login|تسجيل الدخول|دخول/.test(t);});
      if(!want.length) return 'none';
      var e=want[0]; e.click(); return (e.textContent||'').trim().slice(0,40) || (e.getAttribute('aria-label')||'').slice(0,40);
    })()""")
    if found == "none":
        fail("no sign-in control on the page, so the sheet was not opened and the refusal line was not tested",
             probe="auth", origin=ev("location.origin"))
    time.sleep(2.5)
    text = ev("(function(){var d=document.querySelector('[role=dialog],dialog,.sheet,.modal')||document.body;return d.innerText||'';})()")
    lowered = (text or "").lower()
    hit = REFUSAL in lowered
    around = ""
    if hit:
        i = lowered.index(REFUSAL)
        around = (text[max(0, i - 120):i + 160]).replace("\n", " | ")
    out(ok=not hit, probe="auth", control=found, refusal_present=hit, refusal_text=around,
        origin=ev("location.origin"), sheet_chars=len(text or ""), body_grew=len(text or "") > before)
    if hit:
        fail("the sign-in sheet refuses before anything is typed: %r, on origin %s" % (around, ev("location.origin")),
             probe="auth", origin=ev("location.origin"))


def main():
    mode = os.environ.get("MODE", "full")
    ws, ev = connect()
    # The origin the WebView actually presents, read from the page. capacitor.config.json says
    # lucid-aethon.pages.dev but that is what the Bridge reads, not what the page reported, and the whole
    # defect this gate is chasing is the gap between those two - so both are printed, side by side.
    out(ok=True, probe="origin", origin=ev("location.origin"), href=ev("location.href"),
        bridge_hostname=ev("(function(){try{return (window.Capacitor&&Capacitor.config&&Capacitor.config.server&&Capacitor.config.server.hostname)||'none';}catch(e){return 'threw';}})()"),
        api_base=ev("(function(){try{return window.API_BASE||(window.LUCID_SRC&&window.LUCID_SRC.apiBase)||'none';}catch(e){return 'threw';}})()"))
    out(ok=True, probe="page", href=ev("location.href"), ready=ev("document.readyState"),
        has_bundle=ev("typeof window.LUCID_SRC"), keys=ev("window.LUCID_SRC ? window.LUCID_SRC.length : -1"),
        lang=ev("document.documentElement.lang || ''"),
        css_width=ev("document.documentElement.clientWidth"),
        dpr=ev("window.devicePixelRatio"),
        inner=ev("window.innerWidth + 'x' + window.innerHeight"))

    if mode == "auth":
        auth_probe(ev)
        ws.close()
        out(ok=True, probe="done", mode=mode)
        return

    if mode == "halo":
        halo_probe(ev)
        ws.close()
        out(ok=True, probe="done", mode=mode)
        return

    if mode == "width":
        # The width is asserted, not just reported: a `wm size` override that silently does not take
        # leaves the app at its physical width, and a pass that photographs 412 CSS px is not a 360 pass.
        w = ev("document.documentElement.clientWidth")
        if str(w) != "360":
            out(ok=False, probe="width-360", why="the page is %s CSS px wide, not 360, so the display override did not take and this is not a 360 pass" % w, css_width=w)
            ws.close()
            return
        width_probe(ev)
        ws.close()
        out(ok=True, probe="done", mode=mode)
        return

    # launch: the app's own report that it is built, and the opening screen gone
    out(ok=True, probe="launch",
        app_up=ev("typeof window.__lucidAppUp === 'number' ? window.__lucidAppUp : -1"),
        overlay=ev("(function(){var o=document.getElementById('open')||document.querySelector('.open');return o?getComputedStyle(o).display+'/'+getComputedStyle(o).opacity:'none'})()"),
        body_children=ev("document.body.children.length"),
        first_paint=ev("(function(){var e=performance.getEntriesByType('paint')||[];var o={};for(var i=0;i<e.length;i++){o[e[i].name]=Math.round(e[i].startTime)}return o})()"))

    # the settings panel: does it open, and does its content actually scroll
    out(ok=True, probe="settings", open=ev("""(function(){
      var b=document.getElementById('settingsBtn'); if(!b) return 'no button';
      b.click(); var m=document.getElementById('settings');
      if(!m) return 'no modal';
      var cs=getComputedStyle(m);
      return (m.hidden?'hidden ':'shown ')+cs.display;
    })()"""))
    time.sleep(1.0)
    out(ok=True, probe="settings-scroll", geom=ev("""(function(){
      var m=document.getElementById('settings'); if(!m) return {err:'no modal'};
      var box=null, best=0;
      m.querySelectorAll('*').forEach(function(el){
        var cs=getComputedStyle(el);
        if(/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2 && el.scrollHeight > best){best=el.scrollHeight;box=el;}
      });
      if(!box) return {err:'no scrolling element inside the panel', panelH:m.clientHeight, panelSH:m.scrollHeight};
      var before=box.scrollTop; box.scrollTop=box.scrollHeight;
      var after=box.scrollTop;
      return {tag:box.tagName+(box.id?'#'+box.id:''), clientH:box.clientHeight, scrollH:box.scrollHeight,
              maxScroll:box.scrollHeight-box.clientHeight, before:before, after:after,
              moved:after>before, atBottom:after+box.clientHeight>=box.scrollHeight-2};
    })()"""))
    time.sleep(0.5)
    out(ok=True, probe="settings-tabs", tabs=ev("""(function(){
      var t=document.getElementById('settingsTabs'); if(!t) return {err:'no tabs'};
      return {count:t.children.length, labels:Array.prototype.map.call(t.children,function(e){return e.textContent.trim()})};
    })()"""))
    ev("(function(){var c=document.getElementById('closeSettings'); if(c) c.click();})()")
    time.sleep(0.5)

    # a chat send: type into the composer, submit the form, then count what appeared
    before = ev("document.querySelectorAll('#messages > *').length")
    typed = "gate check"
    out(ok=True, probe="send-typed", before=before, set=ev("""(function(){
      var i=document.getElementById('input'); if(!i) return 'no composer';
      i.focus(); i.value=%s; i.dispatchEvent(new Event('input',{bubbles:true}));
      var b=document.getElementById('sendBtn');
      if(!b) return 'no send button';
      var cs=getComputedStyle(b);
      return {value:i.value, disabled:!!b.disabled, visible:cs.display!=='none'&&cs.visibility!=='hidden'};
    })()""" % json.dumps(typed)))
    time.sleep(0.5)
    ev("(function(){var f=document.getElementById('composer'); if(f) f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));})()")
    time.sleep(6)
    out(ok=True, probe="send-after", after=ev("document.querySelectorAll('#messages > *').length"),
        text=ev("(document.getElementById('messages')||{}).innerText ? document.getElementById('messages').innerText.slice(0,400) : ''"),
        composer_value=ev("(document.getElementById('input')||{}).value || ''"))

    width_probe(ev)
    ws.close()
    out(ok=True, probe="done")


if __name__ == "__main__":
    main()
