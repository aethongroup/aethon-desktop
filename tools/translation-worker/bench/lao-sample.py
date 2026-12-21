import json,sys,urllib.request,urllib.error,re
B="https://datum-tr.aethongroup.workers.dev"; H={"content-type":"application/json","user-agent":"tr-lo/1.0","x-aethon-product":"aethon-desktop/door-measurement"}
d=json.load(open("/downloads/sample-lo-20-62c69865.json")); items=d["items"]
strings=[i["key"] for i in items]
cfg=json.loads(sys.argv[1])   # {"label_prompt":bool,"repair":bool}
def post(obj):
    r=urllib.request.Request(B+"/translate-instruct",data=json.dumps(obj).encode(),headers=H)
    try: return json.load(urllib.request.urlopen(r,timeout=280))
    except urllib.error.HTTPError as e: return {"http":e.code,"body":e.read()[:300].decode('utf8','replace')}
res=post({"source":"en","target":"lo","strings":strings,"model":"llama",**cfg})
rows=res.get("results",[])
LAO=re.compile(r'[\u0E80-\u0EFF]')
BRANDS={"cortex","datum","aethon","android","windows","start","prism","forge","lucid","eon","sentrix","omniverse","redline","orion","app","os","tv","3d"}
def latin(t):
    out=[]
    for m in re.findall(r'[A-Za-z][A-Za-z0-9:/._-]{1,}',t or ""):
        w=m.lower().strip(":/._-")
        if w in BRANDS or w.split(".")[0] in BRANDS: continue
        out.append(m)
    return out
def norm(s): return " ".join(str(s or "").strip().split()).lower()
STOP=set("the a an to of in on and or is are your you it this that for with as at by be from not has have".split())
def words(s): return [w for w in re.findall(r'[\w]+',str(s).lower()) if w not in STOP]
def near(a,b):
    if a==b: return True
    n=min(len(a),len(b))
    if n<3: return False
    k=min(4,n); return a[:k]==b[:k] or a.startswith(b) or b.startswith(a)
def sense(src,back):
    S=words(src); Bw=words(back or "")
    if not S: return True
    if back is None and len(S)==1 and len(S[0])<5: return True
    if not Bw: return False
    hit=sum(1 for w in S if any(near(w,b) for b in Bw))
    return hit==len(S) if len(S)<=3 else hit/len(S)>=0.5
# back-translate every accepted output for the sense check
acc=[(i,r) for i,r in zip(items,rows) if r.get("out")]
backs={}
if acc:
    bt=post({"source":"lo","target":"en","strings":[r["out"] for _,r in acc],"model":"llama","label_prompt":False,"repair":False})
    for (i,r),rb in zip(acc,bt.get("results",[])):
        backs[r["out"]]=rb.get("out") or rb.get("raw")
out=[];passed=0
for i,r in zip(items,rows):
    o=r.get("out"); back=backs.get(o) if o else None
    lao=bool(LAO.search(o or "")); lat=latin(o)
    sk=sense(i["key"],back) if o else False
    ok=bool(o) and lao and not lat and sk
    passed+=1 if ok else 0
    out.append({"key":i["key"],"out":o,"raw":r.get("raw"),"back":back,"why":r.get("rejected"),"repaired":r.get("repaired"),"latin":lat,"sense":sk,"ok":ok})
tag=("L" if cfg.get("label_prompt") else "-")+("R" if cfg.get("repair") else "-")
json.dump({"cfg":cfg,"tag":tag,"passed":passed,"rows":out},open("/tmp/lo/%s.json"%tag,"w"),ensure_ascii=False,indent=1)
print(tag,"accepted",passed,"/",len(items))
for r in out:
    if not r["ok"]: print("   ",("OK" if r["ok"] else "--"),r["key"][:44],"|",str(r["out"])[:30],"|",r["why"] or "",r["latin"] or "")
