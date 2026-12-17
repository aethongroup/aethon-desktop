#!/usr/bin/env python3
"""Photograph a desktop app's own console, tab by tab, by driving its real DOM over CDP.

Why CDP and not xdotool: a coordinate is a guess that breaks when a label changes length, and the
question here is what each named screen shows. So the tab labels are read out of the page, each tab is
clicked by its own element, and the frame is taken of the window as it is. The report names every tab
it found, whether the click changed the page, and what the page said afterwards.

Usage: desk-console-frames.py <port> <out-dir> [<label>]

Writes <out-dir>/<NN>-<slug>.png per tab, <out-dir>/templates-*.png for the template gallery when one
is found, and <out-dir>/frames.json describing all of it. Exit 0 when at least one frame was taken,
3 when the app could not be reached at all (that is the instrument, not the app).
"""
import json
import os
import re
import sys
import time
import urllib.request

import websocket  # websocket-client


def slug(s):
    s = re.sub(r"[^\w\u0600-\u06FF]+", "-", s, flags=re.U).strip("-")
    return (s[:40] or "screen").lower()


class CDP:
    def __init__(self, ws_url):
        # Electron refuses the handshake when a browser-style Origin header is present, which is what
        # the library sends by default: 403 from /json/... and a traceback that looks like a dead app.
        self.ws = websocket.create_connection(ws_url, timeout=40, suppress_origin=True)
        self.n = 0

    def call(self, method, **params):
        self.n += 1
        self.ws.send(json.dumps({"id": self.n, "method": method, "params": params}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == self.n:
                if "error" in msg:
                    raise RuntimeError(f"{method}: {msg['error']}")
                return msg.get("result", {})

    def js(self, expr, await_promise=True):
        r = self.call("Runtime.evaluate", expression=expr, returnByValue=True,
                      awaitPromise=await_promise, userGesture=True)
        if "exceptionDetails" in r:
            raise RuntimeError("js: " + json.dumps(r["exceptionDetails"])[:300])
        return r.get("result", {}).get("value")

    def shot(self, path):
        data = self.call("Page.captureScreenshot", format="png")["data"]
        import base64
        with open(path, "wb") as f:
            f.write(base64.b64decode(data))
        return os.path.getsize(path)


def page_target(port):
    """The app's own page, not a devtools or extension target."""
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=20) as r:
        pages = json.load(r)
    pages = [p for p in pages if p.get("type") == "page" and p.get("webSocketDebuggerUrl")]
    if not pages:
        return None
    # THE APP IS THE http PAGE, NOT THE TITLEBAR. IDENT exposes two page targets: the app at
    # http://127.0.0.1:<port>/?shell=1 and a file:// .../titlebar.html for the window chrome. Sorting by
    # URL length picked the titlebar - 18 elements, the text "IDENT", no tabs - and four runs reported
    # that a console on screen had no screens. http first, then the longest URL.
    pages.sort(key=lambda p: (0 if p.get("url", "").startswith("http") else 1,
                              -len(p.get("url", ""))))
    return pages[0]


def main():
    port = sys.argv[1] if len(sys.argv) > 1 else "9222"
    out = sys.argv[2] if len(sys.argv) > 2 else "frames"
    label = sys.argv[3] if len(sys.argv) > 3 else "app"
    os.makedirs(out, exist_ok=True)

    target = None
    for _ in range(30):
        try:
            target = page_target(port)
            if target:
                break
        except Exception:
            pass
        time.sleep(2)
    if not target:
        print("CANNOT MEASURE: no page target on the debugging port; the window may not have opened")
        return 3

    try:
        c = CDP(target["webSocketDebuggerUrl"])
    except Exception as e:
        print(f"CANNOT MEASURE: the debugging socket refused the connection ({e}); nothing was photographed")
        return 3
    c.call("Page.enable")
    c.call("Runtime.enable")

    # What the instrument can actually see, printed before any conclusion: every page target the app
    # exposes, and what the page we attached to holds. Three runs reported "no tabs" about a console that
    # was on screen, and this list would have said which page that was in one line instead of three runs.
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=20) as r:
            all_targets = json.load(r)
        print("targets the app exposes:")
        for t in all_targets:
            print("  %s\t%r\t%r" % (t.get("type"), t.get("url"), t.get("title")))
    except Exception as e:
        print(f"could not list targets: {e}")
    try:
        print("page state:", c.js("[document.readyState, document.title, (document.body&&document.body.innerText||'').length, document.querySelectorAll('*').length]"))
        print("body sample:", ((c.js("((document.body&&document.body.innerText)||'').slice(0,200)") or "")).replace("\n", " | "))
    except Exception as e:
        print(f"could not read the page: {e}")

    report = {"label": label, "url": target.get("url"), "title": target.get("title"),
              "viewport": c.js("[innerWidth, innerHeight]"), "tabs": [], "templates": None}
    print(f"connected: {target.get('url')} at {report['viewport']}")

    # What the app calls its own screens, read from the DOM and never typed here. A fixed selector list
    # guessed at markup and found zero tabs on a console that plainly had them; the nav is found instead
    # as the parent holding the most short-text controls, which is what a tab bar is whatever it is built
    # from.
    tabs = c.js("""
      (() => {
        const vis = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
        const cand = [...document.querySelectorAll('button, a, [role=tab], li, .tab')]
          .filter(e => vis(e) && (e.textContent || '').trim().length >= 2
                       && (e.textContent || '').trim().length <= 24);
        const byParent = new Map();
        for (const e of cand) {
          const p = e.parentElement; if (!p) continue;
          if (!byParent.has(p)) byParent.set(p, []);
          byParent.get(p).push(e);
        }
        let best = null, bestN = 0;
        for (const [p, els] of byParent) { if (els.length > bestN) { bestN = els.length; best = els; } }
        if (!best || bestN < 3) return [];
        return best.map((e, i) => ({i, text: (e.textContent || '').trim()}));
      })()
    """) or []
    # The console is not there the moment the window is: the app paints an opening first and ignores input
    # until it is done, so a single read at eight seconds found an empty page twice and called a console
    # that was plainly on screen "no screens". This waits for the tab bar itself - the thing being
    # measured - and gives up loudly rather than photographing the opening.
    for attempt in range(30):
        if len(tabs) >= 3:
            break
        time.sleep(2)
        tabs = c.js("""
          (() => {
            const vis = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
            const cand = [...document.querySelectorAll('button, a, [role=tab], li, .tab')]
              .filter(e => vis(e) && (e.textContent || '').trim().length >= 2
                           && (e.textContent || '').trim().length <= 24);
            const byParent = new Map();
            for (const e of cand) {
              const p = e.parentElement; if (!p) continue;
              if (!byParent.has(p)) byParent.set(p, []);
              byParent.get(p).push(e);
            }
            let best = null, bestN = 0;
            for (const [p, els] of byParent) { if (els.length > bestN) { bestN = els.length; best = els; } }
            if (!best || bestN < 3) return [];
            return best.map((e, i) => ({i, text: (e.textContent || '').trim()}));
          })()
        """) or []
    print(f"tabs found: {len(tabs)} -> {[t['text'] for t in tabs]}")

    for n, t in enumerate(tabs):
        try:
            clicked = c.js("""
              (() => {
                const want = %s;
                const vis = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
                const els = [...document.querySelectorAll('button, a, [role=tab], li, .tab')]
                  .filter(e => vis(e) && (e.textContent || '').trim() === want);
                if (!els.length) return false;
                els[0].scrollIntoView({block:'center'}); els[0].click(); return true;
              })()
            """ % json.dumps(t["text"]))
            if not clicked:
                print(f"  no element with the text {t['text']!r} on this screen any more")
        except Exception as e:
            print(f"  click failed on {t['text']}: {e}")
        time.sleep(1.6)
        body = c.js("(document.body.innerText||'').slice(0,1200)") or ""
        name = f"{n:02d}-{slug(t['text'])}.png"
        size = c.shot(os.path.join(out, name))
        row = {"index": n, "text": t["text"], "frame": name, "bytes": size,
               "first_lines": [x for x in body.splitlines() if x.strip()][:8],
               "chars": len(body)}
        report["tabs"].append(row)
        print(f"  {name}: {size} bytes, {len(body)} chars, first line: {row['first_lines'][:1]}")

    # The template gallery, if the console has one: click the thing that says so, then count what it shows.
    try:
        opened = c.js("""
          (() => {
            const want = /template|قالب|قوالب/i;
            const els = [...document.querySelectorAll('button, a, [role=tab], li')];
            const e = els.find(x => want.test((x.textContent || '').trim()) && (x.textContent||'').trim().length < 40);
            if (!e) return null;
            e.scrollIntoView({block:'center'}); e.click();
            return (e.textContent || '').trim();
          })()
        """)
        if opened:
            time.sleep(2.0)
            body = c.js("(document.body.innerText||'').slice(0,4000)") or ""
            cards = c.js("""
              (() => {
                const sels = ['.card', '[class*=tpl]', '[class*=template]', 'article'];
                let best = 0, which = null;
                for (const s of sels) {
                  const n = document.querySelectorAll(s).length;
                  if (n > best) { best = n; which = s; }
                }
                return {count: best, selector: which};
              })()
            """)
            name = "templates.png"
            size = c.shot(os.path.join(out, name))
            report["templates"] = {"opened_by": opened, "frame": name, "bytes": size,
                                   "cards": cards, "first_lines": [x for x in body.splitlines() if x.strip()][:20]}
            print(f"  templates: opened by '{opened}', {cards}, {size} bytes")
        else:
            print("  no template control found in this console")
    except Exception as e:
        print(f"  template pass failed: {e}")

    # The header question: the desktop came up in open mode ("Open mode: no login." with a "Turn on logins
    # (create admin)" button) while the phone came up asking for a sign-in. That is either a state or a
    # different app, and only a frame after the transition can say which. This clicks the control that
    # offers logins, photographs whatever it opens, and dumps its text so the next step knows what the
    # form asks for rather than guessing at it.
    try:
        opened = c.js("""
          (() => {
            const want = /turn on logins|create admin|log ?in|sign ?in/i;
            const vis = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
            const els = [...document.querySelectorAll('button, a, [role=button]')].filter(vis);
            const e = els.find(x => want.test((x.textContent || '').trim()));
            if (!e) return null;
            e.scrollIntoView({block:'center'}); e.click();
            return (e.textContent || '').trim();
          })()
        """)
        if opened:
            time.sleep(2.0)
            body = c.js("(document.body.innerText||'').slice(0,2000)") or ""
            name = "signin-1.png"
            size = c.shot(os.path.join(out, name))
            report["signin"] = {"opened_by": opened, "frame": name, "bytes": size,
                                "first_lines": [x for x in body.splitlines() if x.strip()][:20]}
            print(f"  signin: opened by {opened!r}, {size} bytes")
            print("  signin text:", " | ".join([x for x in body.splitlines() if x.strip()][:10]))
        else:
            print("  no control offering logins in this header")
    except Exception as e:
        print(f"  signin pass failed: {e}")

    with open(os.path.join(out, "frames.json"), "w", encoding="utf8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    print(f"wrote {out}/frames.json with {len(report['tabs'])} tab frames")
    return 0 if report["tabs"] else 3


if __name__ == "__main__":
    sys.exit(main())
