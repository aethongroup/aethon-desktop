import json,hashlib,base64,re,os
BASE='/tmp/sentrix-live-worker.mjs'; SRC='/home/sandbox/work/desk/sentrix-desk-src'
s=open(BASE,encoding='utf-8').read(); orig=s
def lit_bounds(s,pos):
    st=s.rfind('`',0,pos); i=st+1; depth=0
    while i<len(s):
        c=s[i]
        if c=='\\': i+=2; continue
        if c=='`' and depth==0: return st,i
        if c=='$' and i+1<len(s) and s[i+1]=='{': depth+=1; i+=2; continue
        if c=='}' and depth>0: depth-=1; i+=1; continue
        i+=1
    raise SystemExit('unterminated')
def esc(t): return t.replace('\\','\\\\').replace('`','\\`').replace('${','\\${').replace('</script>','<\\/script>')
def unesc(t):
    out=[];i=0
    while i<len(t):
        if t[i]=='\\' and i+1<len(t): out.append(t[i+1]); i+=2
        else: out.append(t[i]); i+=1
    return ''.join(out)
JS_TYPES=('','text/javascript','application/javascript','module')
def inline_hashes(html):
    hs=[]
    for m in re.finditer(r'<script\b([^>]*)>(.*?)</script>', html, re.S|re.I):
        attrs,body=m.group(1),m.group(2)
        if re.search(r'\bsrc\s*=',attrs,re.I): continue
        tm=re.search(r'\btype\s*=\s*["\']([^"\']+)["\']',attrs,re.I)
        if tm and tm.group(1).lower() not in JS_TYPES: continue
        hs.append('sha256-'+base64.b64encode(hashlib.sha256(body.encode()).digest()).decode())
    return hs
import subprocess
def gitshow(rel):
    return subprocess.run(['git','-C','/home/sandbox/work/desk','show','6082d79:sentrix-desk-src/'+rel],capture_output=True,text=True,check=True).stdout
html=gitshow('public/index.html')
packs={loc: json.loads(gitshow('public/i18n/'+loc+'.json')) for loc in ('de','fa','ug')}
blob=json.dumps(packs,ensure_ascii=False,separators=(',',':'))
data='<script type="application/json" id="sx-packs">'+blob+'</script>'
old_fetch="""   const r=await fetch('i18n/'+TL+'.json',{cache:'no-cache'});
   if(!r.ok)throw new Error('HTTP '+r.status);
   const j=await r.json();P=j.strings||{};"""
new_fetch="""   const pk=document.getElementById('sx-packs');
   const j=pk?JSON.parse(pk.textContent)[TL]:null;
   if(!j)throw new Error('this build has no '+TL+' pack');
   P=j.strings||{};"""
assert old_fetch in html
html2=html.replace(old_fetch,new_fetch,1).replace('</body>',data+'</body>',1)
assert 'translate.google.com' not in html2
A,B=lit_bounds(s, s.lower().find('<!doctype html>'))
s2=s[:A+1]+esc(html2)+s[B:]
assert s2[:A+1]==s[:A+1] and s2.endswith(s[B:])
V='sentrix-shell-'+hashlib.sha256(html2.encode()).hexdigest()[:8]
sw_new=("const V='%s';\n"
"const SHELL=['/icon-192.png?v=2','/icon-512.png?v=2','/icon-maskable.png?v=2','/apple-touch-icon.png?v=2','/manifest.webmanifest'];\n"
"self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});\n"
"self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});\n"
"self.addEventListener('fetch',e=>{\n"
" const r=e.request,u=new URL(r.url);\n"
" if(r.method!=='GET'||u.origin!==location.origin)return;\n"
" if(u.pathname.startsWith('/api/')||u.pathname.startsWith('/hooks/')||u.pathname.startsWith('/c/')||u.pathname.startsWith('/i18n/')||u.pathname==='/connect'||u.pathname==='/logout')return;\n"
" if(r.mode==='navigate'||u.pathname==='/'){\n"
" e.respondWith(fetch(r).then(res=>{const cp=res.clone();caches.open(V).then(c=>c.put('/',cp));return res}).catch(()=>caches.match('/').then(m=>m||new Response('Offline',{status:503}))));\n"
" return;\n"
" }\n"
" e.respondWith(caches.match(r).then(m=>m||fetch(r)));\n"
"});") % V
i=s2.find("var SW = `"); C,D=lit_bounds(s2,i+10)
s3=s2[:C+1]+esc(sw_new)+s2[D:]
assert s3[:C+1]==s2[:C+1] and s3.endswith(s2[D:])
allhtml=[html2]
j=s3.find("var GET_PAGE = `")
if j>0:
    a,b=lit_bounds(s3,j+len("var GET_PAGE = `")-1); allhtml.append(unesc(s3[a+1:b]))
hashes=sorted({h for h in sum((inline_hashes(x) for x in allhtml),[])})
print('pages hashed',len(allhtml),'inline scripts',len(hashes))
new_csp="script-src 'self' "+" ".join("'%s'"%h for h in hashes)
old_csp="script-src 'self' 'sha256-Y5ez1303M5+NQQ/Gd5kWo/4JUkGQh+mzd4TVkyIHW/Q='"
assert old_csp in s3
s4=s3.replace(old_csp,new_csp,1)
served={h for h in sum((inline_hashes(x) for x in allhtml),[])}
incsp={x.strip("'") for x in re.findall(r"'sha256-[A-Za-z0-9+/=]+'",new_csp)}
print('missing from CSP:',len(served-incsp),'stray in CSP:',len(incsp-served))
assert not (served-incsp) and not (incsp-served)
open('/tmp/ported2.mjs','w',encoding='utf-8').write(s4)
print('ported bytes',len(s4.encode()),'baseline',len(orig.encode()),'cache',V)
