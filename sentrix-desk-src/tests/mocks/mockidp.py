import http.server, json, base64, hashlib, urllib.parse, time, threading
STATE={'email':'sara@acme.com','verified':True,'sub':'sub-1','gh_email':'dev@users.example','gh_id':77}
codes={}
b=lambda d: base64.urlsafe_b64encode(d).rstrip(b'=').decode()
class H(http.server.BaseHTTPRequestHandler):
    def log_message(s,*a): pass
    def out(s,code,obj): s.send_response(code); s.send_header('content-type','application/json'); s.end_headers(); s.wfile.write(json.dumps(obj).encode())
    def do_GET(s):
        u=urllib.parse.urlparse(s.path); q={k:v[0] for k,v in urllib.parse.parse_qs(u.query).items()}
        if u.path=='/test/set': STATE.update({k:(v=='1' if k=='verified' else v) for k,v in q.items()}); return s.out(200,STATE)
        if u.path=='/.well-known/openid-configuration': return s.out(200,{'issuer':'http://localhost:4600','authorization_endpoint':'http://localhost:4600/authorize','token_endpoint':'http://localhost:4600/token'})
        if u.path=='/authorize':
            c='code%d'%len(codes); codes[c]={'nonce':q['nonce'],'challenge':q['code_challenge'],'redirect':q['redirect_uri'],'aud':q['client_id']}
            s.send_response(302); s.send_header('location',q['redirect_uri']+'?code='+c+'&state='+q['state']); s.end_headers(); return
        if u.path=='/login/oauth/authorize':
            c='gh%d'%len(codes); codes[c]={}; s.send_response(302); s.send_header('location',q['redirect_uri']+'?code='+c+'&state='+q['state']); s.end_headers(); return
        if u.path=='/user': return s.out(200,{'id':STATE['gh_id'],'login':'devuser','name':'Dev User'})
        if u.path=='/user/emails': return s.out(200,[{'email':STATE['gh_email'],'primary':True,'verified':STATE.get('gh_verified',True)}])
        s.out(404,{})
    def do_POST(s):
        n=int(s.headers.get('content-length',0)); f={k:v[0] for k,v in urllib.parse.parse_qs(s.rfile.read(n).decode()).items()}
        if s.path=='/token':
            c=codes.get(f.get('code'))
            if not c or f.get('client_secret')!='shh' or b(hashlib.sha256(f['code_verifier'].encode()).digest())!=c['challenge']: return s.out(400,{'error':'invalid_grant'})
            claims={'iss':'http://localhost:4600','aud':c['aud'],'sub':STATE['sub'],'email':STATE['email'],'email_verified':STATE['verified'],'name':'Sara Ahmed','exp':int(time.time())+300,'nonce':c['nonce']}
            if STATE.get('bad_nonce'): claims['nonce']='wrong'
            return s.out(200,{'id_token':b(b'{"alg":"none"}')+'.'+b(json.dumps(claims).encode())+'.x','access_token':'at'})
        if s.path=='/login/oauth/access_token': return s.out(200,{'access_token':'ghtoken'}) if f.get('client_secret')=='shh' else s.out(200,{'error':'bad_client'})
        s.out(404,{})
http.server.ThreadingHTTPServer(('127.0.0.1',4600),H).serve_forever()
