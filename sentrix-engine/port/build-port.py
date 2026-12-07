import json,hashlib,re,os
BASE='/tmp/sentrix-live-worker.mjs'
SRC='/home/sandbox/work/desk/sentrix-desk-src'
s=open(BASE,encoding='utf-8').read()
orig=s

def lit_bounds(s, startpos):
    st=s.rfind('`',0,startpos)
    i=st+1; depth=0
    while i<len(s):
        c=s[i]
        if c=='\\': i+=2; continue
        if c=='`' and depth==0: return st,i
        if c=='$' and i+1<len(s) and s[i+1]=='{': depth+=1; i+=2; continue
        if c=='}' and depth>0: depth-=1; i+=1; continue
        i+=1
    raise SystemExit('unterminated literal')

def esc(t):
    return t.replace('\\','\\\\').replace('`','\\`').replace('${','\\${').replace('</script>','<\\/script>')

# ---- new console
html=open(os.path.join(SRC,'public','index.html'),encoding='utf-8').read()
packs={}
for loc in ('de','fa','ug'):
    p=os.path.join(SRC,'public','i18n',loc+'.json')
    packs[loc]=json.load(open(p,encoding='utf-8'))
blob=json.dumps(packs,ensure_ascii=False,separators=(',',':'))
inject='<script>window.__SXPACKS='+blob+'</script>'
old_fetch="""   const r=await fetch('i18n/'+TL+'.json',{cache:'no-cache'});
   if(!r.ok)throw new Error('HTTP '+r.status);
   const j=await r.json();P=j.strings||{};"""
new_fetch="""   const j=(window.__SXPACKS||{})[TL];
   if(!j)throw new Error('this build has no '+TL+' pack');
   P=j.strings||{};"""
assert old_fetch in html, 'pack fetch block not found'
html2=html.replace(old_fetch,new_fetch,1)
assert '</body>' in html2
html2=html2.replace('</body>',inject+'</body>',1)
assert 'translate.google.com' not in html2
console_hash=hashlib.sha256(html2.encode()).hexdigest()
print('console html bytes',len(html2.encode()),'sha256',console_hash[:16])
print('packs embedded: de',len(packs['de']['strings']),'fa',len(packs['fa']['strings']),'ug',len(packs['ug']['strings']))

# ---- splice console literal
A,B=lit_bounds(s, s.lower().find('<!doctype html>'))
print('console literal',A,B)
s2=s[:A+1]+esc(html2)+s[B:]
assert s2[:A+1]==s[:A+1] and s2[-len(s[B:]):]==s[B:], 'console splice moved outside bytes'

# ---- new service worker, cache name derived from the served console bytes
V='sentrix-shell-'+console_hash[:8]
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
i=s2.find("var SW = `")
assert i>0
C,D=lit_bounds(s2, i+10)
print('sw literal',C,D,'old cache name','sentrix-shell-v2' in s2[C:D])
s3=s2[:C+1]+esc(sw_new)+s2[D:]
assert s3[:C+1]==s2[:C+1] and s3[-len(s2[D:]):]==s2[D:], 'sw splice moved outside bytes'
open('/tmp/ported-worker.mjs','w',encoding='utf-8').write(s3)
print('ported bytes',len(s3.encode()),'baseline bytes',len(orig.encode()))
print('cache name',V)
print('outside-console-identical (prefix)',s3[:A+1]==orig[:A+1])
json.dump({'cache':V,'console_sha256':console_hash,'console_bytes':len(html2.encode()),'ported_bytes':len(s3.encode())},open('/tmp/port-info.json','w'))
