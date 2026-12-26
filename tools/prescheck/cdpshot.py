"""Minimal CDP client over Chrome's --remote-debugging-pipe (fd 3 in, fd 4 out).

Why this exists: the harness must take its picture at the moment it measures, not when the page loads.
Chrome's --screenshot fires at load, and a page that mounts its screen a frame later is photographed
before it exists - the boxes then describe one screen and the picture shows another.
"""
import os, json, subprocess, base64, time, shutil

CHROME = shutil.which('google-chrome') or '/usr/bin/google-chrome'


class CDP:
    def __init__(self, width=500, height=757):
        r_in, w_in = os.pipe()     # we write, chrome reads (fd 3)
        r_out, w_out = os.pipe()   # chrome writes (fd 4), we read
        args = [CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
                '--window-size=%d,%d' % (width, height), '--remote-debugging-pipe', 'about:blank']

        def setup():
            os.dup2(w_in, 3)
            os.dup2(w_out, 4)

        self.proc = subprocess.Popen(args, pass_fds=(w_in, w_out), preexec_fn=setup,
                                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                     stderr=subprocess.DEVNULL)
        # The parent keeps the ends it uses: it writes into w_in and reads from r_out. r_in and w_out
        # belong to the child alone and are closed here so the pipe reports EOF when chrome exits.
        os.close(r_in)
        os.close(w_out)
        self.w = os.fdopen(w_in, 'wb', 0)
        self.r = os.fdopen(r_out, 'rb', 0)
        self.buf = b''
        self.next_id = 0

    def send(self, method, params=None, session=None):
        self.next_id += 1
        msg = {'id': self.next_id, 'method': method, 'params': params or {}}
        if session:
            msg['sessionId'] = session
        self.w.write(json.dumps(msg).encode() + b'\0')
        while True:
            while b'\0' not in self.buf:
                chunk = self.r.read(65536)
                if not chunk:
                    raise RuntimeError('chrome closed the pipe')
                self.buf += chunk
            raw, self.buf = self.buf.split(b'\0', 1)
            if not raw.strip():
                continue
            reply = json.loads(raw.decode('utf-8', 'replace'))
            if reply.get('id') == self.next_id:
                if 'error' in reply:
                    raise RuntimeError('%s: %s' % (method, reply['error']))
                return reply.get('result', {})

    def close(self):
        try:
            self.proc.terminate()
            self.proc.wait(timeout=10)
        except Exception:
            try:
                self.proc.kill()
            except Exception:
                pass
        for f in (self.w, self.r):
            try:
                f.close()
            except Exception:
                pass


def capture(page_url, measure_js, width=500, height=757, settle=1.5, png=None):
    """Navigate, run measure_js once the page is settled, and screenshot in the same breath."""
    c = CDP(width, height)
    try:
        tid = c.send('Target.createTarget', {'url': 'about:blank'})['targetId']
        sid = c.send('Target.attachToTarget', {'targetId': tid, 'flatten': True})['sessionId']
        c.send('Page.enable', session=sid)
        c.send('Runtime.enable', session=sid)
        c.send('Page.navigate', {'url': page_url}, session=sid)
        time.sleep(settle)
        res = c.send('Runtime.evaluate', {'expression': measure_js, 'returnByValue': True,
                                          'awaitPromise': True}, session=sid)
        data = res.get('result', {}).get('value')
        shot = c.send('Page.captureScreenshot', {'format': 'png', 'captureBeyondViewport': False}, session=sid)
        if png:
            with open(png, 'wb') as f:
                f.write(base64.b64decode(shot['data']))
        return data
    finally:
        c.close()


if __name__ == '__main__':
    import sys
    url = 'file://' + sys.argv[1]
    js = sys.argv[2] if len(sys.argv) > 2 else 'JSON.stringify({w:innerWidth,h:innerHeight,title:document.title})'
    print(capture(url, js, png=sys.argv[3] if len(sys.argv) > 3 else None))
