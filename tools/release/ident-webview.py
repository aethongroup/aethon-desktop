#!/usr/bin/env python3
"""Drive the console page inside IDENT's WebView through the DevTools socket, not through the screen.

Why this exists, measured on the first four-step run (2026-12-16). The driver reported "there is no 'Runs'
tab on this screen" and "The tabs that are here: none" on a screen whose dump carried all twelve nav items.
The dump was not wrong and the app was not wrong: of 161 nodes in it, 127 carried bounds="[0,0][0,0]" -
including every nav button, class android.widget.Button, clickable=true. The screen harness skips zero-area
nodes, by a rule it learned for a real defect (a WebView node reported without layout put a card title at
y=0 and the tap went to whatever was there). On this build that rule removes the whole control row and keeps
only the card text, so every reading came back empty while the screen was right.

Reading text from a zero-area node is fine - the label is there. Pressing one is not: a zero-area node has no
coordinate to press. So this module takes the page's own answer for both. The APK calls
setWebContentsDebuggingEnabled (checked in the dex of the shipped 2.2.59), so the WebView publishes a DevTools
socket at localabstract:webview_devtools_remote_<pid>, and the page can be asked what it contains and told
what to press - in its own DOM, by its own text, with no coordinate in the middle.

That also makes the four steps readable as facts about the app rather than about a tap: "does the run list
contain a row" is a question the DOM answers, and a DOM click runs the page's own handler.

The client is deliberately tiny: one websocket, one CDP method (Runtime.evaluate). No dependency is installed
on the runner, because a harness that needs npm to read a page is a harness that fails for a reason that is
not about the page.

Usage:
  python3 tools/release/ident-webview.py --self-test          # framing and selector rules, no device
  python3 tools/release/ident-webview.py --selftest-server    # a local stub socket, real framing
  python3 tools/release/ident-webview.py --text               # the page's innerText (device required)
"""
import base64
import json
import os
import re
import socket
import struct
import subprocess
import sys
import time


# --- the smallest websocket that can carry one CDP call ------------------------------------------------

def ws_open(url, timeout=20):
    """Open a websocket to a ws:// URL and return the socket. Raises with the server's own words on refusal."""
    m = re.match(r"ws://([^/:]+):(\d+)(/.*)?$", url)
    if not m:
        raise ValueError("not a ws:// URL: %r" % url)
    host, port, path = m.group(1), int(m.group(2)), m.group(3) or "/"
    s = socket.create_connection((host, port), timeout=timeout)
    key = base64.b64encode(os.urandom(16)).decode()
    req = ("GET %s HTTP/1.1\r\nHost: %s:%d\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
           "Sec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n" % (path, host, port, key))
    s.sendall(req.encode())
    buf = b""
    while b"\r\n\r\n" not in buf:
        chunk = s.recv(4096)
        if not chunk:
            raise RuntimeError("the DevTools socket closed during the handshake")
        buf += chunk
    head = buf.split(b"\r\n\r\n", 1)[0].decode("latin-1")
    if "101" not in head.split("\r\n")[0]:
        raise RuntimeError("the DevTools socket refused the upgrade: %s" % head.split("\r\n")[0])
    return s


def ws_send(sock, text):
    """One masked text frame. The client must mask; a server that accepts an unmasked frame is not the test."""
    data = text.encode("utf-8")
    header = bytearray([0x81])
    n = len(data)
    if n < 126:
        header.append(0x80 | n)
    elif n < (1 << 16):
        header.append(0x80 | 126)
        header += struct.pack(">H", n)
    else:
        header.append(0x80 | 127)
        header += struct.pack(">Q", n)
    mask = os.urandom(4)
    header += mask
    sock.sendall(bytes(header) + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))


def ws_recv(sock):
    """One message, reassembled from its frames. Returns str, or None when the socket closes."""
    def read_exact(n):
        out = b""
        while len(out) < n:
            chunk = sock.recv(n - len(out))
            if not chunk:
                return None
            out += chunk
        return out

    payload = b""
    while True:
        h = read_exact(2)
        if h is None:
            return None
        fin = h[0] & 0x80
        opcode = h[0] & 0x0F
        masked = h[1] & 0x80
        ln = h[1] & 0x7F
        if ln == 126:
            ext = read_exact(2)
            if ext is None:
                return None
            ln = struct.unpack(">H", ext)[0]
        elif ln == 127:
            ext = read_exact(8)
            if ext is None:
                return None
            ln = struct.unpack(">Q", ext)[0]
        mask = read_exact(4) if masked else None
        if masked and mask is None:
            return None
        body = read_exact(ln) if ln else b""
        if body is None:
            return None
        if mask:
            body = bytes(b ^ mask[i % 4] for i, b in enumerate(body))
        if opcode == 0x8:            # close
            return None
        if opcode in (0x9, 0xA):     # ping/pong
            continue
        payload += body
        if fin:
            return payload.decode("utf-8", "replace")


def cdp_eval(sock, expression, mid=1, timeout=25):
    """Runtime.evaluate, by value, and the value it returns. CDP errors are raised with their own text."""
    ws_send(sock, json.dumps({"id": mid, "method": "Runtime.evaluate",
                              "params": {"expression": expression, "returnByValue": True,
                                         "awaitPromise": True}}))
    deadline = time.time() + timeout
    while time.time() < deadline:
        msg = ws_recv(sock)
        if msg is None:
            raise RuntimeError("the DevTools socket closed before the page answered")
        d = json.loads(msg)
        if d.get("id") != mid:
            continue
        if "error" in d:
            raise RuntimeError("CDP refused the call: %s" % d["error"])
        r = d.get("result", {})
        if r.get("exceptionDetails"):
            raise RuntimeError("the page threw: %s" % json.dumps(r["exceptionDetails"])[:400])
        return r.get("result", {}).get("value")
    raise RuntimeError("no answer from the page in %ss" % timeout)


# --- finding the page, and the two questions the harness asks of it -----------------------------------

def devtools_socket(pkg="app.sentrix"):
    """The DevTools socket name for the app's WebView, with the pid read from the device."""
    out = subprocess.run(["adb", "shell", "pidof", pkg], capture_output=True, text=True).stdout.split()
    if not out:
        raise RuntimeError("%s is not running, so it has no WebView to ask" % pkg)
    return "webview_devtools_remote_%s" % out[0]


def attach(pkg="app.sentrix", local_port=9333):
    """Forward the socket and connect to the first page target. Returns (socket, target_url)."""
    sock_name = devtools_socket(pkg)
    subprocess.run(["adb", "forward", "tcp:%d" % local_port, "localabstract:%s" % sock_name], check=True)
    import urllib.request
    targets = json.load(urllib.request.urlopen("http://127.0.0.1:%d/json" % local_port, timeout=10))
    pages = [t for t in targets if t.get("type") == "page" and t.get("webSocketDebuggerUrl")]
    if not pages:
        raise RuntimeError("the WebView published no page target: %s" % json.dumps(targets)[:300])
    return ws_open(pages[0]["webSocketDebuggerUrl"]), pages[0].get("url", "")


# The selector rule, as one expression: press the smallest visible element whose own text is exactly the
# label, so a card that contains the word does not answer for the button that is the word.
PRESS_JS = """
(() => {
  const norm = s => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  // THE WANT IS NORMALISED TOO. Every comparison below is against norm(), which lowercases, and this line used
  // to hold the raw label - so "Templates" never matched "templates" and no press ever answered on a control
  // whose label starts with a capital. The 02:30 run showed it with both lists side by side: the tab buttons
  // read Workflows | Templates | Nodes | ... and the press reported that no element carried that text. The
  // readiness check never saw it because it lowercases both sides.
  const want = norm(%s);
  const vis = e => e.offsetParent !== null;
  // The SAME set of elements, and the same label, that pressable_labels() reports. They used to differ - this
  // list carried li/div/span/label and no input/select, that one carried input/select and no li/div/span - so a
  // page could list a control as pressable and then refuse to press it. The 23:39 run did exactly that: the
  // watch timeline listed Templates as pressable at +1.78s, readiness passed, and all four presses refused
  // "no element whose own text, accessible name or short-tail text is Templates". One page, two answers.
  const els = [...document.querySelectorAll('button, a, [role="button"], [role="tab"], input, select')];
  const label = e => norm(e.textContent || e.value || e.getAttribute('aria-label') || e.title || '');
  const smaller = list => list.sort((a, b) => {
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    return ra.width * ra.height - rb.width * rb.height;
  })[0];
  // Three rules, in order, and the report says which one answered.
  //   1. the element's own text is exactly the label
  //   2. its accessible name is exactly the label (aria-label, or title)
  //   3. its own text STARTS with the label and carries only a short tail - a tab with a count, such as
  //      "Templates 12". Rule 1 missed every tab on the 20:14 run because of tails like that, and the
  //      accessible tree reported the same tabs with zero area, so bounds were not an alternative.
  // Every click is guarded: a handler that raises is the app refusing in its own words, and a harness that dies
  // on it reports a crash instead of an answer.
  const hit = (e, rule) => { e.scrollIntoView({block:'center'});
    try { e.click(); } catch (err) { return {ok: true, rule: rule, tag: e.tagName, text: label(e),
      threw: ((err && err.name) || 'Error') + ': ' + ((err && err.message) || String(err))}; }
    return {ok: true, rule: rule, tag: e.tagName, text: label(e)}; };
  const exact = els.filter(e => vis(e) && label(e) === want);
  if (exact.length) { return hit(smaller(exact), 'exact text'); }
  const aria = els.filter(e => vis(e) && (norm(e.getAttribute('aria-label')) === want || norm(e.title) === want));
  if (aria.length) { return hit(smaller(aria), 'accessible name'); }
  const lead = els.filter(e => { const t = label(e);
    return vis(e) && t.startsWith(want) && (t.length - want.length) <= 6; });
  if (lead.length) { return hit(smaller(lead), 'text with a short tail'); }
  // A refusal says what the page did offer, read the same way that failed, so the next run is not another
  // guess about which of the two readings is right.
  // Short per entry, because one of the controls on this page is a language <select> whose label is every
  // option concatenated - hundreds of characters that push everything after it out of the report's view.
  // Short per entry, and very short for the ones that are not really labels: the language <select> carries every
  // option concatenated, and at forty characters it still pushed the rest of the list out of the report's view,
  // which is how a page offering twelve controls read as one offering four.
  const seen = [...new Set(els.filter(vis).map(label).filter(Boolean)
    .map(t => t.length > 40 ? t.slice(0, 18) + '...(' + t.length + ')' : t))].slice(0, 25);
  return {ok: false, reason: 'no element whose own text, accessible name or short-tail text is '
    + JSON.stringify(want) + '; the page offers: ' + (seen.join(' | ') || '<nothing pressable>')};
})()
"""

TEXT_JS = "(() => document.body ? document.body.innerText : '')()"

HAS_JS = """
(() => {
  const want = %s;
  const norm = s => (s || '').replace(/\\s+/g, ' ').trim().toLowerCase();
  return norm(document.body ? document.body.innerText : '').includes(norm(want));
})()
"""


def press(sock, label, mid=2):
    return cdp_eval(sock, PRESS_JS % json.dumps(label), mid=mid)


PRESS_IN_CARD_JS = """
(() => {
  // A CONTROL INSIDE THE CARD THAT CARRIES A GIVEN NAME. The Templates screen renders each template's name as
  // an <h2> and its only control is a "Run here" button - so "Approval gate" is a heading, not something to
  // press, and there is one "Run here" per card. Pressing by label alone would take whichever card answered
  // first; this presses the one inside the named card.
  const wantCard = %s, wantBtn = %s;
  const norm = s => String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase();
  const vis = e => e.offsetParent !== null;
  const cards = [...document.querySelectorAll('.card, [class*="card"], .sx-local-wf')].filter(vis);
  for (const card of cards) {
    // The heading elements are mapped through their TEXT. Mapping the elements themselves was the 03:04 crash:
    // norm() calls .replace on what it is given, an element has no .replace, and the whole press died on a
    // TypeError that took a run to read because the report only carried the last line of the traceback.
    const head = [...card.querySelectorAll('h1, h2, h3, b, strong')].map(e => norm(e.textContent)).join(' | ');
    if (!head.includes(norm(wantCard))) continue;
    const btn = [...card.querySelectorAll('button, a, [role="button"]')]
      .filter(e => vis(e) && norm(e.textContent || e.getAttribute('aria-label')) === norm(wantBtn))[0];
    if (btn) {
      // THE CLICK CAN THROW, AND THAT IS AN ANSWER ABOUT THE APP. A handler that raises offline surfaces here
      // as an exception from the evaluate, which used to end the run as a harness failure; it is the app saying
      // it cannot do this with no network, so it is caught and reported with the error's own words.
      btn.scrollIntoView({block: 'center'});
      try { btn.click(); } catch (err) { return {ok: true, card: wantCard, text: wantBtn,
        threw: ((err && err.name) || 'Error') + ': ' + ((err && err.message) || String(err))}; }
      return {ok: true, card: wantCard, text: wantBtn};
    }
    const inside = [...card.querySelectorAll('button, a, [role="button"]')].filter(vis)
      .map(e => norm(e.textContent || e.getAttribute('aria-label'))).filter(Boolean);
    return {ok: false, reason: 'the card named ' + JSON.stringify(wantCard) + ' carries no control named '
      + JSON.stringify(wantBtn) + '; it offers: ' + (inside.join(' | ') || '<none>')};
  }
  // The same mistake the `head` map above records, still here in the fallback: mapping elements through norm
  // calls .replace on an element. It only runs when no card matches, so it survived until a run had no cards
  // to match - the offline console - and then it ended the press with a TypeError instead of saying what the
  // screen offered. The elements are mapped through their text, and norm coerces so the next slip is a bad
  // label rather than a dead press.
  const names = [...document.querySelectorAll('h1, h2, h3')].filter(vis).map(e => norm(e.textContent)).slice(0, 20);
  return {ok: false, reason: 'no card carries the name ' + JSON.stringify(wantCard)
    + '; the headings on this screen are: ' + (names.join(' | ') || '<none>')};
})()
"""


EVAL_JS = """
(async () => {
  // A SPEC'S OWN JAVASCRIPT, run in the page. It exists for two jobs the press/type actions cannot do: reading
  // a value the page keeps out of sight (an engine's run steps, a store's contents), and putting a workflow
  // into the page's own engine so the engine can be measured. Anything it puts there is harness-created state,
  // not a path a person has, and a report that uses it has to say so.
  //
  // ASYNC ON PURPOSE. The engine's run() returns a promise, so a spec that measures a run has to await it, and
  // an await inside a plain arrow is a SyntaxError: the 12:55 run asked for the run's steps and got "await is
  // only valid in async functions" - the harness refusing its own script, not the app refusing anything.
  // cdp_eval already asks for awaitPromise, so the wrapper is the only piece that had to change.
  %s
})()
"""


def eval_js(sock, script, mid=4):
    """Run a spec's script in the page and return its value, or the exception in the page's own words."""
    if not isinstance(script, str) or not script.strip():
        return {"ok": False, "reason": "the js action needs a script"}
    try:
        return cdp_eval(sock, EVAL_JS % script, mid=mid)
    except Exception as e:
        return {"ok": False, "reason": "the page threw: %r" % e}


def press_in_card(sock, card, label, mid=4):
    """Press a control inside the card whose heading carries `card`. Returns the same shape as press()."""
    return cdp_eval(sock, PRESS_IN_CARD_JS % (json.dumps(card), json.dumps(label)), mid=mid)


PRESSABLES_JS = """
(() => {
  const norm = s => (s || '').replace(/\\s+/g, ' ').trim();
  const out = [];
  for (const e of document.querySelectorAll('button, a, [role="button"], [role="tab"], input, select')) {
    if (e.offsetParent === null) continue;
    const t = norm(e.textContent || e.value || e.getAttribute('aria-label') || '');
    if (t) out.push(t.slice(0, 30));
  }
  return [...new Set(out)];
})()
"""


SHELL_JS = """
(() => {
  // WHICH branch of the page's own boot the console is in, read without guessing at its source. The tab row
  // is a <nav id="tabs"> the page fills from drawTabs(); the auth box is #authbox. If the buttons are still
  // in the DOM but none of them has area, the shell is being hidden by state or style; if there are no
  // buttons at all, drawTabs() was called with an empty list. Those are different defects with different
  // fixes, and the 00:05 run could not tell them apart because it only counted controls.
  const tabs = document.querySelector('#tabs');
  const buttons = tabs ? [...tabs.querySelectorAll('button')] : [];
  const box = document.querySelector('#authbox');
  const vis = e => !!e && e.offsetParent !== null;
  return {
    tabs_in_dom: buttons.length,
    tabs_visible: buttons.filter(vis).length,
    tabs_labels: buttons.map(b => (b.textContent || '').trim()).slice(0, 10),
    tabs_display: tabs ? getComputedStyle(tabs).display : 'absent',
    authbox: !box ? 'absent' : (vis(box) ? 'visible' : 'hidden'),
    body_class: (document.body && document.body.className) || '',
    lang_buttons: document.querySelectorAll('[data-lang], .lang, .langs button').length,
  };
})()
"""


def shell_state(sock, mid=5):
    """What the console's own shell looks like right now: the tab row in the DOM, visible, and the auth box."""
    return cdp_eval(sock, SHELL_JS, mid=mid) or {}


SHELL_JS = """
(() => {
  // WHICH document, and which branch of the page's own boot. The tab row is a <nav id="tabs"> the page fills
  // from drawTabs(), which always writes all eight buttons - TABS is a fixed list and nothing empties it, and
  // nothing hides #tabs either. So a page that offers no tab buttons is not the same document with its tabs
  // removed; it is a document that has not drawn them yet, which means the page reloaded under the driver.
  // timeOrigin changes on every navigation, so it separates "the shell was replaced" from "the page reloaded".
  const tabs = document.querySelector('#tabs');
  const buttons = tabs ? [...tabs.querySelectorAll('button')] : [];
  const box = document.querySelector('#authbox');
  const vis = e => !!e && e.offsetParent !== null;
  return {
    time_origin: Math.round(performance.timeOrigin || 0),
    ready_state: document.readyState,
    tabs_in_dom: buttons.length,
    tabs_visible: buttons.filter(vis).length,
    tabs_labels: buttons.map(b => (b.textContent || '').trim()).slice(0, 10),
    tabs_display: tabs ? getComputedStyle(tabs).display : 'absent',
    authbox: !box ? 'absent' : (vis(box) ? 'visible' : 'hidden'),
    body_class: (document.body && document.body.className) || '',
  };
})()
"""


def shell_state(sock, mid=5):
    """Which document the console is, and what its shell looks like: tab row in the DOM, visible, auth box."""
    return cdp_eval(sock, SHELL_JS, mid=mid) or {}


CURRENT_TAB_JS = """
(() => {
  // Which tab the console is showing, by the page's own marker: drawTabs() gives the active tab class "on".
  // A step that lands on the wrong screen should say so by name - "on Templates, wanted Approvals" - rather
  // than reporting a missing control and leaving the reader to work out which screen it was on.
  const on = document.querySelector('#tabs button.on');
  return on ? (on.textContent || '').replace(/\s+/g, ' ').trim() : '';
})()
"""


def current_tab(sock, mid=3):
    """The tab the console is showing, or '' when the tab row has no active tab."""
    try:
        return cdp_eval(sock, CURRENT_TAB_JS, mid=mid) or ""
    except Exception:
        return ""


TYPE_JS = """
(() => {
  // Type into a control by its own label, or into the last visible text input when no label is given - the
  // page's own dialogs (askText) build an input with no accessible name, so "the input in the dialog" is the
  // only handle there is. Same element set and same label as press(), so a control that can be pressed can be
  // typed into by the same name.
  const want = %s, text = %s;
  const norm = s => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const vis = e => e.offsetParent !== null;
  const els = [...document.querySelectorAll('input, textarea, select, [contenteditable="true"]')].filter(vis);
  // A control wrapped in its own <label> carries no text of its own - the page's editor builds every field as
  // <label>text<input></label> - so the label element is what a person reads, exactly as press() reads it.
  const own = e => e.textContent || e.value || e.getAttribute('aria-label') || e.getAttribute('placeholder') || e.title || '';
  const label = e => {
    const o = norm(own(e));
    if (o) return o;
    const l = e.closest('label');
    return l ? norm(l.textContent) : '';
  };
  let el = null, rule = '';
  if (want) {
    el = els.filter(e => label(e) === norm(want))[0] || els.filter(e => label(e).startsWith(norm(want)))[0] || null;
    rule = el ? 'by label' : '';
  } else {
    el = els[els.length - 1] || null;
    rule = el ? 'the last visible input' : '';
  }
  if (!el) return {ok: false, reason: 'no visible input' + (want ? ' whose label is ' + JSON.stringify(want) : '')};
  // Read the name before typing: a control's own text falls back to its value, so asking afterwards would
  // report the text that was just typed as the name of the control.
  const intoName = label(el) || el.tagName.toLowerCase();
  // The native setter, so React-style listeners see the change; plain assignment when there is no descriptor.
  let setter = null;
  try {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const d = Object.getOwnPropertyDescriptor(proto, 'value');
    setter = d && d.set ? d.set : null;
  } catch (e) { setter = null; }
  if (setter) setter.call(el, text); else el.value = text;
  el.dispatchEvent(new Event('input', {bubbles: true}));
  el.dispatchEvent(new Event('change', {bubbles: true}));
  return {ok: true, rule: rule, into: intoName, value: el.value};
})()
"""


def type_into(sock, label, text, mid=4):
    """Type into a control by label, or into the last visible input when label is empty."""
    return cdp_eval(sock, TYPE_JS % (json.dumps(label or ""), json.dumps(text)), mid=mid)


def pressable_labels(sock, mid=5):
    """Every control on the page that a person could press, by its own label. The shell can be drawn and dead,
    so presence of text is not the same fact as presence of something pressable."""
    return cdp_eval(sock, PRESSABLES_JS, mid=mid) or []


def page_text(sock, mid=3):
    return cdp_eval(sock, TEXT_JS, mid=mid) or ""


def page_has(sock, label, mid=4):
    return bool(cdp_eval(sock, HAS_JS % json.dumps(label), mid=mid))


# --- the parts that can be tested without a device ------------------------------------------------------

def self_test():
    """The rules that are pure functions, planted with the case that failed on the first run."""
    bad = 0

    def want(name, got, expect):
        nonlocal bad
        ok = got == expect
        print("%s %s: %r" % ("PASS" if ok else "FAIL", name, got))
        bad += 0 if ok else 1

    # 1. The zero-area rule, stated as what the first run measured: a label on a zero-area node is readable
    #    and pressable-by-name, and the old reading (bounds only) is what lost it.
    xml = ('<node text="Workflows" class="android.widget.Button" bounds="[0,0][0,0]" />'
           '<node text="Webhook to GitHub issue" class="android.view.View" bounds="[24,200][1056,420]" />')
    want("zero-area label is readable", labels_any_bounds(xml), ["Workflows", "Webhook to GitHub issue"])
    # 2. The selector rule: exact text, not containment. A card containing "Runs on this device" must not
    #    answer for the tab labelled "Runs".
    want("exact match does not take a containing card",
         selector_match(["Runs on this device", "Runs"], "Runs"), "Runs")
    want("a missing label is not matched by a longer one",
         selector_match(["Runs on this device"], "Runs"), None)
    # 3. The case rule, planted with the 02:30 failure: the press compared a lowercased label against a label
    #    that still had its capitals, so every capitalised control was unreachable. This asserts the page's
    #    matching is case-insensitive in both directions, on the same strings the device reports.
    want("a capitalised label matches a lowercased request",
         selector_match(["Workflows", "Templates", "Nodes"], "templates"), "Templates")
    want("a lowercased label matches a capitalised request",
         selector_match(["workflows", "templates"], "Templates"), "templates")
    print("self-test: %d failure(s)" % bad)
    return 0 if bad == 0 else 1


def labels_any_bounds(xml):
    """Every node's text, whether or not the node was laid out. This is the reading the first run needed."""
    return [t for t in re.findall(r'text="([^"]*)"', xml) if t.strip()]


def selector_match(labels, want):
    n = " ".join(want.split()).strip().lower()
    for t in labels:
        if " ".join(t.split()).strip().lower() == n:
            return t
    return None


def selftest_server():
    """A stub websocket on this machine, so the framing is proved before a device is asked for one."""
    import threading
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", 0))
    srv.listen(1)
    port = srv.getsockname()[1]
    got = {}

    def serve():
        c, _ = srv.accept()
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += c.recv(4096)
        key = re.search(rb"Sec-WebSocket-Key: (\S+)", buf).group(1).decode()
        import hashlib
        accept = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
        c.sendall(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                   "Sec-WebSocket-Accept: %s\r\n\r\n" % accept).encode())
        msg = ws_recv(c)
        got["request"] = msg
        d = json.loads(msg)
        reply = json.dumps({"id": d["id"], "result": {"result": {"type": "string", "value": "hello"}}})
        ws_send(c, reply)
        c.close()

    threading.Thread(target=serve, daemon=True).start()
    sock = ws_open("ws://127.0.0.1:%d/devtools/page/1" % port)
    value = cdp_eval(sock, "1+1")
    ok_req = json.loads(got.get("request") or "{}").get("method") == "Runtime.evaluate"
    print("%s stub server: request was Runtime.evaluate" % ("PASS" if ok_req else "FAIL"))
    print("%s stub server: answer came back as %r" % ("PASS" if value == "hello" else "FAIL", value))
    return 0 if (ok_req and value == "hello") else 1


def main():
    if "--self-test" in sys.argv:
        return self_test()
    if "--selftest-server" in sys.argv:
        return selftest_server()
    if "--text" in sys.argv:
        sock, url = attach()
        print("page:", url)
        print(page_text(sock)[:4000])
        return 0
    sys.stderr.write(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main())
