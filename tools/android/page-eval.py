#!/usr/bin/env python3
"""Ask the page itself a question, over the WebView's own devtools socket.

WHY THIS EXISTS. Every instrument this gate has used to find out what the app is doing has
answered a question about something other than the app. The accessibility dump came back from
com.android.launcher3 while the room was the focused, resumed activity (run 52036902317), and
a tree that never belonged to the page was read as the page. The tap coordinates came from a
browser render at 360x800 with no insets, so every bottom-anchored control sat 96 device px
below where the device draws it, and a tap at الكود landed on the system navigation bar. The
frames were read by eye and a pill that was not painted was called missing, then a pill that
was painted was called missing too. Each time the model was right and the page was not the page
the model described.

The app can answer for itself. MainActivity opens the WebView devtools socket when it is
started with `--ez webdebug true`, and that extra is in the shipped release artifact on
purpose: a release WebView with no devtools socket leaves a harness with one blank node and
nothing to attach to. This tool connects to that socket and runs one expression in the page.
The answer is the page's own: a computed style, a bounding rect, a location.hash, the result of
a click.

WHAT IT IS NOT. It is not a way past the sign-in: the token is still typed at the door or
already in the app's prefs. It changes nothing about what a student sees, because a launch from
the icon, a link, a share or a notification never carries the extra (see --why-safe).

USAGE
  adb shell am start -n com.alhayat.room/.MainActivity --ez webdebug true
  adb forward tcp:9222 localabstract:webview_devtools_remote_$(adb shell pidof -s com.alhayat.room)
  python3 tools/android/page-eval.py --list
  python3 tools/android/page-eval.py --expr 'document.getElementById("nav").getBoundingClientRect().bottom'
  python3 tools/android/page-eval.py --hash code
  python3 tools/android/page-eval.py --click '[data-nav="code"]'

STREAMS. --json puts one JSON object on stdout and nothing else; notes go to stderr, so a reader
that parses stdout does not have to know which sentences this tool felt like printing. The
human-readable mode still prints VALUE on stdout.

EXIT CODES, because a gate reads them:
  0  the page answered, and the answer is printed
  1  the page answered, and the answer is a refusal by the page: the expression threw, or the
     selector found nothing. The instrument worked; what it asked for is not there.
  3  could not run: no devtools socket, no page target on it, or no reply before the timeout.
     Nothing was measured, and that is what the last line says.

Only the python standard library is used: the handshake and one text frame are a few dozen
lines, and a runner that needs a package installed is a runner that stops on a package.
"""

import argparse
import base64
import json
import os
import socket
import sys
import time
import urllib.error
import urllib.request

COULD_NOT_RUN = "COULD-NOT-RUN"


def say(line):
    """A harness may pipe this into head; a closed pipe is not a failure of the answer."""
    try:
        print(line)
        sys.stdout.flush()
    except BrokenPipeError:
        pass


def note(line):
    """Anything a reader does not need to parse goes to stderr.

    --json promises stdout is one JSON object and nothing else. This tool printed an informational
    note on stdout ahead of that object, and the gate's reader called a perfectly good geometry
    "neither a geometry nor a reason" because the file it parsed began with a sentence (run
    52054245727). A machine-readable stream that is sometimes prefixed by prose is not machine
    readable; the note is still worth having, so it moves to the stream nobody parses.
    """
    try:
        sys.stderr.write(line + "\n")
        sys.stderr.flush()
    except (BrokenPipeError, OSError):
        pass


JSON_MODE = False


def refuse(why):
    """The sentence a person reads, and in --json mode the object a parser reads after it.

    A refusal is not an answer, so it is not dressed up as one: the COULD-NOT-RUN line stays the
    first line because that is the word this project greps for, and the object that follows says
    the same thing in the shape a --json caller asked for. A reader that takes the last line that
    parses gets an answer in every path instead of having to special-case the failures.
    """
    say("%s: %s" % (COULD_NOT_RUN, why))
    if JSON_MODE:
        print(json.dumps({"ok": False, "could_not_run": why}, ensure_ascii=False))
        sys.stdout.flush()
    return 3


def http_json(url, timeout):
    """The devtools endpoint's target list. No websocket yet, just the HTTP side."""
    req = urllib.request.Request(url, headers={"Host": "127.0.0.1"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def pick_page(targets):
    """The app's own page, not a service worker and not chrome://."""
    pages = [t for t in targets if t.get("type") == "page"]
    own = [t for t in pages if "127.0.0.1" in (t.get("url") or "")]
    for group in (own, pages):
        for t in group:
            if t.get("webSocketDebuggerUrl"):
                return t
    return None


class Ws(object):
    """One text frame out, frames in until the reply carrying our id arrives."""

    def __init__(self, url, timeout):
        rest = url.split("://", 1)[1]
        hostport, _, path = rest.partition("/")
        host, _, port = hostport.partition(":")
        self.path = "/" + path
        self.sock = socket.create_connection((host or "127.0.0.1", int(port or 80)), timeout)
        self.sock.settimeout(timeout)
        key = base64.b64encode(os.urandom(16)).decode()
        handshake = (
            "GET %s HTTP/1.1\r\n"
            "Host: %s\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            "Sec-WebSocket-Key: %s\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n" % (self.path, hostport, key)
        )
        self.sock.sendall(handshake.encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise IOError("the socket closed during the handshake")
            buf += chunk
        head, _, self.rest = buf.partition(b"\r\n\r\n")
        status = head.split(b"\r\n", 1)[0].decode("latin-1")
        if "101" not in status:
            raise IOError("the socket refused the upgrade: %s" % status)

    def _read(self, n):
        """Exactly n bytes. Anything the socket hands over beyond n stays in rest for the next
        frame: a recv that returns two frames in one read must not be unpacked as one."""
        while len(self.rest) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise IOError("the socket closed mid-frame")
            self.rest += chunk
        out = self.rest[:n]
        self.rest = self.rest[n:]
        return out

    def send(self, text):
        data = text.encode("utf-8")
        header = bytearray([0x81])
        mask = os.urandom(4)
        n = len(data)
        if n < 126:
            header.append(0x80 | n)
        elif n < 65536:
            header.append(0x80 | 126)
            header += n.to_bytes(2, "big")
        else:
            header.append(0x80 | 127)
            header += n.to_bytes(8, "big")
        header += mask
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
        self.sock.sendall(bytes(header) + masked)

    def recv(self):
        b1, b2 = self._read(2)
        opcode = b1 & 0x0F
        n = b2 & 0x7F
        if n == 126:
            n = int.from_bytes(self._read(2), "big")
        elif n == 127:
            n = int.from_bytes(self._read(8), "big")
        payload = self._read(n)
        return opcode, payload.decode("utf-8", "replace")

    def call(self, obj, want_id, timeout):
        self.send(json.dumps(obj))
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                opcode, text = self.recv()
            except socket.timeout:
                raise IOError("no reply within %ss" % timeout)
            if opcode == 8:
                raise IOError("the socket closed before the reply")
            if opcode == 9:
                continue
            try:
                msg = json.loads(text)
            except ValueError:
                continue
            if msg.get("id") == want_id:
                return msg
        raise IOError("no reply carrying id %s within %ss" % (want_id, timeout))

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


def evaluate(ws, expr, timeout, call_id=1):
    msg = ws.call(
        {
            "id": call_id,
            "method": "Runtime.evaluate",
            "params": {
                "expression": expr,
                "returnByValue": True,
                "awaitPromise": True,
                "userGesture": True,
            },
        },
        call_id,
        timeout,
    )
    if "error" in msg:
        return 1, {"error": msg["error"].get("message", str(msg["error"]))}
    res = msg.get("result", {})
    if res.get("exceptionDetails"):
        d = res["exceptionDetails"]
        exc = d.get("exception") or {}
        return 1, {"threw": exc.get("description") or d.get("text") or "the expression threw"}
    r = res.get("result", {})
    if "value" in r:
        return 0, r["value"]
    if "unserializableValue" in r:
        return 0, r["unserializableValue"]
    if "description" in r:
        return 0, r["description"]
    return 0, None


def main(argv):
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("--url", default="http://127.0.0.1:9222",
                    help="the devtools endpoint, after `adb forward tcp:9222 localabstract:...`")
    ap.add_argument("--expr", help="a JavaScript expression; its value is printed")
    ap.add_argument("--click", help="a CSS selector; the first match is clicked")
    ap.add_argument("--hash", help='a route, "code" or "#/code"; location.hash is set to it')
    ap.add_argument("--list", action="store_true", help="list the targets on the socket")
    ap.add_argument("--json", action="store_true", help="print one JSON object instead of lines")
    ap.add_argument("--timeout", type=float, default=20.0)
    ap.add_argument("--settle", type=float, default=0.6,
                    help="seconds to let a click or a hash change paint before reading back")
    ap.add_argument("--why-safe", action="store_true",
                    help="print what can and cannot open the devtools socket, and stop")
    a = ap.parse_args(argv)
    global JSON_MODE
    JSON_MODE = bool(a.json)

    if a.why_safe:
        say("The extra is read in MainActivity.onCreate as getBooleanExtra(\"webdebug\", false).")
        say("A launch from the icon (LAUNCHER) carries no extras: the socket stays shut.")
        say("A link (VIEW, BROWSABLE, https://alhayat-room.aethongroup.workers.dev) carries a URI,")
        say("  never a boolean extra, and MainActivity reads only the URI's path, and only if it")
        say("  starts with /r/. A link cannot open the socket.")
        say("There is no ACTION_SEND filter in the manifest, so there is no share intent to tap.")
        say("The only notification is the screen-share foreground one, whose content intent stops")
        say("  the service; RelaunchReceiver starts nothing and posts nothing.")
        say("WHAT USED TO OPEN IT, AND NO LONGER DOES: MainActivity is android:exported=\"true\", so")
        say("  any app installed on the phone could start it with the extra and attach to the socket,")
        say("  and the page keeps the session token in localStorage. The extra is now honoured only")
        say("  behind BuildConfig.HARNESS, which is false in every ordinary build and true only in the")
        say("  harness build type, so the branch and the extra's name are not in the shipped dex.")
        say("  tools/android/devtools-gate.py --release reads a shipped APK and refuses one that still")
        say("  carries them; the same file with --harness refuses the gate's artifact if it does not.")
        say("WHAT THIS COSTS: the artifact this tool attaches to is the harness build, not the shipped")
        say("  bytes. Same key, same assets, same page, one compiled flag different, so a measurement")
        say("  taken through this socket is a measurement of this app's page on this shell and every")
        say("  run has to say which artifact it installed.")
        return 0

    if not (a.expr or a.click or a.hash or a.list):
        return refuse("nothing was asked: pass --expr, --click, --hash or --list")

    base = a.url.rstrip("/")
    try:
        targets = http_json(base + "/json", a.timeout)
    except urllib.error.HTTPError as e:
        return refuse("the devtools endpoint answered HTTP %s at %s. Is the app running with "
                      "--ez webdebug true, and is the port forwarded?" % (e.code, base))
    except (urllib.error.URLError, socket.timeout, OSError) as e:
        return refuse("nothing is listening at %s (%s). The app was not started with "
                      "--ez webdebug true, or `adb forward tcp:9222 localabstract:"
                      "webview_devtools_remote_<pid>` was not run." % (base, e))
    except ValueError:
        return refuse("the devtools endpoint at %s did not answer with a target list" % base)

    if a.list:
        pages = [t for t in targets if t.get("type") == "page"]
        if not pages:
            return refuse("the socket is open and lists no page target at all")
        for t in pages:
            say("TARGET %s | %s" % (t.get("url", ""), t.get("title", "")))
        return 0

    page = pick_page(targets)
    if page is None:
        seen = ", ".join((t.get("url") or "?") for t in targets) or "none"
        return refuse("the socket is open and carries no page with a debugger URL; targets seen: %s" % seen)

    # THE HOST AND PORT COME FROM THE ENDPOINT WE ACTUALLY REACHED, NOT FROM THE URL THE PAGE ADVERTISES. Measured on run
    # 52053155791: the forward existed (adb forward --list: emulator-5554 tcp:9222 localabstract:webview_devtools_remote_2939),
    # the socket existed, the target list came back - and the target advertised ws://127.0.0.1/devtools/page/B5BE... with NO
    # PORT, so Ws connected to port 80 and the attach was refused ([Errno 111] Connection refused). The page cannot know
    # which local port the runner forwarded; the runner does. So the path is kept and the authority is replaced with the
    # one --url names.
    ws_url = page["webSocketDebuggerUrl"]
    try:
        from urllib.parse import urlsplit
        ep = urlsplit(a.url if "://" in a.url else "http://" + a.url)
        adv = urlsplit(ws_url)
        if ep.hostname and ep.port and (adv.hostname != ep.hostname or adv.port != ep.port):
            fixed = "ws://%s:%d%s" % (ep.hostname, ep.port, adv.path or "/")
            note("the page advertised %s; attaching through the endpoint this run reached: %s" % (ws_url, fixed))
            ws_url = fixed
    except Exception as e:
        note("note: the advertised socket url could not be rewritten (%s); using it as given" % e)
    try:
        ws = Ws(ws_url, a.timeout)
    except (IOError, OSError, socket.timeout) as e:
        return refuse("could not attach to the page at %s (%s)" % (ws_url, e))

    try:
        if a.expr:
            code, value = evaluate(ws, a.expr, a.timeout)
            what = "expr"
        elif a.click:
            expr = (
                "(function(){var e=document.querySelector(%s);"
                "if(!e){return {found:false};}"
                "var r=e.getBoundingClientRect();"
                "e.click();"
                "return {found:true,text:(e.textContent||'').trim().slice(0,80),"
                "rect:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]};})()"
                % json.dumps(a.click)
            )
            code, value = evaluate(ws, expr, a.timeout)
            what = "click"
            if code == 0 and isinstance(value, dict) and not value.get("found"):
                code = 1
        else:
            route = a.hash.strip()
            route = route[1:] if route.startswith("#") else route
            route = route.lstrip("/") or "room"
            expr = (
                "(function(){location.hash=%s;return location.hash;})()"
                % json.dumps("#/" + route)
            )
            code, value = evaluate(ws, expr, a.timeout)
            what = "hash"
            if code == 0:
                time.sleep(a.settle)
                code2, after = evaluate(ws, "location.hash", a.timeout, call_id=2)
                if code2 == 0:
                    value = {"set": value, "after_settle": after}

        if code == 0 and what == "hash" and isinstance(value, dict):
            code, value2 = evaluate(
                ws,
                "(function(){var n=document.getElementById('nav');"
                "var r=n?n.getBoundingClientRect():null;"
                "return {hash:location.hash,body:document.body.className||'-',"
                "innerH:Math.round(window.innerHeight),"
                "navDisplay:n?getComputedStyle(n).display:'no-element',"
                "navRect:r?[Math.round(r.top),Math.round(r.bottom),Math.round(r.width)]:null};})()",
                a.timeout,
                call_id=3,
            )
            if code == 0:
                value = {"hash": value, "page": value2}
    except (IOError, OSError, socket.timeout) as e:
        ws.close()
        return refuse("the page stopped answering: %s" % e)

    ws.close()

    if a.json:
        print(json.dumps({"ok": code == 0, "what": what, "value": value}, ensure_ascii=False))
    else:
        if code == 0:
            if isinstance(value, (dict, list)):
                say("VALUE: " + json.dumps(value, ensure_ascii=False))
            else:
                say("VALUE: " + ("null" if value is None else str(value)))
        elif what == "click":
            say("NOT-FOUND: no element matches %s in the page" % a.click)
        else:
            detail = value.get("threw") if isinstance(value, dict) else value
            say("THREW: %s" % detail)
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
