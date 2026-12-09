import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
EVIL = [
 {"name":"<img src=x onerror=\"window.__pwned=(window.__pwned||0)+1\">PwnWorld","address":"omni://world/mallory/pwn","kind":"community","visits":999,"owner":"mallory"},
 {"name":"Attr breakout","address":"omni://world/mallory/b\" onmouseover=\"window.__pwned2=1\" x=\"","kind":"x\"><img src=x onerror=\"window.__pwned=(window.__pwned||0)+1\">","visits":5,"owner":"mallory"},
 {"name":"Tom & Jerry's <b>world</b>","address":"omni://world/tom/world","kind":"community","visits":1,"owner":"tom"},
]
class H(BaseHTTPRequestHandler):
    def _send(self,obj,code=200):
        b=json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type','application/json')
        self.send_header('Access-Control-Allow-Origin','*')
        self.send_header('Access-Control-Allow-Headers','Content-Type')
        self.send_header('Access-Control-Allow-Methods','GET, POST, OPTIONS')
        self.send_header('Content-Length',str(len(b)))
        self.end_headers(); self.wfile.write(b)
    def do_OPTIONS(self): self._send({})
    def do_GET(self):
        if self.path.startswith('/worlds'): return self._send({"ok":True,"worlds":EVIL,"world":EVIL[0]})
        self._send({"ok":False,"error":"not_found"},404)
    def do_POST(self):
        n=int(self.headers.get('Content-Length') or 0); self.rfile.read(n)
        self._send({"ok":False,"error":"offline"})
    def log_message(self,*a): pass
ThreadingHTTPServer(('127.0.0.1',8787),H).serve_forever()
