import http.server, json, urllib.parse
STATE={'alerts':[],'release':{'tag_name':'v9.9.9','html_url':'https://example.com/releases/9.9.9','body':'Big new things','published_at':'2026-12-01T00:00:00Z'},'fail':False}
class H(http.server.BaseHTTPRequestHandler):
    def log_message(s,*a): pass
    def out(s,code,obj): b=json.dumps(obj).encode(); s.send_response(code); s.send_header('content-type','application/json'); s.send_header('content-length',str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_GET(s):
        u=urllib.parse.urlparse(s.path); q={k:v[0] for k,v in urllib.parse.parse_qs(u.query).items()}
        if u.path=='/alerts': return s.out(200,STATE['alerts'])
        if u.path=='/release':
            return s.out(500,{'error':'down'}) if STATE['fail'] else s.out(200,STATE['release'])
        if u.path=='/release/set':
            if 'tag' in q: STATE['release']['tag_name']=q['tag']
            STATE['fail']=q.get('fail')=='1'; return s.out(200,STATE)
        s.out(404,{})
    def do_POST(s):
        n=int(s.headers.get('content-length',0)); b=json.loads(s.rfile.read(n) or b'{}')
        if s.path=='/alert': STATE['alerts'].append(b); return s.out(200,{'ok':True})
        s.out(404,{})
http.server.ThreadingHTTPServer(('127.0.0.1',4900),H).serve_forever()
