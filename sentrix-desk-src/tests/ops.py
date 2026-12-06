# Updates and operations: schema migrations (with backup and downgrade guard), version + changelog, update check, feedback,
# feature kill switches, and alerts to the operator.
import json, urllib.request, os, sqlite3, subprocess, time, glob, shutil, tempfile, sys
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
call=mk(3231); callO=mk(3232); mock=mk(4900)
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:260]) if (extra!='' and not c) else ''))
VERSION=json.load(open('package.json'))['version']; LATEST=4
alerts=lambda: mock('GET','/alerts')[1]
def wait(f,secs=8):
    end=time.time()+secs
    while time.time()<end:
        if f(): return True
        time.sleep(0.2)
    return False
# ---------------- version + changelog
ok(call('GET','/api/version')[0]==401,'version needs a login (no free information for strangers)')
s,r=call('GET','/api/version',tok='k'); ok(s==200 and r['version']==VERSION and r['schema']==LATEST,'version and schema version',r)
s,r=call('GET','/api/changelog',tok='k'); e=r['entries']; ok(s==200 and e[0]['version']==VERSION and e[0]['items'] and all({'en','ar'}<=set(i) for i in e[0]['items']) and len(e)>=5,'changelog is served, newest first, English and Arabic',r)
# ---------------- update check
mock('GET','/release/set?tag=v9.9.9')
A=call('POST','/api/setup',{'name':'Root','email':'root@sentrix.test','password':'rootpassword1'},tok='k')[1]['token']
s,r=call('GET','/api/platform/update?refresh=1',tok=A); ok(s==200 and r['updateAvailable'] is True and r['latest']=='9.9.9' and r['current']==VERSION and r['url'] and 'Big new things' in r['notes'],'platform admin is told a newer release exists',r)
mock('GET','/release/set?tag=v'+VERSION); s,r=call('GET','/api/platform/update?refresh=1',tok=A); ok(r['updateAvailable'] is False,'same version -> no update')
mock('GET','/release/set?tag=v9.9.9'); ok(call('GET','/api/platform/update',tok=A)[1]['updateAvailable'] is False,'the answer is cached (the feed is not hit on every page view)')
ok(call('GET','/api/platform/update?refresh=1',tok=A)[1]['updateAvailable'] is True,'?refresh=1 asks again')
mock('GET','/release/set?tag=v9.9.9&fail=1'); s,r=call('GET','/api/platform/update?refresh=1',tok=A); ok(s==200 and 'error' in r and call('GET','/health')[0]==200,'a broken feed is reported, nothing crashes',r)
mock('GET','/release/set?tag=v9.9.9')
call('POST','/api/users',{'name':'Uma','email':'uma@x.com','password':'umapassword1','role':'editor'},tok=A); U=call('POST','/api/login',{'email':'uma@x.com','password':'umapassword1'})[1]['token']
ok(call('GET','/api/platform/update',tok=U)[0]==403,'only platform admins can see update information')
# ---------------- alerts to the operator
ok(wait(lambda: any('[box-a]' in a['text'] and 'started v'+VERSION in a['text'] for a in alerts())),'the operator gets a "started" message with the version',alerts())
# ---------------- feedback
fb=lambda tok,b: call('POST','/api/feedback',b,tok=tok)
ok(fb(U,{'kind':'idea','message':'Please add dark mode'})[0]==201,'a user sends feedback')
ok(fb(U,{'kind':'idea','message':'no'})[0]==400 and fb(U,{'kind':'nonsense','message':'a fine message'})[0]==400 and fb(U,{'message':'x'*2100})[0]==400,'feedback is validated')
ok(wait(lambda: any('feedback (idea) from uma@x.com' in a['text'] and 'dark mode' in a['text'] for a in alerts())),'the operator is alerted about new feedback')
codes=[fb(U,{'kind':'bug','message':'something is broken '+str(i)})[0] for i in range(12)]; ok(429 in codes,'feedback is rate limited per user: '+str(codes[-3:]))
s,r=call('GET','/api/platform/feedback',tok=A); items=r.get('feedback',[]); ok(s==200 and any(i['message']=='Please add dark mode' and i['email']=='uma@x.com' and i['status']=='new' for i in items),'platform admin reads all feedback')
fid=[i['id'] for i in items if i['message']=='Please add dark mode'][0]; ok(call('POST',f'/api/platform/feedback/{fid}',{'status':'done'},tok=A)[0]==200 and [i['status'] for i in call('GET','/api/platform/feedback',tok=A)[1]['feedback'] if i['id']==fid]==['done'],'and marks it done')
ok(call('POST','/api/platform/feedback/999999',{'status':'done'},tok=A)[0]==404 and call('POST',f'/api/platform/feedback/{fid}',{'status':'weird'},tok=A)[0]==400,'unknown id -> 404, bad status -> 400')
ok(call('GET','/api/platform/feedback',tok=U)[0]==403,'regular users cannot read other people\'s feedback')
tk=call('POST','/api/tokens',{'name':'bot','role':'editor'},tok=A)[1]['token']; ok(fb(tk,{'message':'from a token'})[0]==403,'API tokens cannot send feedback')
# ---------------- feature kill switches (this server runs with SENTRIX_FEATURES_OFF=generate,agent)
call('PUT','/api/secrets/ANTHROPIC_KEY',{'value':'sk-x'},tok=A)
s,r=call('POST','/api/workflows/generate',{'prompt':'when a form arrives, tell the team'},tok=A); ok(s==503 and 'switched off' in r['error'],'"Create with AI" can be switched off for the whole server',(s,r))
w=call('POST','/api/workflows',{'name':'agent wf','graph':{'nodes':[{'id':'t','type':'trigger.manual'},{'id':'a','type':'ai.agent','params':{'provider':'anthropic','apiKey':'x','prompt':'hello'}}],'edges':[{'from':'t','to':'a'}]}},tok=A)[1]['id']
r=call('POST',f'/api/workflows/{w}/run',{'payload':{}},tok=A)[1]; ok(r['status']=='failed' and 'switched off' in json.dumps(r),'AI agents stop at the kill switch before calling any model',r.get('error'))
ok(call('GET','/api/platform',tok=A)[1]['featuresOff']==['generate','agent'] and call('GET','/api/platform',tok=A)[1]['version']==VERSION,'the platform overview shows the switches and the version')
# ---------------- migrations: an old database (before numbered migrations) is upgraded when the new program starts
old=os.environ['SXOLD']; bdir=os.path.join(os.path.dirname(old),'backups')
s,r=callO('GET','/api/version',tok='k'); ok(s==200 and r['schema']==LATEST,'old database was brought to the current schema on start',r)
bk=sorted(glob.glob(os.path.join(bdir,'pre-migrate-v0-to-v%d-*.db'%LATEST))); ok(len(bk)==1,'a backup was taken BEFORE changing anything',bk)
db=sqlite3.connect(bk[0]); cols=[c[1] for c in db.execute('PRAGMA table_info(users)')]; n=db.execute('SELECT COUNT(*) FROM users').fetchone()[0]; db.close(); ok('verified' not in cols and 'totp_enabled' not in cols and n==1,'the backup is the old shape with the data intact',cols)
db=sqlite3.connect(old); cols=[c[1] for c in db.execute('PRAGMA table_info(users)')]; v=db.execute('SELECT version FROM schema_meta').fetchone()[0]; sc=[c[1] for c in db.execute('PRAGMA table_info(sso_configs)')]; db.close()
ok({'verified','totp_secret','totp_pending','totp_enabled','totp_last'}<=set(cols) and 'enforce' in sc and v==LATEST,'new columns are there and the version is recorded',cols)
s,r=callO('POST','/api/login',{'email':'old@user.com','password':'oldpassword1'}); ok(s==200 and r.get('token') and callO('GET','/api/me',tok=r['token'])[1]['role']=='owner','the old user still signs in with the old password and keeps their role',(s,r))
ok(wait(lambda: any('[box-old]' in a['text'] and 'upgraded from schema 0 to %d'%LATEST in a['text'] for a in alerts())),'the operator is told about the upgrade and where the backup is')
# starting again changes nothing and makes no new backup
p=subprocess.Popen(['node','--disable-warning=ExperimentalWarning','server.js'],env={**os.environ,'PORT':'3233','SENTRIX_DB':old,'SENTRIX_API_KEY':'k'},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
up=wait(lambda: mk(3233)('GET','/health')[0]==200 if True else False,12) if False else None
def alive():
    try: return urllib.request.urlopen('http://localhost:3233/health',timeout=1).status==200
    except Exception: return False
up=wait(alive,12); p.terminate(); p.wait(5)
ok(up and len(glob.glob(os.path.join(bdir,'pre-migrate-*.db')))==1,'a second start is a no-op: no second backup')
# a database from a NEWER version is refused (so a bad update can be rolled back from the backup instead of corrupting data)
tmp=tempfile.mkdtemp(); newer=os.path.join(tmp,'newer.db'); src=sqlite3.connect(old); dst=sqlite3.connect(newer); src.backup(dst); src.close(); db=dst; db.execute('UPDATE schema_meta SET version = 99'); db.commit(); db.close()
r=subprocess.run(['node','--disable-warning=ExperimentalWarning','server.js'],env={**os.environ,'PORT':'3234','SENTRIX_DB':newer,'SENTRIX_API_KEY':'k','SENTRIX_ALERT_WEBHOOK':'http://127.0.0.1:4900/alert','SENTRIX_INSTANCE_NAME':'box-newer'},capture_output=True,text=True,timeout=30)
ok(r.returncode==1 and 'newer version' in r.stderr and 'Update the program' in r.stderr,'a database from a newer version is refused with a clear message',(r.returncode,r.stderr[-200:]))
ok(any('[box-newer]' in a['text'] and 'FATAL' in a['text'] for a in alerts()),'...and the operator is alerted')
ok(not os.path.exists(os.path.join(tmp,'backups')) or not glob.glob(os.path.join(tmp,'backups','*')),'refusing does not touch the data')
# a failing step is rolled back and the error names the backup
t2=os.path.join(tmp,'fail.db')
js="""const {DatabaseSync}=require('node:sqlite');const m=require('./src/migrate');const db=new DatabaseSync(process.argv[1]);
db.exec("CREATE TABLE workspaces(id TEXT);CREATE TABLE users(id TEXT, email TEXT);CREATE TABLE workflows(id TEXT);CREATE TABLE sso_configs(workspace_id TEXT);INSERT INTO users VALUES('a','a@x.com')");
m.MIGRATIONS.push({v:99,name:'boom',up(d){d.exec('CREATE TABLE half_done(a)');throw new Error('kaboom')}});
let msg='';try{m.migrate(db,{dbFile:process.argv[1]})}catch(e){msg=e.message}
const v=db.prepare('SELECT version FROM schema_meta').get().version, has=db.prepare("SELECT name FROM sqlite_master WHERE name='half_done'").get();
console.log(JSON.stringify({msg,v,half:!!has}))"""
o=json.loads(subprocess.run(['node','--disable-warning=ExperimentalWarning','-e',js,t2],capture_output=True,text=True).stdout)
ok('migration 99 (boom) failed: kaboom' in o['msg'] and 'backup' in o['msg'] and o['v']==LATEST and o['half'] is False and glob.glob(os.path.join(tmp,'backups','pre-migrate-*')),'a failing step is rolled back completely, version unchanged, error names the backup',o)
shutil.rmtree(tmp,ignore_errors=True)

# ---------------- announcement banner + public status
status=lambda: json.loads(urllib.request.urlopen('http://localhost:3231/status').read())
ok(status()['ok'] is True and status()['announcement'] is None,'/status is public and there is no banner by default')
ok(call('PUT','/api/platform/announcement',{'message':'x'},tok=U)[0]==403,'only platform admins can set the banner')
s,r=call('PUT','/api/platform/announcement',{'message':'Maintenance tonight at 04:30','level':'warning'},tok=A); a=status()['announcement']
ok(s==200 and a['message']=='Maintenance tonight at 04:30' and a['level']=='warning','a banner is set and everyone can read it (even before login)',(s,r))
ok(call('PUT','/api/platform/announcement',{'message':'x'*301},tok=A)[0]==400 and call('PUT','/api/platform/announcement',{'message':'ok','level':'red'},tok=A)[0]==400 and call('PUT','/api/platform/announcement',{'message':'ok','until':'2020-01-01T00:00:00Z'},tok=A)[0]==400 and call('PUT','/api/platform/announcement',{'message':'ok','until':'2099-01-01T00:00:00Z'},tok=A)[0]==400,'banner input is validated (length, level, until)')
import datetime
soon=(datetime.datetime.utcnow()+datetime.timedelta(seconds=2)).strftime('%Y-%m-%dT%H:%M:%S.000Z'); call('PUT','/api/platform/announcement',{'message':'Short notice','until':soon},tok=A)
ok(status()['announcement'] and wait(lambda: status()['announcement'] is None,6),'a banner with an end time disappears by itself')
call('PUT','/api/platform/announcement',{'message':'Another one'},tok=A); call('PUT','/api/platform/announcement',{'message':''},tok=A); ok(status()['announcement'] is None,'an empty message clears it')
ok('platform.announcement' in [e['action'] for e in call('GET','/api/audit?limit=60',tok=A)[1]['entries']],'banner changes are in the audit log')
# ---------------- metrics (Prometheus)
def metrics(tok=None,port=3231):
    r=urllib.request.Request(f'http://localhost:{port}/metrics',headers={'authorization':'Bearer '+tok} if tok else {})
    try: x=urllib.request.urlopen(r); return x.status,x.read().decode()
    except urllib.error.HTTPError as e: return e.code,e.read().decode()
ok(metrics()[0]==401 and metrics('wrong')[0]==401,'metrics need the token')
s,m=metrics('metrics-secret'); ok(s==200 and f'sentrix_info{{version="{VERSION}",schema="{LATEST}"}} 1' in m and 'sentrix_workspaces ' in m and 'sentrix_users ' in m and '# TYPE sentrix_http_requests_total counter' in m and 'sentrix_uptime_seconds' in m,'metrics are in the Prometheus text format and include the version',m[:200])
n2=lambda txt: int([l for l in txt.splitlines() if l.startswith('sentrix_http_requests_total{class="2xx"}')][0].split()[-1])
b4=n2(m); [call('GET','/api/version',tok='k') for _ in range(5)]; ok(n2(metrics('metrics-secret')[1])>=b4+5,'the request counter goes up')
ok(metrics('x',3232)[0]==404,'without SENTRIX_METRICS_TOKEN the endpoint does not exist')
# ---------------- a scheduled run that cannot start is shown in the audit log, once a day per reason
js="""const {Scheduler}=require('./src/scheduler');const audits=[];
const eng={store:{data:{workflows:{w1:{id:'w1',name:'Nightly',active:true,versions:[{graph:{nodes:[{id:'c',type:'trigger.cron',params:{cron:'* * * * *'}}]}}]}}}},startRun(){throw new Error('plan limit reached: 3 of 3 runs')},audit:(...a)=>audits.push(a)};
const s=new Scheduler(eng);s.tick(new Date('2026-12-01T10:00:00Z'));s.tick(new Date('2026-12-01T10:01:00Z'));console.log(JSON.stringify(audits))"""
au=json.loads(subprocess.run(['node','-e',js],capture_output=True,text=True).stdout)
ok(len(au)==1 and au[0][0]=='cron.skipped' and au[0][1]=='Nightly' and 'plan limit' in au[0][2]['reason'] and au[0][3]=='scheduler','a cron run blocked by a plan limit is recorded once (not every minute)',au)
