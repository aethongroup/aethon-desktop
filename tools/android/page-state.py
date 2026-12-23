#!/usr/bin/env python3
"""Read the Al-Hayat room's own state off the device, through the WebView's devtools socket.

    python3 tools/android/page-state.py [--port 9331] [--timeout 20]

WHY THIS EXISTS. The clean-install walk judged the room by uiautomator's accessibility dump, and on run
50551667625 that dump still carried the door's words thirty-seven seconds after the press while the screen
itself had the room on it: a WebView's accessibility tree does not refresh on a route change inside the page.
The walk called a drawn room a door and redded a pass. A tree that lags is not a measurement.

The release APK opens its devtools socket when it is started with `am start ... --ez webdebug true` - an intent
extra, not a build flag, because the artifact that needs proving is the release artifact (MainActivity.java). So
the walk can ask the page itself what it is showing: whether the door's button is still there, what the route is,
and the first words on the glass.

Exit 0 with a JSON object on stdout when the page answered. Exit 3 with a COULD-NOT-RUN line when it did not -
never a guess about the app.
"""
import argparse
import base64
import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.request

STATE_JS = """(function(){
  function t(id){var e=document.getElementById(id);return e?String(e.innerText||e.textContent||'').trim():'';}
  var v=document.getElementById('view');
  return JSON.stringify({
    door: !!document.getElementById('nameBtn'),
    hash: String(location.hash||''),
    viewLen: v ? String(v.innerHTML||'').trim().length : -1,
    viewText: v ? String(v.innerText||'').trim().replace(/\\s+/g,' ').slice(0,160) : '',
    room: !!(v && /\\u0627\\u0644\\u063a\\u0631\\u0641\\u0629|in the room/i.test(String(v.innerText||''))),
    banner: t('updbar')
  });
})()"""


class WS:
    """The smallest client that can send one text frame and read one reply."""

    def __init__(self, url, timeout=20):
        m = re.match(r'ws://([^:/]+):(\d+)(/.*)?$', url)
        if not m:
            raise ValueError('not a ws url: %r' % url)
        host, port, path = m.group(1), int(m.group(2)), m.group(3) or '/'
        self.sock = socket.create_connection((host, port), timeout=timeout)
        self.sock.settimeout(timeout)
        key = base64.b64encode(os.urandom(16)).decode()
        req = ('GET %s HTTP/1.1\r\nHost: %s:%d\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
               'Sec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n' % (path, host, port, key))
        self.sock.sendall(req.encode())
        buf = b''
        while b'\r\n\r\n' not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise IOError('the devtools socket closed during the handshake')
            buf += chunk
        if b' 101 ' not in buf.split(b'\r\n')[0]:
            raise IOError('the devtools socket refused the upgrade: %r' % buf.split(b'\r\n')[0][:120])
        self.rest = buf.split(b'\r\n\r\n', 1)[1]

    def send(self, text):
        data = text.encode()
        head = bytearray([0x81])
        n = len(data)
        if n < 126:
            head.append(0x80 | n)
        elif n < 65536:
            head.append(0x80 | 126)
            head += n.to_bytes(2, 'big')
        else:
            head.append(0x80 | 127)
            head += n.to_bytes(8, 'big')
        mask = os.urandom(4)
        head += mask
        self.sock.sendall(bytes(head) + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def _read(self, n):
        # The remainder is kept, not discarded: a recv() returns whatever has arrived, and a frame that arrives
        # with the next one must not be swallowed into this read.
        while len(self.rest) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise IOError('the devtools socket closed while reading a frame')
            self.rest += chunk
        out, self.rest = self.rest[:n], self.rest[n:]
        return out

    def recv(self):
        while True:
            b0, b1 = self._read(2)
            opcode = b0 & 0x0F
            ln = b1 & 0x7F
            if ln == 126:
                ln = int.from_bytes(self._read(2), 'big')
            elif ln == 127:
                ln = int.from_bytes(self._read(8), 'big')
            payload = self._read(ln)
            if opcode == 0x8:
                raise IOError('the devtools socket closed the connection')
            if opcode in (0x9, 0xA):
                continue
            return payload.decode('utf-8', 'replace')


def sh(*argv):
    return subprocess.run(list(argv), capture_output=True, text=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=9331)
    ap.add_argument('--timeout', type=int, default=20)
    ap.add_argument('--field', default='',
                    help='print one field of a reading given on stdin instead of reading the device')
    a = ap.parse_args()

    if a.field:
        # A shell block scalar cannot carry a python program, and putting one there breaks the workflow file.
        # The field is read here instead, by the same tool that wrote the reading.
        raw = sys.stdin.read().strip()
        try:
            value = json.loads(raw).get(a.field)
        except Exception:
            print('COULD-NOT-RUN: the reading on stdin is not JSON, so its %s was not read' % a.field)
            return 3
        print('' if value is None else value)
        return 0

    unix = sh('adb', 'shell', 'cat', '/proc/net/unix')
    if unix.returncode != 0:
        print('COULD-NOT-RUN: adb could not read /proc/net/unix on the guest, so the page was not asked anything')
        return 3
    names = re.findall(r'(@?webview_devtools_remote_\d+)', unix.stdout)
    if not names:
        # NO SOCKET HAS TWO CAUSES AND THEY ARE NOT THE SAME FINDING. The message here used to name one of them
        # every time - "the app was not started with --ez webdebug true" - and on run 51311872227 the walk HAD
        # passed that flag: the 1.5.20 package draws its own native screens, so there was no WebView on the glass
        # to open a socket for. A check that asserts a cause the walk's own log contradicts teaches the next
        # reader to distrust the last line, which is the line that matters. So the hierarchy is read first, and
        # the answer says which of the two it is.
        top = sh('adb', 'shell', 'dumpsys', 'activity', 'top')
        webview = top.returncode == 0 and re.search(r'\bWebView\b', top.stdout or '')
        if top.returncode != 0:
            print('COULD-NOT-RUN: no WebView devtools socket is open and the foreground hierarchy could not be '
                  'read (%s), so which of the two reasons applies was not measured' % (top.stderr or '').strip()[:100])
            return 3
        if not webview:
            print('COULD-NOT-RUN: this build draws native screens - the foreground hierarchy carries no WebView - '
                  'so there is no page to ask. The page check does not apply to this build; nothing here is a '
                  'verdict about what it drew')
            return 3
        print('COULD-NOT-RUN: a WebView is on the glass but no devtools socket is open, so the app was not started '
              'with --ez webdebug true and the page could not be asked what it is showing')
        return 3
    name = names[0].lstrip('@')

    fwd = sh('adb', 'forward', 'tcp:%d' % a.port, 'localabstract:%s' % name)
    if fwd.returncode != 0:
        print('COULD-NOT-RUN: adb could not forward to the devtools socket %s (%s)' % (name, (fwd.stderr or '').strip()[:120]))
        return 3

    deadline = time.time() + a.timeout
    target = None
    while time.time() < deadline:
        try:
            with urllib.request.urlopen('http://127.0.0.1:%d/json' % a.port, timeout=5) as r:
                pages = json.load(r)
            pages = [p for p in pages if p.get('type') == 'page' and p.get('webSocketDebuggerUrl')]
            if pages:
                target = pages[0]
                break
        except Exception:
            pass
        time.sleep(0.5)
    if not target:
        print('COULD-NOT-RUN: the devtools socket answered no page within %ds, so the page was not read' % a.timeout)
        return 3

    try:
        ws = WS(target['webSocketDebuggerUrl'], timeout=a.timeout)
        ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate',
                            'params': {'expression': STATE_JS, 'returnByValue': True}}))
        while True:
            msg = json.loads(ws.recv())
            if msg.get('id') == 1:
                break
        value = ((msg.get('result') or {}).get('result') or {}).get('value')
        if not value:
            print('COULD-NOT-RUN: the page answered the evaluation with no value, so its state was not read')
            return 3
        print(value)
        return 0
    except Exception as e:
        print('COULD-NOT-RUN: the page could not be read through its devtools socket (%s)' % str(e)[:160])
        return 3


if __name__ == '__main__':
    sys.exit(main())
