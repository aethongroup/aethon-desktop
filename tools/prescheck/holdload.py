"""Hold the page's load event open so Chrome's screenshot fires after the app has mounted.

Chrome's --screenshot is taken when the page's load event fires. A page that mounts its screen a moment
later is photographed before it exists, and the harness then holds boxes from one screen and a picture of
another - which is exactly the failure this module removes.

The hold is one request that the server keeps open: while it is pending, load cannot fire; when the server
answers, load fires and the screenshot is taken with the screen already mounted.
"""
import threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class _Hold(BaseHTTPRequestHandler):
    hold_seconds = 3.0

    def do_GET(self):
        if self.path.startswith('/hold'):
            time.sleep(self.hold_seconds)
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()

    def log_message(self, *a):
        pass


def start(hold_seconds=3.0):
    """Start the hold server; returns (url, stop_fn)."""
    _Hold.hold_seconds = hold_seconds
    srv = ThreadingHTTPServer(('127.0.0.1', 0), _Hold)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()

    def stop():
        srv.shutdown()
        srv.server_close()

    return 'http://127.0.0.1:%d/hold' % port, stop
