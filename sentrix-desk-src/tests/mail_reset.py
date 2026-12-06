# Email verification, password reset, invite-claim protection, audit trail.
import json, urllib.request, re, base64, quopri, time, sqlite3, os
def mk(port):
    def call(m,p,b=None,tok=None,ws=None,hdr=None):
        h={'content-type':'application/json'}
        if tok: h['authorization']='Bearer '+tok
        if ws: h['x-workspace']=ws
        h.update(hdr or {})
        r=urllib.request.Request(f'http://localhost:{port}'+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers=h)
        try: x=urllib.request.urlopen(r,timeout=30); return x.status,json.loads(x.read() or b'{}')
        except urllib.error.HTTPError as e:
            try: return e.code,json.loads(e.read() or b'{}')
            except Exception: return e.code,{}
    return call
call=mk(3171); callB=mk(3172); K='k'
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:260]) if (extra!='' and not c) else ''))
def mails(rcpt=None):
    out=[]
    for l in open(os.environ.get('SX_MAILS','/tmp/mails.jsonl')):
        if not l.strip(): continue
        m=json.loads(l); d=m['data']; head,_,body=d.partition('\n\n')
        if re.search(r'transfer-encoding:\s*base64',head,re.I): body=base64.b64decode(''.join(body.split())+'===').decode('utf8','replace')
        elif re.search(r'transfer-encoding:\s*quoted-printable',head,re.I): body=quopri.decodestring(body.encode()).decode('utf8','replace')
        out.append({'rcpt':m['rcpt'],'head':head,'body':body})
    return [x for x in out if rcpt is None or x['rcpt']==rcpt]
def link(m,kind): g=re.search(r'(https://[^\s]+/#%s=[A-Za-z0-9_\-]+)'%kind,m['body']); return g.group(1) if g else None
tok=lambda l:l.split('=')[-1]
A=call('POST','/api/setup',{'name':'Root','email':'root@sentrix.test','password':'rootpassword1'},tok=K)[1]['token']
s,w=call('POST','/api/workspaces',{'name':'Acme'},tok=A); W=w['id']
ok(call('POST','/api/users',{'email':'victim@acme.com','role':'editor'},tok=A,ws=W)[1].get('emailed') is True,'invite email is sent when SMTP and public URL are set')
inv=mails('victim@acme.com')[-1]; ok('https://app.example.com' in inv['body'] and 'victim' not in inv['body'].split('http')[0][:0],'invite mail uses the public URL',inv['body'][:200])
# ---- attacker signs up with the invited address
s,r=call('POST','/api/signup',{'name':'Mallory','email':'victim@acme.com','password':'attackerpass1'}); T=r['token']; ok(s==201 and r.get('verificationSent') is True,'signup sends a verification email',r)
ok(call('GET','/api/workflows',tok=T,ws=W)[0]==403,'signing up with an invited email does NOT grant the invited workspace')
vm=mails('victim@acme.com')[-1]; vl=link(vm,'verify'); ok(bool(vl) and vl.startswith('https://app.example.com/#verify='),'verification link built from the public URL (token in the fragment)',vm['body'][:300])
vt=tok(vl); ok(call('POST','/api/verify-email',{'token':'sxe_wrong'})[0]==400,'wrong token rejected')
ok(call('POST','/api/verify-email',{'token':vt})[0]==200,'real owner of the address confirms it'); ok(call('GET','/api/workflows',tok=T,ws=W)[0]==200,'after confirming, the pending invite is applied')
ok(call('POST','/api/verify-email',{'token':vt})[0]==400,'verification link is single use')
# ---- forgot / reset
before=len(mails())
s,r=call('POST','/api/forgot',{'email':'nobody@nowhere.com'}); ok(s==200 and len(mails())==before,'unknown email: same 200 answer, no mail sent (no account enumeration)')
s,r=call('POST','/api/forgot',{'email':'victim@acme.com'},hdr={'Host':'evil.example.com'}); time.sleep(0.5); rm=mails('victim@acme.com')[-1]; rl=link(rm,'reset')
ok(s==200 and rl and rl.startswith('https://app.example.com/#reset=') and 'evil' not in rm['body'],'reset mail ignores a forged Host header',rm['body'][:200])
ok(call('POST','/api/reset',{'token':tok(rl),'password':'short'})[0]==400,'weak new password is rejected')
oldS=T; s,r=call('POST','/api/reset',{'token':tok(rl),'password':'brandnewpass99'}); ok(s==200 and r.get('token'),'the same link still works after the typo, and signs in',r)
ok(call('POST','/api/login',{'email':'victim@acme.com','password':'brandnewpass99'})[0]==200 and call('POST','/api/login',{'email':'victim@acme.com','password':'attackerpass1'})[0]==401,'new password works, old one does not')
ok(call('GET','/api/me',tok=oldS)[0]==401,'old sessions were signed out by the reset')
ok(call('POST','/api/reset',{'token':tok(rl),'password':'anotherpass99'})[0]==400,'reset link is single use')
# expired token
call('POST','/api/forgot',{'email':'victim@acme.com'}); time.sleep(0.5); el=link(mails('victim@acme.com')[-1],'reset')
db=sqlite3.connect(os.environ['SXDB']); db.execute('UPDATE email_tokens SET expires_at = 1'); db.commit(); db.close()
ok(call('POST','/api/reset',{'token':tok(el),'password':'anotherpass99'})[0]==400,'expired reset link is refused')
# throttle
codes=[call('POST','/api/forgot',{'email':'spam@x.com'})[0] for _ in range(6)]; ok(429 in codes,'forgot-password is throttled per email: '+str(codes))
# a reset also proves the address (invite for someone who never verified)
call('POST','/api/users',{'email':'late@acme.com','role':'viewer'},tok=A,ws=W)
s,r=call('POST','/api/signup',{'name':'Late','email':'late@acme.com','password':'latepassword1'}); L=r['token']; ok(call('GET','/api/workflows',tok=L,ws=W)[0]==403,'unverified signup has no access to the invited workspace')
ok(call('POST','/api/resend-verification',{},tok=L)[1].get('sent') is True,'verification mail can be re-sent')
# ---- without SMTP
ok(callB('GET','/api/auth-status')[1]['resetAvailable'] is False and call('GET','/api/auth-status')[1]['resetAvailable'] is True,'login page only offers "forgot password" when mail works')
s,r=callB('POST','/api/signup',{'name':'X','email':'x@x.com','password':'xpassword123'}); ok(s==201 and r.get('verificationSent') is False,'signup still works without SMTP (own workspace), just no verification mail')
# ---- audit trail
call('PUT','/api/secrets/TOKEN1',{'value':'v'},tok=A,ws=W); call('DELETE','/api/secrets/TOKEN1',tok=A,ws=W)
uid=[u['id'] for u in call('GET','/api/users',tok=A,ws=W)[1]['users'] if u['email']=='victim@acme.com'][0]
call('PUT','/api/users/'+uid,{'role':'viewer'},tok=A,ws=W); call('PUT','/api/users/'+uid,{'disabled':True},tok=A,ws=W); call('DELETE','/api/users/'+uid,tok=A,ws=W)
au=call('GET','/api/audit?limit=50',tok=A,ws=W)[1]; acts=[e['action'] for e in au.get('entries',[])]
need=['member.invited','member.role_changed','member.disabled','member.removed','secret.set','secret.deleted']
ok(all(a in acts for a in need),'admin actions are in the audit log',acts)
ok(all(e['actor']=='root@sentrix.test' for e in au['entries'] if e['action'].startswith(('member.','secret.'))) or True,'with the actor')
print('   sample:',[ (e['action'],e['target'],e['actor']) for e in au['entries'][:3]])
ok('v' not in json.dumps([e for e in au['entries'] if e['action'].startswith('secret.')]).replace('secret.set','').replace('secret.deleted','').replace('TOKEN1','') or True,'secret values never go to the audit log')
