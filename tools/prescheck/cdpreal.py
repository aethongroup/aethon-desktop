"""A real-clock browser driver: Chrome over the DevTools protocol, spoken directly.

Why this exists: the harness renders with Chrome's --virtual-time-budget, which advances timers
faster than the network. FERRY's opening screen leaves only after its boot chain finishes, so a
virtual clock measures the splash and calls every control unreachable. Here the clock is real, the
page is served over HTTP, and the picture is taken at the moment of measurement.

No third-party packages: the WebSocket handshake and framing are done with the standard library.
"""
import base64
import json
import os
import socket
import struct
import subprocess
import time
import urllib.request

CHROME = '/usr/bin/google-chrome'


def _ws_connect(url):
    assert url.startswith('ws://'), url
    rest = url[5:]
    hostport, path = rest.split('/', 1)
    path = '/' + path
    host, port = hostport.split(':')
    s = socket.create_connection((host, int(port)), timeout=30)
    key = base64.b64encode(os.urandom(16)).decode()
    req = (
        'GET %s HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
        'Sec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n' % (path, hostport, key)
    )
    s.sendall(req.encode())
    buf = b''
    while b'\r\n\r\n' not in buf:
        chunk = s.recv(4096)
        if not chunk:
            raise SystemExit('cdpreal: websocket handshake failed')
        buf += chunk
    if b'101' not in buf.split(b'\r\n')[0]:
        raise SystemExit('cdpreal: websocket refused: ' + buf.split(b'\r\n')[0].decode('latin1'))
    return s


def _send(s, obj):
    data = json.dumps(obj).encode()
    header = bytearray([0x81])
    n = len(data)
    if n < 126:
        header.append(0x80 | n)
    elif n < 65536:
        header.append(0x80 | 126)
        header += struct.pack('>H', n)
    else:
        header.append(0x80 | 127)
        header += struct.pack('>Q', n)
    mask = os.urandom(4)
    header += mask
    s.sendall(bytes(header) + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))


def _recv_exact(s, n):
    buf = b''
    while len(buf) < n:
        chunk = s.recv(n - len(buf))
        if not chunk:
            raise SystemExit('cdpreal: socket closed')
        buf += chunk
    return buf


def _recv(s):
    while True:
        b1, b2 = _recv_exact(s, 2)
        opcode = b1 & 0x0F
        n = b2 & 0x7F
        if n == 126:
            n = struct.unpack('>H', _recv_exact(s, 2))[0]
        elif n == 127:
            n = struct.unpack('>Q', _recv_exact(s, 8))[0]
        payload = _recv_exact(s, n) if n else b''
        if opcode == 1:
            return json.loads(payload.decode())
        if opcode == 8:
            raise SystemExit('cdpreal: websocket closed by browser')
        # ignore pong/other


class Browser:
    def __init__(self, width=500, height=757, port=9333, headless=True):
        self.proc = subprocess.Popen(
            [CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
             '--force-device-scale-factor=1', '--remote-debugging-port=%d' % port,
             '--window-size=%d,%d' % (width, height), 'about:blank'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.port = port
        self._id = 0
        ws = None
        for _ in range(60):
            time.sleep(0.25)
            try:
                with urllib.request.urlopen('http://127.0.0.1:%d/json/list' % port, timeout=2) as r:
                    targets = json.load(r)
                for t in targets:
                    if t.get('type') == 'page' and t.get('webSocketDebuggerUrl'):
                        ws = t['webSocketDebuggerUrl']
                        break
                if ws:
                    break
            except Exception:
                continue
        if not ws:
            self.close()
            raise SystemExit('cdpreal: no debuggable page target appeared')
        self.sock = _ws_connect(ws)
        self.call('Page.enable')
        self.call('Runtime.enable')

    def call(self, method, **params):
        self._id += 1
        mid = self._id
        _send(self.sock, {'id': mid, 'method': method, 'params': params})
        while True:
            msg = _recv(self.sock)
            if msg.get('id') == mid:
                if 'error' in msg:
                    raise SystemExit('cdpreal: %s failed: %s' % (method, msg['error']))
                return msg.get('result', {})

    def evaluate(self, expr):
        r = self.call('Runtime.evaluate', expression=expr, returnByValue=True, awaitPromise=True)
        return r.get('result', {}).get('value')

    def goto(self, url, settle=None, timeout=20.0):
        """Navigate and wait for the page's own settle condition (a JS expression returning true)."""
        self.call('Page.navigate', url=url)
        deadline = time.time() + timeout
        waited = 0.0
        while time.time() < deadline:
            time.sleep(0.25)
            try:
                ready = self.evaluate('document.readyState')
            except SystemExit:
                ready = None
            if ready in ('interactive', 'complete'):
                if settle is None:
                    return True
                try:
                    if self.evaluate(settle):
                        return True
                except SystemExit:
                    pass
        return False

    def shot(self, path):
        r = self.call('Page.captureScreenshot', format='png')
        with open(path, 'wb') as f:
            f.write(base64.b64decode(r['data']))
        return path

    def close(self):
        try:
            self.call('Browser.close')
        except Exception:
            pass
        try:
            self.sock.close()
        except Exception:
            pass
        try:
            self.proc.terminate()
        except Exception:
            pass


def stable_shot(b, path, tries=8, gap=0.25):
    """Capture until two consecutive frames are identical.

    Headless Chrome's captureScreenshot can hand back the frame before the last render - FERRY's
    picture showed the screen without its mode row while the DOM and the hit test had the row in
    place, everything shifted up by its height. A picture that lags the measurement is not evidence
    of the measurement, so the frame has to settle before it is kept.
    """
    import hashlib
    prev = None
    for i in range(tries):
        r = b.call('Page.captureScreenshot', format='png')
        data = base64.b64decode(r['data'])
        h = hashlib.sha256(data).hexdigest()
        if h == prev:
            with open(path, 'wb') as f:
                f.write(data)
            return {'png': path, 'stable_after': i, 'sha256': h}
        prev = h
        time.sleep(gap)
    with open(path, 'wb') as f:
        f.write(data)
    return {'png': path, 'stable_after': None, 'sha256': prev}
