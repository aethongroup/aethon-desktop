# Abuse and load: tens of thousands of malformed or hostile requests to every route as every kind of caller, then many requests at once.
# The server must never crash, never answer 5xx for a client mistake, never leak a stack trace or a file path, and keep its data intact.
import json, urllib.request, urllib.error, os, sqlite3, time, re, concurrent.futures as cf
from collections import Counter
P=3271; BASE=f'http://localhost:{P}'
def req(m,p,body=None,tok=None,ws=None,ctype='application/json',timeout=20):
    h={}
    if ctype: h['content-type']=ctype
    if tok: h['authorization']='Bearer '+tok
    if ws: h['x-workspace']=ws
    data=None if body is None else (body if isinstance(body,bytes) else body.encode() if isinstance(body,str) else json.dumps(body).encode())
    r=urllib.request.Request(BASE+p,method=m,data=data,headers=h)
    try: x=urllib.request.urlopen(r,timeout=timeout); return x.status,x.read().decode('utf8','replace')
    except urllib.error.HTTPError as e: return e.code,e.read().decode('utf8','replace')
    except Exception as e: return -1,repr(e)
def call(m,p,b=None,tok=None,ws=None):
    s,t=req(m,p,b,tok,ws)
    try: return s,json.loads(t or '{}')
    except Exception: return s,{}
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:600]) if (extra!='' and not c) else ''))
# ---------- callers of every kind
call('POST','/api/setup',{'name':'Root','email':'root@sentrix.test','password':'rootpassword1'},tok='k')  # the first account must exist before anything else
for n,r in [('own','admin'),('ed','editor'),('vw','viewer')]: call('POST','/api/users',{'name':n,'email':f'{n}@x.com','password':n+'password1','role':r},tok='k')
login=lambda n:call('POST','/api/login',{'email':f'{n}@x.com','password':n+'password1'})[1].get('token')
# hostile requests may sign a session out or delete a token, so every pass starts with fresh credentials
def fresh(role):
    return {'anonymous':lambda:None,'viewer':lambda:login('vw'),'editor':lambda:login('ed'),'admin-role':lambda:login('own'),
            'platform-admin':lambda:call('POST','/api/login',{'email':'root@sentrix.test','password':'rootpassword1'})[1].get('token'),
            'api-token':lambda:call('POST','/api/tokens',{'name':'bot','role':'editor'},tok='k')[1].get('token')}[role]()
ROLES={r:None for r in ['anonymous','viewer','editor','admin-role','platform-admin','api-token']}
JUNK=["'%20OR%201=1--","../../etc/passwd","%00","__proto__","constructor","%E2%80%AE%E2%80%8B","a"*300,"..%2f..%2fserver.js","<script>alert(1)</script>","0","-1","null"]
BODIES=['{}','[]','null','"x"','123','{"a":','{"name":"\\u0000","graph":{"nodes":[{"id":"__proto__","type":"x"}],"edges":[{"from":"a"}]},"email":["a"],"password":{"x":1},"role":[1],"confirm":null,"prompt":{"a":1},"limit":-5}',json.dumps({'x':'A'*200000}),'['*3000+']'*3000,'{"__proto__":{"admin":true},"constructor":{"prototype":{"x":1}},"message":"hi there","kind":"idea"}']
def paths(wf,run,tok,uid):
    P=['/api/auth-status','/api/login','/api/login/2fa','/api/setup','/api/signup','/api/forgot','/api/reset','/api/verify-email','/api/resend-verification','/api/logout','/api/logout-all','/api/password','/api/2fa/setup','/api/2fa/enable','/api/2fa/disable','/api/version','/api/changelog','/api/feedback','/api/platform','/api/platform/update','/api/platform/feedback','/api/platform/announcement','/api/workspaces','/api/me','/api/workflows','/api/workflows/generate','/api/runs','/api/runs/export','/api/approvals','/api/templates','/api/nodes','/api/stats','/api/audit','/api/db','/api/secrets','/api/users','/api/invites','/api/tokens','/api/sso','/api/sso/verify','/api/scim','/api/scim/token','/api/security','/api/billing','/api/billing/checkout','/api/billing/portal','/api/export','/api/nope','/status','/metrics','/billing/stripe-webhook','/health','/','/index.html','/auth/org/start','/auth/org/callback','/auth/sso/start','/scim/v2/Users','/scim/v2/ServiceProviderConfig','/hooks/x','/hooks/resume/x','/../etc/passwd','/%00','/%','/api/%zz']
    P+=[f'/api/workflows/{wf}',*[f'/api/workflows/{wf}/{s}' for s in ('run','activate','deactivate','duplicate','archive','unarchive','export','versions','diff','restore','use')]]
    P+=[f'/api/runs/{run}',f'/api/runs/{run}/decision',f'/api/runs/{run}/cancel',f'/api/runs/{run}/resume',f'/api/tokens/{tok}',f'/api/users/{uid}']
    for j in JUNK[:7]: P+=[f'/api/workflows/{j}',f'/api/runs/{j}/decision',f'/api/users/{j}',f'/api/invites/{j}',f'/api/secrets/{j}',f'/api/tokens/{j}',f'/api/db/{j}',f'/api/workspaces/{j}',f'/api/platform/feedback/{j}',f'/api/templates/{j}/use',f'/hooks/{wf}/{j}',f'/hooks/resume/{j}',f'/scim/v2/Users/{j}']
    return P
# A leaked stack trace looks like a line of whitespace, then 'at ', then a frame that ends in file:line:column.
# The bare word 'at' was in this pattern until 2026-12-15 and fired on the console page, which contains the
# word legitimately; narrowing it to the shape of a frame keeps the catch and drops the false positive.
LEAK=re.compile(r'\n\s+at [^\n]{0,120}?\(?[^\s():]+:\d+:\d+\)?|node:internal|/home/claude|/tmp/sentrix|SqliteError|SQLITE_|TypeError:|ReferenceError:|RangeError:|Unexpected token|is not a function|Cannot read prop')
bad=[]; leaks=[]; count=0; t0=time.time()
for role in ROLES:
    tok=fresh(role); ROLES[role]=tok
    wf=call('POST','/api/workflows',{'name':'fuzz '+role,'graph':{'nodes':[{'id':'t','type':'trigger.manual'},{'id':'m','type':'logic.set','params':{'values':{'x':'1'}}}],'edges':[{'from':'t','to':'m'}]}},tok='k')[1]['id']
    run=call('POST',f'/api/workflows/{wf}/run',{'payload':{}},tok='k')[1].get('id','x'); uid=call('GET','/api/me',tok='k')[1].get('id') or 'x'; tk=(call('GET','/api/tokens',tok='k')[1].get('tokens') or [{'id':'x'}])[0]['id']
    for path in paths(wf,run,tk,uid):
        reqs=[('GET',path,None),('GET',path+'?limit=999999999999999999999&status=%00&filter=%27&startIndex=abc&count=-9',None)]
        reqs+=[(m,path,b) for m in ('POST','PUT','DELETE') for b in BODIES]+([('PATCH',path,BODIES[8])] if path.startswith('/scim') else [])
        if path in ('/api/me','/api/workspaces') or path.startswith(('/api/workspaces/','/api/users/')): reqs=[r for r in reqs if r[0]!='DELETE' or role in ('anonymous','api-token','viewer','editor')]  # do not delete the accounts we are using
        for m,p,b in reqs:
            s,body=req(m,p,b,tok); count+=1
            if s>=500 or s==-1: bad.append((role,m,p[:60],str(b)[:40],s,body[:120]))
            elif LEAK.search(body): leaks.append((role,m,p[:60],str(b)[:40],s,LEAK.search(body).group(0).strip(),body[:100]))
elapsed=time.time()-t0
if bad: print('   problems by route:',dict(Counter((b[1],b[2][:40],b[4]) for b in bad).most_common(12)))
ok(not bad,f'{count} hostile or malformed requests as 6 kinds of callers: no 5xx, no dropped connection, no hang ({elapsed:.0f}s)',bad[:6])
ok(not leaks,'no stack trace, file path or database error text in any response',leaks[:6])
ROLES={r:fresh(r) for r in ROLES}; A=ROLES['platform-admin']
ok(req('GET','/health')[0]==200 and req('GET','/api/version',tok='k')[0]==200,'the server is still up and answering normally')
log=open(os.environ['SXLOG']).read() if os.environ.get('SXLOG') else ''; ok('[fatal]' not in log and 'unhandled rejection' not in log and 'uncaught' not in log,'the server log has no crash, uncaught exception or unhandled rejection',[l for l in log.splitlines() if 'fatal' in l or 'unhandled' in l][:3])
db=sqlite3.connect(os.environ['SXDB']); integ=db.execute('PRAGMA integrity_check').fetchone()[0]; users=db.execute('SELECT COUNT(*) FROM users').fetchone()[0]; db.close(); ok(integ=='ok' and users>=4,'the database is intact after all that',(integ,users))
# the garbage did not buy anybody extra rights
ok(req('GET','/api/users',tok=ROLES['viewer'])[0]==403 and req('GET','/api/secrets',tok=ROLES['api-token'])[0]==403 and req('GET','/api/platform',tok=ROLES['admin-role'])[0]==403,'and nobody gained rights they should not have (viewer, token, workspace admin)')
# the classic prototype tricks: ids and roles named like JavaScript internals are plain unknown values
ok(all(req('GET',f'/api/workflows/{j}',tok='k')[0]==404 for j in ('__proto__','constructor','toString','hasOwnProperty')),'workflow ids like __proto__ or constructor are just "not found"')
ok(req('POST','/api/users',{'name':'x','email':'proto@x.com','password':'protopassword1','role':'constructor'},tok='k')[0]==400 and req('POST','/api/tokens',{'name':'x','role':'__proto__'},tok='k')[0]==400,'roles named like JavaScript internals are rejected')
ok(req('POST','/api/login',b'null')[0]==400 and req('POST','/api/login',b'[1,2]')[0]==400 and req('POST','/api/login',b'"text"')[0]==400,'a JSON body that is not an object is a clean 400')
# ---------- load: many things at once
wf=call('POST','/api/workflows',{'name':'load','graph':{'nodes':[{'id':'t','type':'trigger.manual'},{'id':'m','type':'logic.set','params':{'values':{'n':'{{trigger.i}}'}}}],'edges':[{'from':'t','to':'m'}]}},tok=A)[1]['id']
hk=call('POST','/api/workflows',{'name':'loadhook','graph':{'nodes':[{'id':'h','type':'trigger.webhook','params':{'path':'/p'}},{'id':'m','type':'logic.set','params':{'values':{'x':'1'}}}],'edges':[{'from':'h','to':'m'}]}},tok=A)[1]['id']; call('POST',f'/api/workflows/{hk}/activate',{},tok=A)
def job(i):
    k=i%4
    if k==0: return req('POST',f'/api/workflows/{wf}/run',{'payload':{'i':i}},A)[0]
    if k==1: return req('POST',f'/hooks/{hk}/p',{'i':i})[0]
    if k==2: return req('GET','/api/workflows',tok=ROLES['viewer'])[0]
    return req('POST','/api/login',{'email':'ed@x.com','password':'edpassword1'})[0]
t0=time.time()
with cf.ThreadPoolExecutor(48) as ex: codes=list(ex.map(job,range(400)))
el=time.time()-t0; c=Counter(codes)
ok(all(x in (200,201,202,429) for x in codes) and c[200]+c[201]+c[202]>=300,f'400 concurrent requests (runs, webhooks, reads, sign-ins): every answer is a clean 2xx or 429, none failed ({el:.1f}s)',dict(c))
time.sleep(1.5); runs=call('GET','/api/runs?limit=1000',tok=A)[1]['runs']; ran=[r for r in runs if r['workflowId'] in (wf,hk)]; sent=sum(1 for i,x in zip(range(400),codes) if i%4 in (0,1) and x in (200,201,202))
ok(len(ran)==sent and all(r['status']=='succeeded' for r in ran),f'every accepted run really happened and succeeded ({len(ran)} of {sent})',(len(ran),sent,Counter(r['status'] for r in ran)))
db=sqlite3.connect(os.environ['SXDB']); ok(db.execute('PRAGMA integrity_check').fetchone()[0]=='ok','the database is still intact after concurrent writes'); db.close()
