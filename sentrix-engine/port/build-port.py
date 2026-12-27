#!/usr/bin/env python3
"""Port the deployed SENTRIX worker onto this repository's desk page.

WHY THE INPUTS ARE ARGUMENTS. This script read BASE='/tmp/sentrix-live-worker.mjs',
SRC='/home/sandbox/work/desk/sentrix-desk-src' and pinned revision 6082d79 inside that other checkout - three
inputs that exist in nobody's checkout, which is why tools/release/known-issues.md records this tree as "cannot be
rebuilt from this repo at all". An artefact whose generator reads paths that do not exist is not reproducible.

    python3 sentrix-engine/port/build-port.py --base <worker.mjs> --src <sentrix-desk-src> --rev <commit> [--out <file>]
"""
import argparse, json, hashlib, base64, re, os, subprocess, sys

ap = argparse.ArgumentParser()
ap.add_argument("--base", required=True, help="the deployed worker file to port from")
ap.add_argument("--src", required=True, help="the sentrix-desk-src directory in this checkout")
ap.add_argument("--rev", required=True, help="the commit whose sentrix-desk-src/ files are read")
ap.add_argument("--out", default="", help="where to write the ported worker (default: <base>.ported.mjs)")
a = ap.parse_args()
BASE, SRC, REV = a.base, a.src, a.rev
for label, path in (("--base", BASE), ("--src", SRC)):
    if not os.path.exists(path):
        sys.exit(f"COULD-NOT-RUN: {label} {path} does not exist, so nothing was ported")
out_path = a.out or (os.path.splitext(BASE)[0] + ".ported.mjs")
repo_root = os.path.dirname(os.path.abspath(SRC.rstrip("/")))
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
    # THE REVISION IS AN ARGUMENT TOO, not the literal 6082d79 in another checkout.
    r = subprocess.run(['git','-C',repo_root,'show',REV+':sentrix-desk-src/'+rel],capture_output=True,text=True)
    if r.returncode != 0:
        sys.exit(f"COULD-NOT-RUN: git show {REV}:sentrix-desk-src/{rel} failed in {repo_root} ({r.stderr.strip()})")
    return r.stdout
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
# THE CSP IS READ FROM THE BASE, NOT PINNED TO A LITERAL. This line used to be
#   old_csp="script-src 'self' 'sha256-Y5ez1303M5+NQQ/Gd5kWo/4JUkGQh+mzd4TVkyIHW/Q='"
# which is a snapshot of one afternoon: a CSP hash changes whenever the inline script it covers changes, so the
# assertion failed for the right reason every time the page changed and was never a reproducibility check. Read
# from BASE, the comparison says something true - if the produced tree's CSP equals the base's, the port
# reproduced what it was given; if it differs, the difference is named by hash.
m = re.search(r"script-src 'self'[^\"'\n]*", orig)
if not m:
    sys.exit(f"COULD-NOT-RUN: no script-src 'self' ... policy in {BASE}, so the CSP this port is meant to carry was not read")
old_csp = m.group(0)
if old_csp not in s3:
    print("CSP DRIFT: the base's policy is not in the produced tree")
    print("  base    :", old_csp)
    print("  produced:", new_csp)
    sys.exit("FAIL: the produced tree does not carry the base's CSP, so this is a difference between the base and the tree it was ported onto, not a reproducibility pass")
base_hashes = set(re.findall(r"'sha256-[A-Za-z0-9+/=]+'", old_csp))
print('csp: base carries', len(base_hashes), 'inline hash(es), produced computes', len(set(hashes)))
for h in sorted(base_hashes - {"'%s'" % x for x in hashes}):
    print('  in base only:', h)
for h in sorted({"'%s'" % x for x in hashes} - base_hashes):
    print('  produced only:', h)
s4=s3.replace(old_csp,new_csp,1)
served={h for h in sum((inline_hashes(x) for x in allhtml),[])}
incsp={x.strip("'") for x in re.findall(r"'sha256-[A-Za-z0-9+/=]+'",new_csp)}
print('missing from CSP:',len(served-incsp),'stray in CSP:',len(incsp-served))
assert not (served-incsp) and not (incsp-served)
open(out_path,'w',encoding='utf-8').write(s4)
print('ported bytes',len(s4.encode()),'baseline',len(orig.encode()),'cache',V)
