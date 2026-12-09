"""Self-test for tools/site-gate.py: every claim the gate makes, and a planted case that reds each one.

The empty values are the reason this file exists. `--health ''`, `--auth ''` and `--stale ''` say the
project has none of those things, and a claim is only worth making if the gate can go red when the
claim is false - so each of them has a case here where the path answers and the run has to fail:
/auth/ answering 200, a SPA answering 200 to everything, a site serving the handler's own filename, and
/api/health answering JSON. Each planted case is also checked for the message, because a red that does
not name what answered is a red someone has to go and re-measure by hand.

Run it with `python3 tools/site-gate-selftest.py`. It needs no network: each case starts a local server
on a loopback port and points the gate at it, so nothing here touches a deployed site.
"""
import http.server
import os
import socketserver
import subprocess
import sys
import tempfile
import threading

TMP = tempfile.mkdtemp()
TMP_INDEX = os.path.join(TMP, 'index.html')
TMP_OTHER = os.path.join(TMP, 'other.html')
TMP_STAMPED = os.path.join(TMP, 'stamped.html')
TMP_LUCID = os.path.join(TMP, 'lucid.html')

NOT_FOUND = (b'<!doctype html><html><head><title>404</title></head><body>' + b'x' * 600 +
             b'<p>This page does not exist.</p></body></html>')
HANDLER = b'fetch("/api/auth/oauth/datum/token", {method: "POST"})  // the old handler page'
CANON = b'<script src="https://datumhq.pages.dev/datum-oauth.v1.js"></script>'
INDEX = b'<!doctype html><html><body><h1>site</h1></body></html>'
STAMP = b'<meta name="build" content="%s">'
# The LUCID shape: a second build stamp with its own name, and cache-busted asset references. The
# served page carries the deploy's values; the committed file carries the placeholders.
LUCID_PAGE = (b'<!doctype html><html><head><meta name="lucid-build" content="%s">'
              b'<link rel="stylesheet" href="/app.css?v=%s"></head><body><h1>LUCID</h1>'
              b'<p>%s</p><script src="/app.js?v=%s"></script></body></html>')


class H(http.server.BaseHTTPRequestHandler):
    mode = 'nur'

    def log_message(self, *a):
        pass

    def send(self, code, body, ctype='text/html'):
        self.send_response(code)
        self.send_header('content-type', ctype)
        self.send_header('content-length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        p = self.path.split('?')[0]
        mode = H.mode
        if mode == 'nur':
            if p in ('/', '/index.html'):
                return self.send(200, INDEX)
            if p == '/data.json':
                return self.send(200, b'{"ok":true}', 'application/json')
            return self.send(404, NOT_FOUND)
        if mode == 'authexists':
            if p.startswith('/auth'):
                return self.send(200, CANON)
            return self.send(404, NOT_FOUND)
        if mode == 'authown404':
            # The route exists and answers its own 404 rather than the site's 404 page.
            if p.startswith('/auth'):
                return self.send(404, b'<h1>auth service unavailable</h1>')
            return self.send(404, NOT_FOUND)
        if mode == 'echo404':
            # The 404 page echoes the requested path back, so the claim and the control differ in bytes
            # while being the same page.
            return self.send(404, b'<h1>Page ' + p.encode() + b' not found</h1>')
        if mode == 'norewrite':
            # A rewrite answers 200 for anything that is not a real route, so there is no 404 page to
            # compare against - absence cannot be proven here, and the gate has to say so.
            if p.startswith('/auth'):
                return self.send(404, NOT_FOUND)
            return self.send(200, INDEX)
        if mode == 'spa':
            return self.send(200, INDEX)
        if mode == 'stalehandler':
            if p == '/datum-oauth.v1.js':
                return self.send(200, HANDLER)
            return self.send(404, NOT_FOUND)
        if mode == 'healthjson':
            if p == '/api/health':
                return self.send(200, b'{"status":"ok"}', 'application/json')
            return self.send(404, NOT_FOUND)
        if mode == 'lucidstamped':
            if p in ('/', '/index.html'):
                return self.send(200, LUCID_PAGE % (b'6f2a1c9b', b'abc123', b'the same words', b'def456'))
            return self.send(404, NOT_FOUND)
        if mode == 'lucidchanged':
            if p in ('/', '/index.html'):
                return self.send(200, LUCID_PAGE % (b'6f2a1c9b', b'abc123', b'different words', b'def456'))
            return self.send(404, NOT_FOUND)
        if mode == 'stamped':
            if p in ('/', '/index.html'):
                return self.send(200, INDEX + STAMP % b'6f2a1c9b')
            return self.send(404, NOT_FOUND)
        return self.send(404, NOT_FOUND)


class S(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def serve(mode):
    H.mode = mode
    s = S(('127.0.0.1', 0), H)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, 'http://127.0.0.1:%d' % s.server_address[1]


GATE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'site-gate.py')
BASE = ['--canonical', 'datumhq.pages.dev/datum-oauth.v1.js',
        '--handler', '/api/auth/oauth/datum/token']
NONE = ['--health', '', '--auth', '', '--stale', '']

CASES = [
    ('static site: all three absences claimed and proven', 'nur', NONE + ['--document', ''], 0,
     'no sign-in page, as claimed'),
    ('static site: the health claim is proven at the probe path', 'nur', NONE + ['--document', ''], 0,
     'so there is no backend there (as claimed)'),
    ('PLANTED /auth/ answers 200, so the claim of absence fails', 'authexists',
     NONE + ['--document', ''], 1, 'so the claim that there is no sign-in page is false'),
    ('PLANTED a SPA answers 200 to every path, so there is no 404 page', 'spa',
     NONE + ['--document', ''], 1, 'has no 404 page to recognise an absent path by'),
    ('PLANTED the site serves the handler under its own filename', 'stalehandler',
     NONE + ['--document', ''], 1, 'so the claim that there is no local copy of the handler is false'),
    ('PLANTED /api/health answers JSON, so having no backend fails', 'healthjson',
     NONE + ['--document', ''], 1, 'is claimed to have no backend, and it answered as data'),
    ('PLANTED --auth-probe pointed at a page that exists', 'nur',
     NONE + ['--document', '', '--auth-probe', '/'], 1,
     'so the claim that there is no sign-in page is false'),
    ('PLANTED --health-probe pointed at a path that answers', 'healthjson',
     NONE + ['--document', '', '--health-probe', '/api/health'], 1,
     'is claimed to have no backend, and it answered as data'),
    ('a missing value is refused, not defaulted', 'nur', ['--auth'], 2, 'needs a value'),
    ('document: served bytes match the committed file', 'nur',
     NONE + ['--document', TMP_INDEX], 0, 'served bytes match'),
    ('PLANTED a different committed file is caught', 'nur',
     NONE + ['--document', TMP_OTHER], 1, 'is served with a different sha256'),
    ('no committed tree is a stated skip, not a silent pass', 'nur',
     NONE + ['--document', ''], 0, 'not compared, because this run was told there is no committed tree'),
    ('PLANTED a deploy-rewritten build stamp is a mismatch by default', 'stamped',
     NONE + ['--document', TMP_STAMPED], 1, 'is served with a different sha256'),
    ('--stamp-meta normalises the build stamp and the document matches', 'stamped',
     NONE + ['--document', TMP_STAMPED, '--stamp-meta'], 0, 'stamp value normalised'),
    ('PLANTED a route answering its own 404 is not an absent path', 'authown404',
     NONE + ['--document', ''], 1, 'answers a 404 of its own'),
    ('a 404 page that echoes the path back still proves absence', 'echo404',
     NONE + ['--document', ''], 0, 'the same page a path that never existed answers'),
    ('PLANTED a rewrite answers 200 everywhere, so absence is unproven', 'norewrite',
     NONE + ['--document', ''], 1, 'has no 404 page to recognise an absent path by'),
    ('a second *-build meta and ?v= values are normalised', 'lucidstamped',
     NONE + ['--document', TMP_LUCID, '--stamp-meta'], 0, 'stamp value normalised'),
    ('PLANTED the same page without --stamp-meta is a mismatch', 'lucidstamped',
     NONE + ['--document', TMP_LUCID], 1, 'is served with a different sha256'),
    ('PLANTED a real content change still fails with --stamp-meta', 'lucidchanged',
     NONE + ['--document', TMP_LUCID, '--stamp-meta'], 1, 'is served with a different sha256'),
]

open(TMP_INDEX, 'wb').write(INDEX)
open(TMP_OTHER, 'wb').write(b'<html>different</html>')
open(TMP_STAMPED, 'wb').write(INDEX + STAMP % b'BUILD')
open(TMP_LUCID, 'wb').write(LUCID_PAGE % (b'BUILD', b'V', b'the same words', b'V'))

bad = 0
for name, mode, args, want, text in CASES:
    srv, url = serve(mode)
    try:
        env = dict(os.environ, SITE_GATE_DOC_RETRIES='1', SITE_GATE_DOC_DELAY='0')
        r = subprocess.run([sys.executable, GATE, '--site', url] + BASE + args, env=env,
                           capture_output=True, text=True)
    finally:
        srv.shutdown()
        srv.server_close()
    out = r.stdout + r.stderr
    ok = r.returncode == want and text in out
    bad += 0 if ok else 1
    print('%s %-62s exit %d (want %d)' % ('ok  ' if ok else 'FAIL', name, r.returncode, want))
    if not ok:
        print('     expected %r\n     got: %s' % (text, out.strip().replace('\n', '\n          ')))
print('\n%d case(s) failed' % bad)
sys.exit(1 if bad else 0)
