# Workspace export and deletion (billing guard), account deletion, request log hygiene.
import json, urllib.request, hmac, hashlib, time, sqlite3, os
P=3181
def call(m,p,b=None,tok=None,ws=None,raw=None,hdr=None):
    h={'content-type':'application/json'}
    if tok: h['authorization']='Bearer '+tok
    if ws: h['x-workspace']=ws
    h.update(hdr or {})
    r=urllib.request.Request(f'http://localhost:{P}'+p,method=m,data=raw if raw is not None else (json.dumps(b).encode() if b is not None else None),headers=h)
    try: x=urllib.request.urlopen(r,timeout=30); return x.status,json.loads(x.read() or b'{}')
    except urllib.error.HTTPError as e:
        try: return e.code,json.loads(e.read() or b'{}')
        except Exception: return e.code,{}
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:240]) if (extra!='' and not c) else ''))
def sign(body,t=None): t=t or int(time.time()); return f't={t},v1='+hmac.new(b'whsec_t',f'{t}.{body}'.encode(),hashlib.sha256).hexdigest()
def stripe(type,obj,created=None): body=json.dumps({'id':'e%d'%time.time_ns(),'type':type,'created':created or int(time.time()),'data':{'object':obj}}); return call('POST','/billing/stripe-webhook',raw=body.encode(),hdr={'stripe-signature':sign(body)})
A=call('POST','/api/setup',{'name':'Root','email':'root@sentrix.test','password':'rootpassword1'},tok='k')[1]['token']
s,w=call('POST','/api/workspaces',{'name':'Acme Corp'},tok=A); W=w['id']
call('POST','/api/users',{'name':'Olga','email':'olga@acme.com','password':'olgapassword1','role':'owner'},tok=A,ws=W); call('POST','/api/users',{'name':'Eddy','email':'eddy@acme.com','password':'eddypassword1','role':'editor'},tok=A,ws=W)
login=lambda e,p:call('POST','/api/login',{'email':e,'password':p})[1].get('token'); O=login('olga@acme.com','olgapassword1'); E=login('eddy@acme.com','eddypassword1')
g=lambda n,extra=None:{'name':n,'graph':{'nodes':[{'id':'h','type':'trigger.webhook','params':{'path':'/p'}},{'id':'m','type':'logic.set','params':{'values':{'x':'1'}}}],'edges':[{'from':'h','to':'m'}]}}
wf=call('POST','/api/workflows',g('Order hook'),tok=O,ws=W)[1]['id']; call('POST',f'/api/workflows/{wf}/activate',{},tok=O,ws=W); call('POST','/api/workflows',g('Second'),tok=O,ws=W)
call('PUT','/api/secrets/KEY1',{'value':'topsecretvalue'},tok=O,ws=W)
db=sqlite3.connect(os.environ['SXDB']); db.execute("INSERT INTO records VALUES (?,?,?,?,?)",(W,'leads','r1','{"name":"Ali"}','2026-01-01')); db.commit(); db.close()
# ---- export
ok(call('GET','/api/export',tok=E,ws=W)[0]==403,'editors cannot export the workspace')
s,x=call('GET','/api/export',tok=O,ws=W); txt=json.dumps(x,ensure_ascii=False)
ok(s==200 and sorted(f['name'] for f in x['workflows'])==['Order hook','Second'] and x['records']['leads'][0]['name']=='Ali' and {m['email'] for m in x['members']}>={'olga@acme.com','eddy@acme.com'},'export has workflows, records and members',x if s!=200 else txt[:200])
ok('topsecretvalue' not in txt and 'secrets' not in x and 'runs' not in x,'export never contains secret values or run history')
# ---- delete workspace
ok(call('DELETE','/api/workspaces/'+W,{'confirm':'Acme Corp'},tok=E)[0]==403,'editors cannot delete a workspace')
ok(call('DELETE','/api/workspaces/'+W,{'confirm':'acme'},tok=O)[0]==400,'deleting needs the exact workspace name')
stripe('checkout.session.completed',{'client_reference_id':W,'customer':'cus_9','subscription':'sub_9','metadata':{'workspace_id':W,'plan':'pro'}})
s,r=call('DELETE','/api/workspaces/'+W,{'confirm':'Acme Corp'},tok=O); ok(s==409 and 'subscription' in r['error'],'an active subscription must be cancelled first',(s,r))
stripe('customer.subscription.deleted',{'id':'sub_9','customer':'cus_9','status':'canceled','metadata':{'workspace_id':W}},int(time.time())+5)
ok(call('POST',f'/hooks/{wf}/p',{})[0]==202,'webhook works before deletion')
s,r=call('DELETE','/api/workspaces/'+W,{'confirm':'Acme Corp'},tok=O); ok(s==200,'owner deletes the workspace after cancelling',r)
ok(call('GET','/api/workflows',tok=O,ws=W)[0]==404,'workspace is gone'); ok(call('POST',f'/hooks/{wf}/p',{})[0]==404,'its webhook URLs are gone')
db=sqlite3.connect(os.environ['SXDB']); left={t:db.execute(f"SELECT COUNT(*) FROM {t} WHERE workspace_id=?",(W,)).fetchone()[0] for t in ['workflows','runs','kv','secrets','records','memberships','billing','usage','workspaces' if False else 'invites']}; left['workspaces']=db.execute('SELECT COUNT(*) FROM workspaces WHERE id=?',(W,)).fetchone()[0]; db.close()
ok(all(v==0 for v in left.values()),'every table is cleaned of that workspace',left)
ok('workspace.deleted' in [e['action'] for e in call('GET','/api/audit?limit=20',tok=A,ws='main')[1]['entries']],'deletion is recorded in the main audit log')
ok(call('DELETE','/api/workspaces/main',{'confirm':'Main'},tok=A)[0]==400,'the main workspace cannot be deleted')
# ---- delete my account
s,w2=call('POST','/api/workspaces',{'name':'Zed Shop'},tok=A); W2=w2['id']; call('POST','/api/users',{'name':'Zed','email':'zed@shop.com','password':'zedpassword1','role':'owner'},tok=A,ws=W2)
aid=call('GET','/api/me',tok=A)[1]['id']; call('DELETE','/api/users/'+aid,tok=A,ws=W2)  # the platform admin who created it is not an owner any more
Z=login('zed@shop.com','zedpassword1'); s,r=call('DELETE','/api/me',{'password':'zedpassword1'},tok=Z); ok(s==400 and 'Zed Shop' in r['error'],'cannot delete the account while sole owner of a workspace',r)
ok(call('DELETE','/api/workspaces/'+W2,{'confirm':'Zed Shop'},tok=Z)[0]==200,'owner deletes their workspace')
ok(call('DELETE','/api/me',{'password':'wrong-password'},tok=Z)[0]==403,'wrong password refused')
ok(call('DELETE','/api/me',{'password':'zedpassword1'},tok=Z)[0]==200 and call('GET','/api/me',tok=Z)[0]==401 and call('POST','/api/login',{'email':'zed@shop.com','password':'zedpassword1'})[0]==401,'account deleted: session and login are dead')
ok(call('DELETE','/api/me',{'password':'rootpassword1'},tok=A)[0]==400,'a platform admin cannot delete themselves by accident')
# ---- request log
call('POST','/hooks/resume/SECRETTOKEN123',{}); call('GET','/health'); call('GET','/api/workflows',tok=A); time.sleep(0.3)
log=open(os.environ['SXLOG']).read(); lines=[json.loads(l) for l in log.splitlines() if l.startswith('{')]
ok(any(l['p']=='/hooks/resume/*' for l in lines) and 'SECRETTOKEN123' not in log,'request log masks resume tokens')
ok(all(l['p']!='/health' for l in lines) and 'Bearer' not in log and A not in log,'health checks and credentials are never logged')
print('   sample log line:',lines[-1])
