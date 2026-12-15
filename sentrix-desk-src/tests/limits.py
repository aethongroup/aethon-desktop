# Protection against sign-up floods: a rate limit per address and a cap on how many workspaces the server will hold.
import json, urllib.request
def mk(port):
    def call(m,p,b=None,tok=None):
        h={'content-type':'application/json'}
        if tok: h['authorization']='Bearer '+tok
        r=urllib.request.Request(f'http://localhost:{port}'+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers=h)
        try: x=urllib.request.urlopen(r,timeout=30); return x.status,json.loads(x.read() or b'{}')
        except urllib.error.HTTPError as e:
            try: return e.code,json.loads(e.read() or b'{}')
            except Exception: return e.code,{}
    return call
A=mk(3291); B=mk(3292)
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:240]) if (extra!='' and not c) else ''))
su=lambda c,i:c('POST','/api/signup',{'name':f'U{i}','email':f'u{i}@shop.com','password':f'password-{i}-ok'})
# server A: room for 3 workspaces in total (the main one counts)
r1,r2,r3=su(A,1),su(A,2),su(A,3)
ok(r1[0]==201 and r2[0]==201,'sign-ups work while there is room',(r1,r2))
ok(r3[0]==503 and 'not accepting new workspaces' in r3[1]['error'],'at the cap a new sign-up is refused with 503',r3)
ok(A('POST','/api/login',{'email':'u3@shop.com','password':'password-3-ok'})[0]==401,'...and the refused sign-up left no half-made account behind')
ok(A('POST','/api/workspaces',{'name':'One more'},tok='k')[0]==503,'even the platform admin cannot go over the cap')
tok=A('POST','/api/login',{'email':'u1@shop.com','password':'password-1-ok'})[1]['token']; ok(A('GET','/api/workflows',tok=tok)[0]==200,'existing customers are not affected')
ws=A('GET','/api/workspaces',tok=tok)[1]['workspaces'][0]['id']; A('DELETE','/api/workspaces/'+ws,{'confirm':"U1's workspace"},tok=tok)
ok(su(A,3)[0]==201,'once a workspace is deleted there is room again')
# server B: default limit of 5 sign-ups per address per 10 minutes
codes=[su(B,i)[0] for i in range(10,20)]
ok(codes[:5]==[201]*5 and set(codes[5:])=={429},'10 sign-ups from one address: the first 5 pass, the rest get 429',codes)
ok(B('GET','/api/auth-status')[0]==200,'other requests from that address are unaffected')
