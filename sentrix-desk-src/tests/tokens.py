# Workspace API tokens: scoped, hashed, revocable, and unable to manage people, secrets, billing or other tokens.
import json, urllib.request, sqlite3, os, time
P=3201
def call(m,p,b=None,tok=None,ws=None):
    h={'content-type':'application/json'}
    if tok: h['authorization']='Bearer '+tok
    if ws: h['x-workspace']=ws
    r=urllib.request.Request(f'http://localhost:{P}'+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers=h)
    try: x=urllib.request.urlopen(r,timeout=30); return x.status,json.loads(x.read() or b'{}')
    except urllib.error.HTTPError as e:
        try: return e.code,json.loads(e.read() or b'{}')
        except Exception: return e.code,{}
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:240]) if (extra!='' and not c) else ''))
A=call('POST','/api/setup',{'name':'Root','email':'root@sentrix.test','password':'rootpassword1'},tok='k')[1]['token']
W=call('POST','/api/workspaces',{'name':'Acme'},tok=A)[1]['id']; W2=call('POST','/api/workspaces',{'name':'Other'},tok=A)[1]['id']
call('POST','/api/users',{'name':'Olga','email':'olga@acme.com','password':'olgapassword1','role':'owner'},tok=A,ws=W); call('POST','/api/users',{'name':'Eddy','email':'eddy@acme.com','password':'eddypassword1','role':'editor'},tok=A,ws=W)
login=lambda e,p:call('POST','/api/login',{'email':e,'password':p})[1]['token']; O=login('olga@acme.com','olgapassword1'); E=login('eddy@acme.com','eddypassword1')
ok(call('POST','/api/tokens',{'name':'ci','role':'editor'},tok=E,ws=W)[0]==403 and call('GET','/api/tokens',tok=E,ws=W)[0]==403,'editors cannot manage tokens')
s,r=call('POST','/api/tokens',{'name':'CI robot','role':'editor'},tok=O,ws=W); TK=r.get('token'); ok(s==201 and TK.startswith('sxk_') and r['role']=='editor','owner creates a token (shown once)',r)
ok(call('POST','/api/tokens',{'name':'x','role':'owner'},tok=O,ws=W)[0]==400 and call('POST','/api/tokens',{'name':'','role':'viewer'},tok=O,ws=W)[0]==400,'role and name are validated')
s,r=call('GET','/api/tokens',tok=O,ws=W); ok(s==200 and len(r['tokens'])==1 and 'token' not in r['tokens'][0] and 'hash' not in json.dumps(r),'list shows name, role, dates, never the token',r)
db=sqlite3.connect(os.environ['SXDB']); stored=' '.join(str(x) for row in db.execute('SELECT * FROM api_tokens') for x in row); db.close(); ok(TK not in stored and TK[4:] not in stored,'only a hash of the token is stored')
# use it
g=lambda n:{'name':n,'graph':{'nodes':[{'id':'t','type':'trigger.manual'},{'id':'m','type':'logic.set','params':{'values':{'x':'1'}}}],'edges':[{'from':'t','to':'m'}]}}
s,w=call('POST','/api/workflows',g('from token'),tok=TK); ok(s==201,'an editor token can create workflows with no workspace header (it is bound to its workspace)',(s,w))
r=call('POST',f"/api/workflows/{w['id']}/run",{'payload':{}},tok=TK)[1]; ok(r.get('status')=='succeeded','...and run them')
me=call('GET','/api/me',tok=TK)[1]; ok(me.get('role')=='editor' and me.get('workspace')==W and me.get('name')=='token:CI robot' and me.get('apiToken'),'/api/me describes the token',me)
ok([x['name'] for x in call('GET','/api/workspaces',tok=TK)[1]['workspaces']]==['Acme'],'a token only sees its own workspace')
ok(call('GET','/api/workflows',tok=TK,ws=W2)[0]==403,'it cannot be pointed at another workspace with a header')
for sub,m in [('/api/users','GET'),('/api/secrets','GET'),('/api/tokens','GET'),('/api/billing','GET'),('/api/sso','GET'),('/api/export','GET'),('/api/invites','GET'),('/api/platform','GET'),('/api/password','POST'),('/api/logout','POST')]:
    s=call(m,sub,{} if m=='POST' else None,tok=TK)[0]; ok(s==403,f'token is refused on {m} {sub}',s)
ok(call('POST','/api/workspaces',{'name':'mine'},tok=TK)[0]==403 and call('DELETE','/api/workspaces/'+W,{'confirm':'Acme'},tok=TK)[0]==403 and call('DELETE','/api/me',{},tok=TK)[0]==403,'token cannot create or delete workspaces or accounts')
# viewer token
VT=call('POST','/api/tokens',{'name':'dashboard','role':'viewer'},tok=O,ws=W)[1]['token']
ok(call('GET','/api/workflows',tok=VT)[0]==200 and call('POST','/api/workflows',g('nope'),tok=VT)[0]==403,'a viewer token reads but cannot write')
# an admin token still cannot escalate
AT=call('POST','/api/tokens',{'name':'adm','role':'admin'},tok=O,ws=W)[1]['token']; ok(call('GET','/api/users',tok=AT)[0]==403,'even an admin token is kept away from people and secrets')
# tokens cannot exceed the creator's role
ok(call('POST','/api/tokens',{'name':'esc','role':'admin'},tok=E,ws=W)[0]==403,'a lower role cannot mint a higher token')
# last used, audit, revoke
time.sleep(0.2); lu=[t for t in call('GET','/api/tokens',tok=O,ws=W)[1]['tokens'] if t['name']=='CI robot'][0]['lastUsed']; ok(isinstance(lu,int) and lu>0,'last-used time is recorded')
acts=[(e['action'],e['actor']) for e in call('GET','/api/audit?limit=50',tok=O,ws=W)[1]['entries']]; ok(('token.created','olga@acme.com') in acts and any(a=='workflow.created' and x=='token:CI robot' for a,x in acts) or any(x=='token:CI robot' for a,x in acts),'audit log names the token as the actor',acts[:5])
tid=[t['id'] for t in call('GET','/api/tokens',tok=O,ws=W)[1]['tokens'] if t['name']=='CI robot'][0]
ok(call('DELETE','/api/tokens/'+tid,tok=O,ws=W)[0]==200 and call('GET','/api/workflows',tok=TK)[0]==401,'revoked token stops working at once')
ok(call('DELETE','/api/tokens/nope',tok=O,ws=W)[0]==404,'unknown token id -> 404')
for i in range(20): call('POST','/api/tokens',{'name':f't{i}','role':'viewer'},tok=O,ws=W)
ok(call('POST','/api/tokens',{'name':'one too many','role':'viewer'},tok=O,ws=W)[0]==400,'at most 20 tokens per workspace')
# deleting the workspace removes its tokens
call('DELETE','/api/workspaces/'+W,{'confirm':'Acme'},tok=O); db=sqlite3.connect(os.environ['SXDB']); left=db.execute('SELECT COUNT(*) FROM api_tokens WHERE workspace_id=?',(W,)).fetchone()[0]; db.close(); ok(left==0 and call('GET','/api/workflows',tok=VT)[0]==401,'deleting the workspace deletes its tokens')
