# Accounts, roles, workspace isolation, sign-up, Google-style OIDC, GitHub and company SSO (global provider).
import json, urllib.request, urllib.parse, http.client, sys
B='http://localhost:3131'
def call(m,p,b=None,tok=None,ws=None,port=3131):
    h={'content-type':'application/json'}
    if tok: h['authorization']='Bearer '+tok
    if ws: h['x-workspace']=ws
    r=urllib.request.Request(f'http://localhost:{port}'+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers=h)
    try: x=urllib.request.urlopen(r,timeout=20); return x.status,json.loads(x.read() or b'{}')
    except urllib.error.HTTPError as e:
        try: return e.code,json.loads(e.read() or b'{}')
        except Exception: return e.code,{}
def hop(url):
    u=urllib.parse.urlparse(url); c=http.client.HTTPConnection(u.hostname,u.port); c.request('GET',u.path+('?'+u.query if u.query else '')); r=c.getresponse(); loc=r.getheader('location'); r.read(); return r.status,loc
def sso(provider):
    s,loc=hop(f'{B}/auth/{provider}/start'); s,loc=hop(loc); s,loc=hop(loc if loc.startswith('http') else B+loc)
    frag=urllib.parse.urlparse(loc).fragment; return dict(urllib.parse.parse_qsl(frag))
def idp(**kw): urllib.request.urlopen('http://localhost:4600/test/set?'+urllib.parse.urlencode(kw)).read()
ok=lambda c,msg: print(('PASS ' if c else 'FAIL ')+msg)
KEY='boot-key'
ok(call('GET','/api/workflows')[0]==401,'no credentials -> 401')
ok(call('GET','/api/workflows',tok=KEY)[0]==200,'API key works as platform admin')
ok(call('POST','/api/setup',{'name':'Root','email':'root@x.com','password':'longenough1'})[0]==401,'setup without server key -> 401')
ok(call('POST','/api/setup',{'name':'Root','email':'root@x.com','password':'short'},tok=KEY)[0]==400,'weak password rejected')
s,r=call('POST','/api/setup',{'name':'Root','email':'Root@X.com','password':'longenough1'},tok=KEY); ADMIN=r.get('token'); ok(s==201 and ADMIN,'setup creates the owner + session')
ok(call('POST','/api/setup',{'name':'Z','email':'z@x.com','password':'longenough1'},tok=KEY)[0]==409,'setup only works once')
print('   me:',call('GET','/api/me',tok=ADMIN)[1])
ok(call('POST','/api/login',{'email':'root@x.com','password':'nope-nope'})[0]==401,'wrong password -> 401')
s,r=call('POST','/api/login',{'email':' ROOT@x.com ','password':'longenough1'}); ok(s==200 and r['token'].startswith('sxs_'),'login (email is case/space insensitive)')
# members & roles
for role in ['viewer','editor','admin']:
    ok(call('POST','/api/users',{'name':role,'email':f'{role}@x.com','password':'longenough1','role':role},tok=ADMIN)[0]==201,f'owner adds {role}')
tok={r:call('POST','/api/login',{'email':f'{r}@x.com','password':'longenough1'})[1]['token'] for r in ['viewer','editor','admin']}
ok(call('POST','/api/users',{'email':'invitee@x.com','role':'editor'},tok=ADMIN)[1].get('invited') is True,'invite for an email with no account')
wf={'name':'t','graph':{'nodes':[{'id':'t','type':'trigger.manual'}],'edges':[]}}
ok(call('GET','/api/workflows',tok=tok['viewer'])[0]==200,'viewer can read')
ok(call('POST','/api/workflows',wf,tok=tok['viewer'])[0]==403,'viewer cannot write')
ok(call('POST','/api/workflows',wf,tok=tok['editor'])[0]==201,'editor can write')
ok(call('GET','/api/secrets',tok=tok['editor'])[0]==403 and call('GET','/api/users',tok=tok['editor'])[0]==403,'editor cannot see secrets or members')
ok(call('GET','/api/secrets',tok=tok['admin'])[0]==200,'admin can see secrets')
ok(call('POST','/api/users',{'name':'x','email':'o@x.com','password':'longenough1','role':'owner'},tok=tok['admin'])[0]==403,'admin cannot create an owner')
uid=lambda e:[u['id'] for u in call('GET','/api/users',tok=ADMIN)[1]['users'] if u['email']==e][0]
ok(call('PUT','/api/users/'+uid('root@x.com'),{'role':'editor'},tok=ADMIN)[0]==400,'cannot demote the last owner')
ok(call('PUT','/api/users/'+uid('root@x.com'),{'disabled':True},tok=ADMIN)[0]==400,'cannot disable yourself / last owner')
ok(call('PUT','/api/users/'+uid('root@x.com'),{'role':'viewer'},tok=tok['admin'])[0]==403,'admin cannot change an owner')
ok(call('PUT','/api/users/'+uid('viewer@x.com'),{'password':'newpassword9'},tok=tok['admin'])[0]==403,'workspace admin cannot reset someone elses password')
# workspace isolation
s,w2=call('POST','/api/workspaces',{'name':'Client W2'},tok=ADMIN); W2=w2['id']
ok(call('GET','/api/workflows',tok=tok['editor'],ws=W2)[0]==403,'member of main cannot open another workspace')
ok([w['name'] for w in call('GET','/api/workspaces',tok=tok['editor'])[1]['workspaces']]==['Main'],'workspace list only shows what you belong to')
ok(call('POST','/api/workspaces',{'name':'mine'},tok=tok['editor'])[0]==403,'self-serve workspace creation is off by default')
ok(call('PUT','/api/secrets/SRV',{'value':'v1'},tok=ADMIN,ws=W2)[0]==200 and 'SERVERONLY' not in json.dumps(call('GET','/api/secrets',tok=ADMIN,ws=W2)[1]),'new workspace does not see server env secrets')
# disable + enable
ok(call('PUT','/api/users/'+uid('viewer@x.com'),{'disabled':True},tok=ADMIN)[0]==200 and call('GET','/api/workflows',tok=tok['viewer'])[0]==403,'disabled member loses access immediately')
call('PUT','/api/users/'+uid('viewer@x.com'),{'disabled':False},tok=ADMIN)
# throttle
codes=[call('POST','/api/login',{'email':'victim@x.com','password':'wrongwrong'})[0] for _ in range(10)]; ok(429 in codes,'login throttle kicks in: '+str(codes[-3:]))
# logout / password
ok(call('POST','/api/logout',tok=tok['viewer'])[0]==200 and call('GET','/api/workflows',tok=tok['viewer'])[0]==401,'logout kills the session')
s,r=call('POST','/api/password',{'current':'longenough1','password':'brandnewpass1'},tok=tok['editor']); ok(s==200 and call('GET','/api/workflows',tok=tok['editor'])[0]==401 and call('GET','/api/workflows',tok=r['token'])[0]==200,'password change revokes old sessions, returns a fresh one')
# ---- company SSO (OIDC)
idp(email='sara@acme.com',verified='1',sub='sub-1'); r=sso('sso'); tS=r.get('sxtoken'); ok(bool(tS),'SSO login auto-provisions an @acme.com user'); 
print('   sso me:',call('GET','/api/me',tok=tS)[1]['role'],call('GET','/api/me',tok=tS)[1]['email'])
r2=sso('sso'); ok(bool(r2.get('sxtoken')),'second SSO login finds the same account'); ok(len([u for u in call('GET','/api/users',tok=ADMIN)[1]['users'] if u['email']=='sara@acme.com'])==1,'no duplicate account')
idp(email='eve@evil.com',sub='sub-9'); ok('sxerror' in sso('sso'),'SSO user from another domain is refused: '+sso('sso').get('sxerror','')[:50])
idp(email='sara2@acme.com',sub='sub-2',verified='0'); ok('sxerror' in sso('sso'),'unverified email refused')
idp(email='sara3@acme.com',sub='sub-3',verified='1',bad_nonce='1'); ok('sxerror' in sso('sso'),'wrong nonce (replayed token) refused'); idp(bad_nonce='')
# ---- GitHub
r=sso('github'); ok('sxerror' in r,'GitHub login with no invite and sign-up off is refused: '+r.get('sxerror','')[:60])
ok(call('POST','/api/users',{'email':'dev@users.example','role':'viewer'},tok=ADMIN,ws=W2)[1].get('invited'),'invite dev@users.example to W2 as viewer')
r=sso('github'); tG=r.get('sxtoken'); ok(bool(tG),'GitHub login picks up the invite'); print('   github me in W2:',call('GET','/api/me',tok=tG,ws=W2)[1]['role'],'| in main:',call('GET','/api/workflows',tok=tG,ws='main')[0])
# invitee by password path can't exist; invited email via SSO domain not needed
# hooks stay public
s,wf1=call('POST','/api/workflows',{'name':'h','graph':{'nodes':[{'id':'h','type':'trigger.webhook','params':{'path':'/p'}},{'id':'m','type':'logic.set','params':{'values':{'ok':'1'}}}],'edges':[{'from':'h','to':'m'}]}},tok=ADMIN)
call('POST',f"/api/workflows/{wf1['id']}/activate",{},tok=ADMIN); ok(call('POST',f"/hooks/{wf1['id']}/p?wait=1",{})[0]==200,'webhooks work without a login')
audit=call('GET','/api/audit?limit=5',tok=ADMIN)[1]; print('   audit actors:',sorted({e.get('actor') for e in audit.get('entries',[])}))

