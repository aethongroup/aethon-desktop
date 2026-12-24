#!/usr/bin/env bash
# Does the copy button put the lesson's bytes on the phone's clipboard?
#
# The page half is proved in a browser: lesson e1, the button clicked, the bridge handed exactly the
# block's text. That proves the page. It does not prove the shell: on the phone the string travels
# through Bridge.copy(String) into Android's ClipboardManager, and nothing until now has tapped that
# button inside the Android shell and read the clipboard back.
#
# So this runs on the emulator, against the installed release build, and it reads the clipboard the way
# the system holds it - not the page's opinion of what it wrote. The expected string is computed inside
# the page from window.CONTENT, the same content the button renders, so the comparison cannot be a
# string somebody typed into this script.
#
# The socket: a release WebView has no devtools socket unless the launch asks for one, which this app
# allows with `--ez webdebug true` and never sets from an icon tap. That is how a harness attaches to
# the release artifact instead of to a debug build nobody ships.
#
#   PKG=<package> bash alhayat-android-gate/copy-check-device.sh
#
# Exit: 0 measured and equal, 1 measured and different, 3 could not measure.
set -uo pipefail
FAILS=0; UNMEASURED=0
note() { echo "  $*"; }
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "COULD-NOT-RUN: $1"; UNMEASURED=$((UNMEASURED+1)); }
finish() {
  echo "=== copy check: $FAILS failing, $UNMEASURED could not run"
  [ "$FAILS" -eq 0 ] && [ "$UNMEASURED" -eq 0 ] && { echo "PASS: the phone's clipboard held the lesson's bytes"; exit 0; }
  [ "$UNMEASURED" -gt 0 ] && exit 3
  exit 1
}

PKG="${PKG:-}"
[ -n "$PKG" ] || { unmeasured "no package name was given, so nothing could be opened"; finish; }
adb wait-for-device >/dev/null 2>&1 || true

echo "=== the copy control on the phone"
COMP=$(adb shell cmd package resolve-activity --brief "$PKG" 2>/dev/null | tr -d '\r' | tail -1)
[ -n "$COMP" ] || { unmeasured "the device named no launchable activity for $PKG"; finish; }
note "launching $COMP with the devtools socket asked for"
# The extra goes before the component: `am start --ez k v -n COMP` is the documented form, and a launch that
# silently drops the extra is exactly the case where the app opens with no socket and the check reads as
# "could not measure" when the fault was the command.
launch_with_socket() {
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 1
  adb shell am start --ez webdebug true -n "$COMP" >/dev/null 2>&1 || true
  sleep 6
}

SOCK=""
for attempt in 1 2; do
  launch_with_socket
  for i in 1 2 3 4 5 6 7 8 9 10; do
    SOCK=$(adb shell cat /proc/net/unix 2>/dev/null | tr -d '\r' | grep -o 'webview_devtools_remote_[0-9]*' | head -1)
    [ -n "$SOCK" ] && break
    sleep 2
  done
  [ -n "$SOCK" ] && break
  note "no devtools socket after launch attempt $attempt; the process and the sockets it holds:"
  adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' | sed 's/^/    pid: /' || true
  adb shell cat /proc/net/unix 2>/dev/null | tr -d '\r' | grep -i webview | head -4 | sed 's/^/    /' || true
done
[ -n "$SOCK" ] || { unmeasured "the app opened without a WebView devtools socket, so the page inside it could not be driven and the clipboard was never written to"; finish; }
note "devtools socket: $SOCK"
adb forward tcp:9222 "localabstract:$SOCK" >/dev/null 2>&1 || { unmeasured "adb could not forward to $SOCK, so the page could not be reached"; finish; }

EXPECTED_FILE=/tmp/copy-expected.txt
ACTUAL_FILE=/tmp/copy-actual.txt
python3 - "$EXPECTED_FILE" "$ACTUAL_FILE" <<'PY'
import base64, json, os, socket, struct, sys, time, urllib.request

exp_path, act_path = sys.argv[1], sys.argv[2]

def targets():
    return json.load(urllib.request.urlopen("http://127.0.0.1:9222/json/list", timeout=10))

def ws_connect(url):
    rest = url[5:]; hostport, _, path = rest.partition("/")
    host, _, port = hostport.partition(":")
    s = socket.create_connection((host, int(port)), timeout=30)
    key = base64.b64encode(os.urandom(16)).decode()
    s.sendall((f"GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
               f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
    buf = b""
    while b"\r\n\r\n" not in buf: buf += s.recv(4096)
    return s, buf.split(b"\r\n\r\n", 1)[1]

def send(s, obj):
    data = json.dumps(obj).encode(); hdr = bytearray([0x81]); n = len(data)
    if n < 126: hdr.append(0x80 | n)
    elif n < 65536: hdr.append(0x80 | 126); hdr += struct.pack(">H", n)
    else: hdr.append(0x80 | 127); hdr += struct.pack(">Q", n)
    mask = os.urandom(4); hdr += mask
    s.sendall(bytes(hdr) + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

def recv(s, pre=b""):
    buf = pre
    def need(n):
        nonlocal buf
        while len(buf) < n:
            c = s.recv(65536)
            if not c: raise EOFError
            buf += c
    need(2); ln = buf[1] & 0x7F; off = 2
    if ln == 126: need(4); ln = struct.unpack(">H", buf[2:4])[0]; off = 4
    elif ln == 127: need(10); ln = struct.unpack(">Q", buf[2:10])[0]; off = 10
    need(off + ln)
    return buf[off:off+ln], buf[off+ln:]

# THE SOCKET ANSWERS FOR EVERY WEBVIEW IN THE PROCESS, AND ONLY ONE OF THEM IS THE SCREEN. Measured on the
# 1.5.167 APK: the first page target was empty - no view, no course - because the activity keeps a WebView it
# does not show when the native screens are up, and the lesson is read in the classroom's own WebView. Every
# page target is tried, and the one that draws the copy control is the one this check drives.
pages = []
for _ in range(20):
    try:
        pages = [t["webSocketDebuggerUrl"] for t in targets()
                 if t.get("type") == "page" and t.get("webSocketDebuggerUrl")]
        if pages: break
    except Exception: pass
    time.sleep(1)
if not pages:
    print("NO-PAGE"); sys.exit(3)
print("page targets:", len(pages))
page = pages[0]

s, pre = ws_connect(page); mid = 0
def c(method, params=None):
    global mid, pre
    mid += 1
    send(s, {"id": mid, "method": method, "params": params or {}})
    while True:
        payload, pre = recv(s, pre)
        try: msg = json.loads(payload)
        except Exception: continue
        if msg.get("id") == mid: return msg

c("Runtime.enable")
def js(expr, awaitp=False):
    r = c("Runtime.evaluate", {"expression": expr, "awaitPromise": awaitp, "returnByValue": True})
    return r.get("result", {}).get("result", {}).get("value")

# A COLD APP SITS ON THE DOOR, AND THE DOOR HAS NO LESSON ON IT. The first run of this check attached to the
# socket and found no copy button for exactly that reason: nothing had ever given the app a name, so it drew
# the door. A name in local storage is what the app reads at boot; it creates no account and signs nobody in,
# because the sign-in only happens when the door's button is pressed and this check never presses it.
js("localStorage.setItem('ah.name', JSON.stringify('اختبار')); 1")
# NO RELOAD. Measured on the 1.5.167 APK: after Page.reload the page came back with #view empty and no
# window.CONTENT - the app serves its own assets from a local server and a reload leaves it blank, so the
# check spent its patience on a page that had nothing on it. The hash alone is enough: the app listens for
# it and renders the named screen, which is how the same check drives the live site.
found = 0
for url in pages:
    if url != page:
        s, pre = ws_connect(url); mid = 0
        c("Runtime.enable")
        page = url
    print("trying page:", js("location.href"))
    for _ in range(6):
        js("location.hash = '#/lesson/e1'; 'routed'")
        time.sleep(2)
        if js("document.querySelectorAll('.cp').length"):
            found = 1
            break
    if found: break
n = js("document.querySelectorAll('.cp').length")
if not n:
    # WHICH PAGE, AND WHAT DID IT DRAW. "no button" alone sent two runs to the wrong question: the socket
    # answers for every WebView in the process, and a page that never rendered the lesson draws no copy
    # control either. The route, the view's own length, whether the course reached the page and what the
    # first element of the view says are the difference between the wrong target and the right target on
    # the wrong screen.
    diag = js("""JSON.stringify({
      url: location.href, hash: location.hash,
      view: (document.getElementById('view')||{}).innerHTML ? document.getElementById('view').innerHTML.length : 0,
      ex: document.querySelectorAll('.ex').length,
      content: !!(window.CONTENT), name: localStorage.getItem('ah.name'),
      route: (window.state && window.state.route) || null,
      head: ((document.getElementById('view')||{}).innerHTML||'').slice(0,120)
    })""")
    print("NO-BUTTON", diag)
    sys.exit(3)
expected = js("""(() => {
  const s = window.CONTENT.subjects.find(x => x.id === 'english');
  for (const u of s.units) for (const l of u.lessons) if (l.id === 'e1') {
    const ex = l.blocks.filter(b => b.t === 'ex')[0];
    return ex.lines.map(x => [x.en || '', x.ar || ''].filter(Boolean).join('\\n')).join('\\n');
  }
  return null;
})()""")
open(exp_path, "w", encoding="utf-8").write(expected or "")

# tap the control the way a person does: the page's own handler, through a real click
js("""(() => { const b = document.querySelectorAll('.cp')[0]; b.click(); return b.textContent; })()""")
time.sleep(1)

# what the system holds, read the way the system holds it
actual = js("(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return ''; } })()", True)
open(act_path, "w", encoding="utf-8").write(actual or "")
print("BUTTONS", n)
print("READ", "page" if actual else "denied")
PY
RC=$?
if [ "$RC" -eq 3 ]; then
  unmeasured "the page inside the app could not be driven (no page target, or lesson e1 drew no copy button), so nothing was tapped"
  finish
elif [ "$RC" -ne 0 ]; then
  unmeasured "the driver exited $RC, so the clipboard was never read"
  finish
fi

if [ ! -s "$ACTUAL_FILE" ]; then
  # The page may refuse clipboard-read; ask the system directly instead.
  adb shell dumpsys clipboard 2>/dev/null | tr -d '\r' > /tmp/copy-dumpsys.txt
  if grep -q . /tmp/copy-dumpsys.txt; then
    note "the page refused the read, so the system's own clipboard dump is the reading:"
    head -12 /tmp/copy-dumpsys.txt
  fi
  unmeasured "nothing came back from the clipboard read: the page refused it and the system dump is not a string this check can compare"
  finish
fi

python3 - "$EXPECTED_FILE" "$ACTUAL_FILE" <<'PY'
import sys
exp = open(sys.argv[1], encoding="utf-8").read()
act = open(sys.argv[2], encoding="utf-8").read()
print("  expected: %d characters, %d line(s)" % (len(exp), exp.count("\n") + 1))
print("  actual:   %d characters, %d line(s)" % (len(act), act.count("\n") + 1))
print("  expected (first 80): %r" % exp[:80])
print("  actual   (first 80): %r" % act[:80])
sys.exit(0 if exp == act else 1)
PY
if [ $? -eq 0 ]; then
  note "PASS: the phone's clipboard holds exactly the lesson's bytes"
else
  fail "the phone's clipboard does not hold the lesson's bytes - the two strings differ, printed above"
fi
finish
