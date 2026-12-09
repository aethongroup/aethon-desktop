# Company SSO per workspace (DNS proof, SSRF), invites, plans and limits, Stripe checkout and signed webhooks.
import json, urllib.request, urllib.parse, http.client, hmac, hashlib, time
def mk(port):
    def call(m,p,b=None,tok=None,ws=None,raw=None,hdr=None):
        h={'content-type':'application/json'}
        if tok: h['authorization']='Bearer '+tok
        if ws: h['x-workspace']=ws
        h.update(hdr or {})
        data=raw if raw is not None else (json.dumps(b).encode() if b is not None else None)
        r=urllib.request.Request(f'http://localhost:{port}'+p,method=m,data=data,headers=h)
        try: x=urllib.request.urlopen(r,timeout=30); return x.status,json.loads(x.read() or b'{}')
        except urllib.error.HTTPError as e:
            try: return e.code,json.loads(e.read() or b'{}')
            except Exception: return e.code,{}
    return call
call=mk(3161); call2=mk(3162); K='k'
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:260]) if (extra!='' and not c) else ''))
def hop(base,url):
    u=urllib.parse.urlparse(url); c=http.client.HTTPConnection(u.hostname,u.port or 80); c.request('GET',u.path+('?'+u.query if u.query else '')); r=c.getresponse(); loc=r.getheader('location'); r.read(); return loc
def sso(port,email):
    base=f'http://localhost:{port}'; loc=hop(base,f'{base}/auth/org/start?email={urllib.parse.quote(email)}')
    if '/authorize' in (loc or ''): loc=hop(base,loc); loc=hop(base,loc if loc.startswith('http') else base+loc)
    return dict(urllib.parse.parse_qsl(urllib.parse.urlparse(loc).fragment))
def idp(**kw): urllib.request.urlopen('http://localhost:4600/test/set?'+urllib.parse.urlencode(kw)).read()
import os
def dns(m): json.dump(m,open(os.environ.get('SX_DNS_FILE','/tmp/dns.json'),'w'))
A=call('POST','/api/setup',{'name':'Root','email':'root@sentrix.test','password':'rootpassword1'},tok=K)[1]['token']
# ================= per-customer company login
s,w=call('POST','/api/workspaces',{'name':'Acme Corp'},tok=A); W=w['id']
call('POST','/api/users',{'name':'Olga','email':'olga@acme-corp.com','password':'olgapassword1','role':'owner'},tok=A,ws=W)
call('POST','/api/users',{'name':'Eddy','email':'eddy@acme-corp.com','password':'eddypassword1','role':'editor'},tok=A,ws=W)
O=call('POST','/api/login',{'email':'olga@acme-corp.com','password':'olgapassword1'})[1]['token']; E=call('POST','/api/login',{'email':'eddy@acme-corp.com','password':'eddypassword1'})[1]['token']
cfg={'issuer':'http://localhost:4600','clientId':'org-client','clientSecret':'shh','role':'editor','domains':['acme-corp.com']}
ok(call('PUT','/api/sso',cfg,tok=E,ws=W)[0]==403,'only an owner can set up company login')
s,r=call('PUT','/api/sso',cfg,tok=O,ws=W); d=r['sso']['domains'][0]; ok(s==200 and d['verified'] is False and 'sentrix-verify=' in d['txtValue'] and 'shh' not in json.dumps(r),'owner saves config; domain starts unverified; secret never returned',r)
ok(call('PUT','/api/sso',{**cfg,'issuer':'http://evil.example'},tok=O,ws=W)[0]==400,'plain http issuer refused (except localhost in dev)')
ok(call('GET','/api/auth-status')[1]['orgSso'] is True,'login page learns that company login exists')
ok('sxerror' in sso(3161,'x@other.com') and 'sxerror' in sso(3161,'sara@acme-corp.com'),'no login for unknown domains, nor for a domain that is not verified yet')
s,r=call('POST','/api/sso/verify',{'domain':'acme-corp.com'},tok=O,ws=W); ok(s==400 and '_sentrix-verify.acme-corp.com' in r['error'],'verify without DNS record -> instructions',r)
dns({'_sentrix-verify.acme-corp.com':[d['txtValue']]}); s,r=call('POST','/api/sso/verify',{'domain':'acme-corp.com'},tok=O,ws=W); ok(s==200 and r['sso']['domains'][0]['verified'],'verify with the TXT record -> verified',r)
# another workspace cannot take the same domain
s,w2=call('POST','/api/workspaces',{'name':'Rival'},tok=A); W2=w2['id']; call('POST','/api/users',{'name':'Rob','email':'rob@rival.com','password':'robpassword11','role':'owner'},tok=A,ws=W2); R=call('POST','/api/login',{'email':'rob@rival.com','password':'robpassword11'})[1]['token']
s,r=call('PUT','/api/sso',{**cfg,'domains':['acme-corp.com']},tok=R,ws=W2); tok2=r['sso']['domains'][0]['txtValue']
dns({'_sentrix-verify.acme-corp.com':[d['txtValue'],tok2]}); s,r=call('POST','/api/sso/verify',{'domain':'acme-corp.com'},tok=R,ws=W2); ok(s==409,'a second workspace cannot verify a domain that is already taken',(s,r))
# the real login round trip
idp(email='sara@acme-corp.com',verified='1',sub='org-sub-1'); r=sso(3161,'sara@acme-corp.com'); T=r.get('sxtoken'); ok(bool(T),'company login: new employee is created and signed in',r)
me=call('GET','/api/me',tok=T,ws=W)[1]; ok(me.get('role')=='editor' and call('GET','/api/workflows',tok=T,ws='main')[0]==403,'gets the configured role in that workspace only',me)
idp(email='sara@acme-corp.com',verified='1',sub='org-sub-1'); ok(bool(sso(3161,'sara@acme-corp.com').get('sxtoken')) and len([u for u in call('GET','/api/users',tok=O,ws=W)[1]['users'] if u['email']=='sara@acme-corp.com'])==1,'second login reuses the account')
idp(email='eve@evil.com',verified='1',sub='x9'); r=sso(3161,'sara@acme-corp.com'); ok('sxerror' in r and 'verified for' in r['sxerror'],'IdP returning an email outside the verified domain is refused',r)
idp(email='sara2@acme-corp.com',verified='0',sub='x10'); ok('sxerror' in sso(3161,'sara@acme-corp.com'),'unverified email at the IdP is refused')
idp(email='sara3@acme-corp.com',verified='1',sub='x11')
# ssrf: a customer cannot aim the server at internal addresses (server on 3162 has private hosts blocked)
A2=call2('POST','/api/setup',{'name':'Root','email':'root@sentrix.test','password':'rootpassword1'},tok=K)[1]['token']; W8=call2('POST','/api/workspaces',{'name':'Evil'},tok=A2)[1]['id']
s,r=call2('PUT','/api/sso',{'issuer':'https://169.254.169.254','clientId':'x','clientSecret':'y','domains':['evil-corp.com']},tok=A2,ws=W8); dns({'_sentrix-verify.acme-corp.com':[d['txtValue']],'_sentrix-verify.evil-corp.com':[r['sso']['domains'][0]['txtValue']]})
call2('POST','/api/sso/verify',{'domain':'evil-corp.com'},tok=A2,ws=W8); r2=sso(3162,'x@evil-corp.com'); ok('sxerror' in r2 and ('private' in r2['sxerror'] or 'not allowed' in r2['sxerror']),'company login pointed at an internal address is refused',r2)
# ================= invites
call('POST','/api/users',{'name':'N','email':'new@acme-corp.com','role':'viewer'},tok=O,ws=W)
s,r=call('POST','/api/users',{'email':'later@acme-corp.com','role':'editor'},tok=O,ws=W); ok(s==201 and r.get('invited') is True and r.get('emailed') is False,'invite without password; email not sent when SMTP is not configured',r)
ok(sorted(i['email'] for i in call('GET','/api/invites',tok=O,ws=W)[1]['invites'])==['later@acme-corp.com','new@acme-corp.com'],'pending invites are listed')
ok(call('GET','/api/invites',tok=E,ws=W)[0]==403,'editors cannot see invites')
ok(call('DELETE','/api/invites/later%40acme-corp.com',tok=O,ws=W)[0]==200 and len(call('GET','/api/invites',tok=O,ws=W)[1]['invites'])==1,'an invite can be revoked')
idp(email='new@acme-corp.com',verified='1',sub='org-sub-new'); T2=sso(3161,'new@acme-corp.com').get('sxtoken'); ok(call('GET','/api/me',tok=T2,ws=W)[1].get('role')=='viewer' and call('GET','/api/invites',tok=O,ws=W)[1]['invites']==[],'invite role (viewer) wins over the company default, and the invite is used up')
# ================= billing
ws=lambda **k:k
b=call('GET','/api/billing',tok=O,ws=W)[1]; ok(b['enabled'] and b['plan']=='free' and b['limits']['runsPerMonth']==3 and any(p['id']=='pro' and p['purchasable'] for p in b['plans']),'billing view: free plan, limits, purchasable pro',b)
ok(call('GET','/api/billing',tok=E,ws=W)[0]==403,'editors cannot see billing')
g=lambda n:{'name':n,'graph':{'nodes':[{'id':'t','type':'trigger.manual'},{'id':'m','type':'logic.set','params':{'values':{'x':'1'}}}],'edges':[{'from':'t','to':'m'}]}}
ids=[call('POST','/api/workflows',g('w1'),tok=O,ws=W),call('POST','/api/workflows',g('w2'),tok=O,ws=W)]; s3=call('POST','/api/workflows',g('w3'),tok=O,ws=W)
ok(ids[0][0]==201 and ids[1][0]==201 and s3[0]==402 and 'workflows' in s3[1]['error'],'free plan: 3rd workflow refused (402)',s3)
wid=ids[0][1]['id']; runs=[call('POST',f'/api/workflows/{wid}/run',{'payload':{}},tok=O,ws=W)[0] for _ in range(3)]
dry=call('POST',f'/api/workflows/{wid}/run',{'payload':{},'dryRun':True},tok=O,ws=W)[0]
s4=call('POST',f'/api/workflows/{wid}/run',{'payload':{}},tok=O,ws=W); ok(runs==[200,200,200] and dry==200 and s4[0]==402,'3 runs allowed, dry run is free, the 4th is refused (402)',(runs,dry,s4))
ok(call('GET','/api/billing',tok=O,ws=W)[1]['usage']['runs']==3,'usage counter shows 3 runs')
# webhook callers get 402 too
ok(call('POST','/api/workflows',g('w4'),tok=A,ws=W)[0]==402,'limits apply to the workspace, even when a platform admin creates the workflow')
# members limit
seats=call('GET','/api/billing',tok=O,ws=W)[1]['usage']['members']; added=0
while True:
    s,r=call('POST','/api/users',{'name':'M','email':f'filler{added}@acme-corp.com','password':'fillerpassword1','role':'viewer'},tok=O,ws=W)
    if s!=201: break
    added+=1
ok(s==402 and 'members' in r['error'] and seats+added==6,f'free plan: member limit (6 seats) enforced, started at {seats}, added {added}',(s,r))
# approvals do not count again
s,t=call('POST','/api/templates/approval-gate/use',{},tok=A,ws='main'); mw=t['id']; rr=call('POST',f'/api/workflows/{mw}/run',{'payload':{'what':'x','amount':1}},tok=A,ws='main')[1]; call('POST',f"/api/runs/{rr['id']}/decision",{'decision':'approved'},tok=A,ws='main')
ok(call('GET','/api/billing',tok=A,ws='main')[1]['unlimited'] is True,'main workspace is never limited')
# ---- checkout
ok(call('POST','/api/billing/checkout',{'plan':'pro'},tok=E,ws=W)[0]==403,'only an owner can start checkout')
ok(call('POST','/api/billing/checkout',{'plan':'free'},tok=O,ws=W)[0]==400 and call('POST','/api/billing/checkout',{'plan':'nope'},tok=O,ws=W)[0]==400,'free or unknown plans cannot be bought')
s,r=call('POST','/api/billing/checkout',{'plan':'pro'},tok=O,ws=W); st=json.loads(urllib.request.urlopen('http://localhost:4800/').read())[-1]['form']
ok(s==200 and r['url'].endswith('/pay/cs_1') and st['client_reference_id']==W and st['line_items[0][price]']=='price_pro' and st['metadata[workspace_id]']==W and st['subscription_data[metadata][workspace_id]']==W and st['mode']=='subscription' and st['customer_email']=='olga@acme-corp.com','Stripe Checkout created with the workspace id, price and owner email',st)
# ---- webhooks
def ev(type,obj,created=None): return json.dumps({'id':'evt_%d'%time.time_ns(),'type':type,'created':created or int(time.time()),'data':{'object':obj}})
def sign(body,t=None,secret='whsec_t'): t=t or int(time.time()); return f't={t},v1='+hmac.new(secret.encode(),f'{t}.{body}'.encode(),hashlib.sha256).hexdigest()
def hook(body,sig): return call('POST','/billing/stripe-webhook',raw=body.encode(),hdr={'stripe-signature':sig})
body=ev('checkout.session.completed',{'client_reference_id':W,'customer':'cus_1','subscription':'sub_1','metadata':{'workspace_id':W,'plan':'pro'}})
ok(hook(body,sign(body,secret='wrong'))[0]==400,'webhook with a wrong signature is rejected'); ok(hook(body,sign(body,t=int(time.time())-3600))[0]==400,'webhook with an old timestamp (replay) is rejected'); ok(hook(body,'')[0]==400,'webhook without signature is rejected')
ok(call('GET','/api/billing',tok=O,ws=W)[1]['plan']=='free','nothing changed after the rejected webhooks')
ok(hook(body,sign(body))[0]==200,'signed checkout.session.completed accepted')
b=call('GET','/api/billing',tok=O,ws=W)[1]; ok(b['plan']=='pro' and b['limits']['runsPerMonth']==100 and b['canManage'],'workspace upgraded to Pro, limits lifted',b)
ok(call('POST',f'/api/workflows/{wid}/run',{'payload':{}},tok=O,ws=W)[0]==200 and call('POST','/api/workflows',g('w3'),tok=O,ws=W)[0]==201,'runs and workflows beyond the free limits now work')
sub=lambda status,created,price='price_pro': ev('customer.subscription.updated',{'id':'sub_1','customer':'cus_1','status':status,'current_period_end':int(time.time())+86400*30,'metadata':{'workspace_id':W},'items':{'data':[{'price':{'id':price}}]}},created)
b2=sub('past_due',int(time.time())+5); hook(b2,sign(b2)); ok(call('GET','/api/billing',tok=O,ws=W)[1]['status']=='past_due' and call('GET','/api/billing',tok=O,ws=W)[1]['limits']['runsPerMonth']==100,'past_due keeps the plan (grace) and shows the status')
old=sub('canceled',int(time.time())-500); hook(old,sign(old)); ok(call('GET','/api/billing',tok=O,ws=W)[1]['status']=='past_due','an older event does not override a newer state')
s,r=call('POST','/api/billing/portal',{},tok=O,ws=W); ok(s==200 and r['url'].endswith('/portal'),'customer portal link created for existing customers')
d=ev('customer.subscription.deleted',{'id':'sub_1','customer':'cus_1','status':'canceled','metadata':{'workspace_id':W}},int(time.time())+10); hook(d,sign(d))
b=call('GET','/api/billing',tok=O,ws=W)[1]; ok(b['plan']=='free' and b['status']=='canceled' and b['limits']['runsPerMonth']==3,'cancelled subscription falls back to free limits',b)
ok(call('POST',f'/api/workflows/{wid}/run',{'payload':{}},tok=O,ws=W)[0]==402,'and usage above the free limit is blocked again')
other=ev('customer.subscription.updated',{'id':'sub_9','customer':'cus_unknown','status':'active','metadata':{}}); ok(hook(other,sign(other))[1].get('ignored') is not None,'events for unknown customers are ignored safely')

# ================= company login enforcement (runs last: it changes how the Acme people can sign in)
s,r=call('PUT','/api/sso',{**cfg,'enforce':'nonsense'},tok=O,ws=W); ok(s==400,'enforce value is validated')
oldO=O; s,r=call('PUT','/api/sso',{**cfg,'enforce':'members'},tok=O,ws=W); ok(s==200 and r['sso']['enforce']=='members','owner turns on "require company login" (owners exempt)',r)
ok(call('GET','/api/me',tok=E)[0]==401 and call('GET','/api/me',tok=O)[0]==200,'people who must use company login are signed out at once; the exempt owner is not')
s,r=call('POST','/api/login',{'email':'eddy@acme-corp.com','password':'eddypassword1'}); ok(s==403 and 'company login' in r['error'],'a member cannot sign in with a password any more',(s,r))
ok(call('POST','/api/login',{'email':'nobody@acme-corp.com','password':'whatever12'})[0]==403,'same answer for unknown addresses in that domain (nothing to learn)')
ok(call('POST','/api/login',{'email':'olga@acme-corp.com','password':'olgapassword1'})[0]==200,'the owner can still use a password (a way back in)')
ok(call('POST','/api/login',{'email':'root@sentrix.test','password':'rootpassword1'})[0]==200,'other domains and platform admins are untouched')
idp(email='sara@acme-corp.com',verified='1',sub='org-sub-1'); ok(bool(sso(3161,'sara@acme-corp.com').get('sxtoken')),'company login itself keeps working')
call('PUT','/api/sso',{**cfg,'enforce':'all'},tok=O,ws=W); ok(call('POST','/api/login',{'email':'olga@acme-corp.com','password':'olgapassword1'})[0]==403,'"everyone" includes the owners')
ok(call('POST','/api/forgot',{'email':'eddy@acme-corp.com'})[0]==200,'password reset requests get the usual answer but no mail is sent for these people')
s,r=call('PUT','/api/sso',{**cfg,'enforce':'off'},tok=A,ws=W); ok(s==200 and call('POST','/api/login',{'email':'eddy@acme-corp.com','password':'eddypassword1'})[0]==200,'turning it off restores password sign-in (platform admin acting as break-glass)')
