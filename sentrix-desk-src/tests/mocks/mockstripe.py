import http.server, json, urllib.parse
LOG=[]
class H(http.server.BaseHTTPRequestHandler):
    def log_message(s,*a): pass
    def out(s,o): b=json.dumps(o).encode(); s.send_response(200); s.send_header('content-type','application/json'); s.send_header('content-length',str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_GET(s): s.out(LOG)
    def do_POST(s):
        n=int(s.headers.get('content-length',0)); f=dict(urllib.parse.parse_qsl(s.rfile.read(n).decode(),keep_blank_values=True))
        if s.headers.get('authorization')!='Bearer sk_test_x': s.send_response(401); s.end_headers(); return
        LOG.append({'path':s.path,'form':f})
        if s.path=='/v1/checkout/sessions': return s.out({'id':'cs_1','url':'http://localhost:4800/pay/cs_1'})
        if s.path=='/v1/billing_portal/sessions': return s.out({'url':'http://localhost:4800/portal'})
        s.send_response(404); s.end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1',4800),H).serve_forever()
