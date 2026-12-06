# Two-factor sign-in (authenticator app + recovery codes), replay protection, brute-force limit, sign-out-everywhere.
import json, urllib.request, re, base64, hmac, hashlib, struct, time, os, subprocess
P=3211
def call(m,p,b=None,tok=None,ws=None):
    h={'content-type':'application/json'}
    if tok: h['authorization']='Bearer '+tok
    r=urllib.request.Request(f'http://localhost:{P}'+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers=h)
    try: x=urllib.request.urlopen(r,timeout=30); return x.status,json.loads(x.read() or b'{}')
    except urllib.error.HTTPError as e:
        try: return e.code,json.loads(e.read() or b'{}')
        except Exception: return e.code,{}
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:240]) if (extra!='' and not c) else ''))
def hotp(key,counter): h=hmac.new(key,struct.pack('>Q',counter),hashlib.sha1).digest(); o=h[19]&15; return '%06d'%((struct.unpack('>I',h[o:o+4])[0]&0x7fffffff)%10**6)
def totp(secret,offset=0): key=base64.b32decode(secret+'='*((8-len(secret)%8)%8)); return hotp(key,int(time.time()//30)+offset)
# independent implementations must agree on the RFC 6238 vectors
rfc=b'12345678901234567890'; ok(hotp(rfc,59//30)=='287082' and hotp(rfc,1111111109//30)=='081804','python TOTP matches RFC 6238')
n=subprocess.run(['node','-e',"const t=require('./src/totp');const k=Buffer.from('12345678901234567890');console.log(t.hotp(k,Math.floor(59/30)),t.hotp(k,Math.floor(1111111109/30)),t.hotp(k,Math.floor(20000000000/30)))"],capture_output=True,text=True).stdout.split()
ok(n==['287082','081804','353130'],"the server's TOTP matches the RFC 6238 vectors",n)
A=call('POST','/api/setup',{'name':'Root','email':'root@sentrix.test','password':'rootpassword1'},tok='k')[1]['token']
call('POST','/api/users',{'name':'Nina','email':'nina@shop.com','password':'ninapassword1','role':'editor'},tok=A)
login=lambda pw='ninapassword1':call('POST','/api/login',{'email':'nina@shop.com','password':pw})
N=login()[1]['token']; ok(call('GET','/api/me',tok=N)[1]['twoFactor'] is False,'two-factor starts off')
s,r=call('POST','/api/2fa/setup',tok=N); SEC=r.get('secret'); QR=r.get('qr',''); ok(s==200 and re.fullmatch(r'[A-Z2-7]{32}',SEC) and r['uri'].startswith('otpauth://totp/Sentrix:nina%40shop.com') and SEC in r['uri'],'setup returns a secret and an otpauth link',r)
ok(call('POST','/api/2fa/enable',{'code':'000000'},tok=N)[0]==400,'enabling with a wrong code fails')
s,r=call('POST','/api/2fa/enable',{'code':totp(SEC)},tok=N); RC=r.get('recoveryCodes',[]); ok(s==200 and len(RC)==8 and all(re.fullmatch(r'[0-9a-f]{5}-[0-9a-f]{5}',c) for c in RC) and len(set(RC))==8,'enabling with a right code returns 8 recovery codes',r)
ok(call('GET','/api/me',tok=N)[1]['twoFactor'] is True,'/api/me shows two-factor is on'); ok(call('POST','/api/2fa/setup',tok=N)[0]==409,'cannot start setup again while it is on')
# sign-in now has two steps
ok(login('wrong-password')[0]==401,'a wrong password is still just 401')
s,r=login(); CH=r.get('challenge'); ok(s==200 and r.get('twoFactor') is True and 'token' not in r and CH.startswith('sxc_'),'right password -> a challenge, no session yet',r)
ok(call('POST','/api/login/2fa',{'challenge':CH,'code':'123456'})[0]==401,'wrong code refused')
s,r=call('POST','/api/login/2fa',{'challenge':CH,'code':totp(SEC,1)}); T1=r.get('token'); ok(s==200 and T1 and call('GET','/api/me',tok=T1)[0]==200,'right code (next time step, i.e. clock drift is tolerated) -> session')
ok(call('POST','/api/login/2fa',{'challenge':CH,'code':totp(SEC,1)})[0]==401,'a challenge is single use')
CH2=login()[1]['challenge']; ok(call('POST','/api/login/2fa',{'challenge':CH2,'code':totp(SEC,1)})[0]==401,'the same code cannot be used twice (replay protection)')
# recovery codes
CH3=login()[1]['challenge']; s,r=call('POST','/api/login/2fa',{'challenge':CH3,'code':RC[0]}); T2=r.get('token'); ok(s==200 and T2,'a recovery code signs in')
CH4=login()[1]['challenge']; ok(call('POST','/api/login/2fa',{'challenge':CH4,'code':RC[0]})[0]==401,'...but only once')
CH5=login()[1]['challenge']; s,r=call('POST','/api/login/2fa',{'challenge':CH5,'code':RC[1].upper().replace('-',' ')}); ok(s==200,'recovery codes are accepted in any case and spacing')
# brute force
CH6=login()[1]['challenge']; codes=[call('POST','/api/login/2fa',{'challenge':CH6,'code':'%06d'%i})[0] for i in range(5)]
s,r=call('POST','/api/login/2fa',{'challenge':CH6,'code':RC[2]}); ok(codes==[401]*5 and s==429,'5 wrong codes kill the challenge, even a right code is then refused',(codes,s,r))
# sign out everywhere
SA=call('POST','/api/login/2fa',{'challenge':login()[1]['challenge'],'code':RC[3]})[1]['token']; SB=call('POST','/api/login/2fa',{'challenge':login()[1]['challenge'],'code':RC[4]})[1]['token']
s,r=call('POST','/api/logout-all',tok=SA); NEW=r.get('token'); ok(s==200 and NEW and call('GET','/api/me',tok=NEW)[0]==200 and call('GET','/api/me',tok=SB)[0]==401 and call('GET','/api/me',tok=SA)[0]==401,'sign out everywhere kills every other session and hands out a fresh one')
# who may use the 2FA endpoints
tk=call('POST','/api/tokens',{'name':'bot','role':'editor'},tok=A)[1]['token']; ok(call('POST','/api/2fa/setup',tok=tk)[0]==403 and call('POST','/api/logout-all',tok=tk)[0]==403,'API tokens cannot touch two-factor or sessions')
ok(call('POST','/api/2fa/setup',tok='k')[0]==400,'the platform key has no account to protect')
# an email reset link must not replace the second factor (mail goes to the fake SMTP)
call('POST','/api/forgot',{'email':'nina@shop.com'}); time.sleep(0.8); link=None
for l in reversed(open(os.environ['SX_MAILS']).read().strip().split('\n')):
    m=json.loads(l)
    if m['rcpt']!='nina@shop.com': continue
    head,_,body=m['data'].partition('\n\n')
    if 'base64' in head.lower(): body=base64.b64decode(''.join(body.split())+'===').decode('utf8','replace')
    g=re.search(r'#reset=([A-Za-z0-9_\-]+)',body)
    if g: link=g.group(1); break
s,r=call('POST','/api/reset',{'token':link,'password':'brand-new-pass-1'}); ok(s==200 and r.get('loginRequired') is True and 'token' not in r,'password reset does NOT hand out a session when two-factor is on',r)
s,r=login('brand-new-pass-1'); ok(r.get('twoFactor') is True,'the new password still needs the second step')
# turning it off
CH=r['challenge']; T=call('POST','/api/login/2fa',{'challenge':CH,'code':RC[5]})[1]['token']
ok(call('POST','/api/2fa/disable',{'password':'nope','code':RC[6]},tok=T)[0]==403,'disabling needs the password')
ok(call('POST','/api/2fa/disable',{'password':'brand-new-pass-1','code':'111111'},tok=T)[0]==403,'...and a valid code')
ok(call('POST','/api/2fa/disable',{'password':'brand-new-pass-1','code':RC[6]},tok=T)[0]==200,'password + recovery code turns it off')
s,r=login('brand-new-pass-1'); ok(s==200 and r.get('token') and call('GET','/api/me',tok=r['token'])[1]['twoFactor'] is False,'sign-in is one step again')
s,r=call('POST','/api/2fa/setup',tok=r['token']); ok(s==200 and r['secret']!=SEC,'it can be set up again with a fresh secret')

# ---- require two-factor for everyone in a workspace
import sqlite3, hashlib
call('POST','/api/users',{'name':'Olga','email':'olga@shop.com','password':'olgapassword1','role':'owner'},tok=A); O=call('POST','/api/login',{'email':'olga@shop.com','password':'olgapassword1'})[1]['token']
NN=login('brand-new-pass-1')[1]['token']
ok(call('PUT','/api/security',{'require2fa':True},tok=O)[0]==400,'an owner without two-factor cannot require it (they would lock themselves out)')
ok(call('PUT','/api/security',{'require2fa':True},tok=NN)[0]==403 and call('PUT','/api/security',{'require2fa':'yes'},tok=A)[0]==400,'only owners can change it, and the value is checked')
s,r=call('PUT','/api/security',{'require2fa':True},tok=A); ok(s==200 and r['require2fa'] is True,'a platform admin can turn it on',r)
s,r=call('GET','/api/workflows',tok=NN); ok(s==403 and r.get('code')=='2fa_required' and 'two-factor' in r['error'],'a member without two-factor is stopped, with a clear message and a code',(s,r))
me=call('GET','/api/me',tok=NN); ok(me[0]==200 and me[1]['twoFactorRequired'] is True and me[1]['twoFactor'] is False,'...but can still see /api/me (so the console can explain)')
s,r=call('POST','/api/2fa/setup',tok=NN); SEC2=r['secret']; ok(s==200,'...and can set two-factor up')
call('POST','/api/2fa/enable',{'code':totp(SEC2)},tok=NN); ok(call('GET','/api/workflows',tok=NN)[0]==200,'once two-factor is on, access is back')
ok(call('GET','/api/workflows',tok=tk)[0]==200 and call('GET','/api/workflows',tok=A)[0]==200,'API tokens and platform admins are not affected')
db=sqlite3.connect(os.environ['SXDB']); db.execute("INSERT INTO users (id,email,name,pass,is_admin,created_at,verified) VALUES ('sso1','sso@shop.com','Sso User',NULL,0,'2026-01-01',1)"); db.execute("INSERT INTO memberships VALUES ('sso1','main','editor',0)"); db.execute("INSERT INTO sessions VALUES (?,?,?)",(hashlib.sha256(b'sxs_ssotesttoken1234567890').hexdigest(),'sso1',int(time.time()*1000)+86400000)); db.commit(); db.close()
ok(call('GET','/api/workflows',tok='sxs_ssotesttoken1234567890')[0]==200,'accounts without a password (company login) are exempt: their identity provider handles it')
s,r=call('GET','/api/security',tok=A); ok(s==200 and r['require2fa'] is True and r['members']>=3 and r['withTwoFactor']>=1 and r['withTwoFactor']<r['members'],'owners see how many members have two-factor',r)
ok('security.require2fa' in [e['action'] for e in call('GET','/api/audit?limit=40',tok=A)[1]['entries']],'the change is in the audit log')
call('PUT','/api/security',{'require2fa':False},tok=A); ok(call('GET','/api/workflows',tok=O)[0]==200,'turning it off lifts the restriction')

# the QR code in the setup response scans back to the otpauth link (checked when OpenCV is installed)
try:
    import cv2, numpy as np
    svg=base64.b64decode(QR.split(',',1)[1]).decode(); n=int(re.search(r'viewBox="0 0 (\d+)',svg).group(1)); im=np.full((n*10,n*10),255,np.uint8)
    for x,y in re.findall(r'M(\d+),(\d+)h1v1h-1z',svg): im[int(y)*10:(int(y)+1)*10,int(x)*10:(int(x)+1)*10]=0
    ok(QR.startswith('data:image/svg+xml;base64,') and cv2.QRCodeDetector().detectAndDecode(im)[0].startswith('otpauth://totp/Sentrix:nina%40shop.com?secret='+SEC),'the setup response includes a QR code that scans back to the otpauth link')
except ImportError:
    ok(QR.startswith('data:image/svg+xml;base64,'),'the setup response includes a QR code (not decoded: OpenCV is not installed)')
