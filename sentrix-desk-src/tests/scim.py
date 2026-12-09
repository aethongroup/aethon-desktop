# SCIM 2.0: the identity provider adds, changes, disables and removes people by itself.
import json, urllib.request, urllib.parse, http.client, os, sqlite3, time
P=3251
def call(m,p,b=None,tok=None,ws=None,raw=False,hdr=None):
    h={'content-type':'application/json'}
    if tok: h['authorization']='Bearer '+tok
    if ws: h['x-workspace']=ws
    h.update(hdr or {})
    r=urllib.request.Request(f'http://localhost:{P}'+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers=h)
    try:
        x=urllib.request.urlopen(r,timeout=30); body=x.read()
        return (x.status,dict(x.headers),body.decode()) if raw else (x.status,json.loads(body or b'{}'))
    except urllib.error.HTTPError as e:
        body=e.read()
        if raw: return e.code,dict(e.headers),body.decode()
        try: return e.code,json.loads(body or b'{}')
        except Exception: return e.code,{}
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:260]) if (extra!='' and not c) else ''))
def hop(url):
    u=urllib.parse.urlparse(url); c=http.client.HTTPConnection(u.hostname,u.port or 80); c.request('GET',u.path+('?'+u.query if u.query else '')); r=c.getresponse(); loc=r.getheader('location'); r.read(); return loc
def sso(email):
    base=f'http://localhost:{P}'; loc=hop(f'{base}/auth/org/start?email={urllib.parse.quote(email)}')
    if '/authorize' in (loc or ''): loc=hop(loc); loc=hop(loc if loc.startswith('http') else base+loc)
    return dict(urllib.parse.parse_qsl(urllib.parse.urlparse(loc).fragment))
def idp(**kw): urllib.request.urlopen('http://localhost:4600/test/set?'+urllib.parse.urlencode(kw)).read()
def dns(m): json.dump(m,open(os.environ['SX_DNS_FILE'],'w'))
A=call('POST','/api/setup',{'name':'Root','email':'root@sentrix.test','password':'rootpassword1'},tok='k')[1]['token']
W=call('POST','/api/workspaces',{'name':'Acme Corp'},tok=A)[1]['id']; aid=call('GET','/api/me',tok=A)[1]['id']
call('POST','/api/users',{'name':'Olga Owner','email':'olga@acme-corp.com','password':'olgapassword1','role':'owner'},tok=A,ws=W); call('POST','/api/users',{'name':'Eddy','email':'eddy@acme-corp.com','password':'eddypassword1','role':'editor'},tok=A,ws=W)
call('DELETE','/api/users/'+aid,tok=A,ws=W)  # the platform admin who created it steps out, so SCIM sees only the company's people
login=lambda e,p:call('POST','/api/login',{'email':e,'password':p})[1]['token']; O=login('olga@acme-corp.com','olgapassword1'); E=login('eddy@acme-corp.com','eddypassword1')
ok(call('POST','/api/scim/token',{},tok=O,ws=W)[0]==400,'a SCIM token needs company login with a verified domain first')
cfg={'issuer':'http://localhost:4600','clientId':'org-client','clientSecret':'shh','role':'editor','domains':['acme-corp.com']}
d=call('PUT','/api/sso',cfg,tok=O,ws=W)[1]['sso']['domains'][0]; dns({'_sentrix-verify.acme-corp.com':[d['txtValue']]}); call('POST','/api/sso/verify',{'domain':'acme-corp.com'},tok=O,ws=W)
ok(call('POST','/api/scim/token',{},tok=E,ws=W)[0]==403 and call('GET','/api/scim',tok=E,ws=W)[0]==403,'only owners manage SCIM')
s,r=call('POST','/api/scim/token',{},tok=O,ws=W); TK=r.get('token'); BASE=r.get('baseUrl')
ok(s==201 and TK.startswith('sxm_') and BASE==f'http://localhost:{P}/scim/v2','owner creates the token (shown once) and gets the base URL for the identity provider',r)
g=call('GET','/api/scim',tok=O,ws=W)[1]; ok(g['enabled'] is True and 'token' not in json.dumps(g) and g['domains']==['acme-corp.com'],'status never shows the token')
db=sqlite3.connect(os.environ['SXDB']); stored=str(db.execute('SELECT * FROM scim_tokens').fetchall()); db.close(); ok(TK not in stored,'only a hash of the token is stored')
S=lambda m,p,b=None,tok=TK,**kw: call(m,'/scim/v2'+p,b,tok=tok,**kw)
# --- authentication
s,h,body=S('GET','/Users',tok=None,raw=True); r=json.loads(body); ok(s==401 and r['schemas']==['urn:ietf:params:scim:api:messages:2.0:Error'] and r['status']=='401' and {k.lower():v for k,v in h.items()}.get('content-type','').startswith('application/scim+json'),'no token -> a proper SCIM error, content type application/scim+json',(s,body))
ok(S('GET','/Users',tok='sxm_wrong')[0]==401 and S('GET','/Users',tok=O)[0]==401 and S('GET','/Users',tok='k')[0]==401,'wrong tokens, a user session and the platform key are all refused')
s,r=S('GET','/ServiceProviderConfig'); ok(s==200 and r['patch']['supported'] is True and r['filter']['supported'] is True,'service provider config says what is supported')
# --- create
b={'schemas':['urn:ietf:params:scim:schemas:core:2.0:User'],'userName':'New.Hire@Acme-Corp.com','name':{'givenName':'New','familyName':'Hire'},'emails':[{'value':'new.hire@acme-corp.com','primary':True}],'active':True}
s,h,body=S('POST','/Users',b,raw=True); u=json.loads(body); UID=u.get('id')
ok(s==201 and u['userName']=='new.hire@acme-corp.com' and u['active'] is True and u['name']['givenName']=='New' and {k.lower():v for k,v in h.items()}.get('location','').endswith('/Users/'+UID),'POST creates the user (email lowercased) with a Location header',(s,body))
mem=[x for x in call('GET','/api/users',tok=O,ws=W)[1]['users'] if x['email']=='new.hire@acme-corp.com']; ok(mem and mem[0]['role']=='editor' and mem[0]['name']=='New Hire','the person is a member with the role from the company login settings',mem)
ok(S('POST','/Users',b)[0]==409,'creating the same person again -> 409 uniqueness')
ok(S('POST','/Users',{**b,'userName':'x@other.com'})[0]==400,'an email outside the verified domain -> 400')
# --- read / filter / page
s,r=S('GET','/Users?filter='+urllib.parse.quote('userName eq "new.hire@acme-corp.com"')); ok(s==200 and r['totalResults']==1 and r['Resources'][0]['id']==UID,'filter userName eq')
s,r=S('GET','/Users'); ok(s==200 and r['totalResults']==3 and {x['userName'] for x in r['Resources']}=={'olga@acme-corp.com','eddy@acme-corp.com','new.hire@acme-corp.com'},'list shows the workspace members',(s,r))
s,r=S('GET','/Users?startIndex=2&count=1'); ok(s==200 and r['itemsPerPage']==1 and r['startIndex']==2 and r['totalResults']==3,'paging with startIndex and count')
ok(S('GET','/Users?filter='+urllib.parse.quote('emails co "x"'))[0]==400,'unsupported filters are reported, not ignored')
print('   by-id:',S('GET','/Users/'+UID)[0],S('GET','/Users/nope')[0],S('GET','/Users/'+aid)[0]); ok(S('GET','/Users/'+UID)[0]==200 and S('GET','/Users/nope')[0]==404 and S('GET','/Users/'+aid)[0]==404,'GET by id; unknown people and people of other workspaces are 404')
# --- the new hire signs in through the company, then gets deactivated the way Entra ID does it
idp(email='new.hire@acme-corp.com',verified='1',sub='scim-sub-1'); T=sso('new.hire@acme-corp.com').get('sxtoken'); ok(T and call('GET','/api/me',tok=T)[0]==200,'the provisioned person can sign in with company login')
s,r=S('PATCH','/Users/'+UID,{'schemas':['urn:ietf:params:scim:api:messages:2.0:PatchOp'],'Operations':[{'op':'Replace','path':'active','value':'False'}]}); ok(s==200 and r['active'] is False,'PATCH active "False" (Entra ID style) deactivates')
ok(call('GET','/api/me',tok=T)[0]==401,'their open sessions end immediately')
ok([x['disabled'] for x in call('GET','/api/users',tok=O,ws=W)[1]['users'] if x['email']=='new.hire@acme-corp.com']==[True],'the membership is disabled')
r=sso('new.hire@acme-corp.com'); ok('sxerror' in r,'and company login no longer lets them in',r)
s,r=S('PUT','/Users/'+UID,{'userName':'new.hire@acme-corp.com','active':True,'displayName':'New Hire'}); ok(s==200 and r['active'] is True,'PUT with active true re-enables')
ok(bool(sso('new.hire@acme-corp.com').get('sxtoken')),'...and they can sign in again')
s,r=S('PATCH','/Users/'+UID,{'Operations':[{'op':'replace','value':{'displayName':'Nova Hire','name':{'givenName':'Nova','familyName':'Hire'}}}]}); ok(s==200 and r['name']['givenName']=='Nova' and [x['name'] for x in call('GET','/api/users',tok=O,ws=W)[1]['users'] if x['id']==UID]==['Nova Hire'],'PATCH without a path (value object) changes the name',r)
s,r=S('PATCH','/Users/'+UID,{'Operations':[{'op':'replace','path':'name.givenName','value':'Zed'}]}); ok(r['name']['formatted']=='Zed Hire','PATCH name.givenName changes only that part',r)
# --- owners are protected
OID=[x['id'] for x in call('GET','/api/users',tok=O,ws=W)[1]['users'] if x['email']=='olga@acme-corp.com'][0]
ok(S('PATCH','/Users/'+OID,{'Operations':[{'op':'replace','path':'active','value':False}]})[0]==403 and S('DELETE','/Users/'+OID)[0]==403 and S('PUT','/Users/'+OID,{'active':False})[0]==403,'owners cannot be disabled, changed or deleted through SCIM')
ok(call('GET','/api/workflows',tok=O,ws=W)[0]==200,'(the owner still works)')
# --- delete, and no sign-up through the back door while SCIM manages the people
s,h,body=S('DELETE','/Users/'+UID,raw=True); ok(s==204 and body=='' and S('GET','/Users/'+UID)[0]==404,'DELETE answers 204 and the person is gone')
db=sqlite3.connect(os.environ['SXDB']); n=db.execute("SELECT COUNT(*) FROM users WHERE email='new.hire@acme-corp.com'").fetchone()[0]; db.close(); ok(n==0,'an account that only existed for this company is deleted too')
r=sso('new.hire@acme-corp.com'); ok('sxerror' in r,'with SCIM on, signing in with company login does NOT bring a deleted person back (no just-in-time sign-up)',r)
idp(email='stranger@acme-corp.com',verified='1',sub='scim-sub-9'); ok('sxerror' in sso('stranger@acme-corp.com'),'...nor create someone the identity provider did not provision')
ok(call('PUT','/api/sso',{**cfg,'enforce':'off'},tok=O,ws=W)[0]==200,'(company login settings can still change)')
# --- audit, rotation, turning it off
acts=[(e['action'],e['actor']) for e in call('GET','/api/audit?limit=80',tok=O,ws=W)[1]['entries']]; ok(all(a in [x[0] for x in acts] for a in ['scim.user_created','scim.user_disabled','scim.user_enabled','scim.user_deleted','scim.token_created']) and ('scim.user_created','scim') in acts,'SCIM actions are in the audit log with the actor "scim"',acts[:8])
T2=call('POST','/api/scim/token',{},tok=O,ws=W)[1]['token']; ok(S('GET','/Users')[0]==401 and S('GET','/Users',tok=T2)[0]==200,'creating a new token ends the old one')
ok(call('DELETE','/api/scim',tok=O,ws=W)[0]==200 and S('GET','/Users',tok=T2)[0]==401 and call('GET','/api/scim',tok=O,ws=W)[1]['enabled'] is False,'turning SCIM off revokes the token')
idp(email='late.joiner@acme-corp.com',verified='1',sub='scim-sub-10'); ok(bool(sso('late.joiner@acme-corp.com').get('sxtoken')),'without SCIM, company login signs new colleagues up as before')
# --- deleting the workspace removes the token
T3=call('POST','/api/scim/token',{},tok=O,ws=W)[1]['token']; call('DELETE','/api/workspaces/'+W,{'confirm':'Acme Corp'},tok=O)
db=sqlite3.connect(os.environ['SXDB']); n=db.execute('SELECT COUNT(*) FROM scim_tokens WHERE workspace_id=?',(W,)).fetchone()[0]; db.close(); ok(n==0 and S('GET','/Users',tok=T3)[0]==401,'deleting the workspace deletes its SCIM token')
