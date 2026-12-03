import subprocess,json,sys,time,os
os.makedirs('ev/lang',exist_ok=True)
def cdp(js):
    r=subprocess.run(['python3','cdp.py',js],capture_output=True,text=True);return (r.stdout or '').strip().splitlines()[-1] if r.stdout.strip() else ''
def h(s):
    x=7
    for c in s[:1500]: x=(x*31+ord(c))&0xffffffff
    return x
codes=json.loads(cdp("JSON.stringify((window.EONLANGS||[]).map(function(x){return x[0]}))"))
print('languages',len(codes))
cdp("localStorage.setItem('eon_lang','en');location.reload();'ok'");time.sleep(5)
en=cdp("document.body.innerText.length+'|'+document.body.innerText.slice(0,1500)")
RTL='ar he fa ur ps sd yi ug dv'.split()
rows=[];bad=0
for c in codes:
    cdp("localStorage.setItem('eon_lang','%s');location.reload();'ok'"%c);time.sleep(4)
    r=cdp("JSON.stringify({d:document.documentElement.dir,t:document.body.innerText.length+'|'+document.body.innerText.slice(0,1500),ov:document.documentElement.scrollWidth>innerWidth+2,s:localStorage.getItem('eon_lang')})")
    try: j=json.loads(r)
    except Exception: j={'d':'?','t':'','ov':True,'s':None}
    cdp("[...document.querySelectorAll('body>div')].filter(e=>{const s=getComputedStyle(e);return s.position==='fixed'&&+s.zIndex>2147480000}).forEach(e=>e.remove());'ok'");time.sleep(0.3)
    subprocess.run('adb exec-out screencap -p > ev/lang/%s.png'%c,shell=True)
    same=(c!='en' and j['t']==en); rtlok=((c in RTL)==(j['d']=='rtl'))
    ok=(not same) and rtlok and (not j['ov']) and j['s']==c and len(j['t'])>40
    if not ok: bad+=1
    rows.append('%s | %s | dir=%s | sameAsEnglish=%s | overflow=%s'%('PASS' if ok else 'FAIL',c,j['d'],same,j['ov']))
open('ev/lang/table.txt','w').write('\n'.join(rows))
print('\n'.join(rows)[-1500:]);print('LANGS',len(codes),'FAILED',bad)
cdp("localStorage.setItem('eon_lang','en');location.reload();'ok'");time.sleep(5)
sys.exit(1 if bad else 0)
