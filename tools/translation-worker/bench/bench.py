import json,urllib.request,urllib.error,re,time,sys
B="https://datum-tr.aethongroup.workers.dev"; H={"content-type":"application/json","user-agent":"tr-bench/1.0","x-aethon-product":"aethon-desktop/door-measurement"}
A=json.load(open("bench/set-a-el-labels.json"))
Bs=json.load(open("bench/set-b-my-strings.json"))
BRANDS={"cortex","datum","aethon","visual","studio","developer","android","windows","app","os","pdf","qr","usb","wifi","gps","api","ui","ux","id","ai","url","http","https","cortex://","vs","ip","cpu","gpu","ram","ssd","pc","ok","demo"}
def post(path,obj,tries=3):
    data=json.dumps(obj).encode()
    last=None
    for _ in range(tries):
        r=urllib.request.Request(B+path,data=data,headers=H)
        try: return json.load(urllib.request.urlopen(r,timeout=300))
        except urllib.error.HTTPError as e: last=("http",e.code,e.read()[:200].decode('utf8','replace'))
        except Exception as e: last=("exc",str(e)[:150])
        time.sleep(2)
    return {"error":last,"results":[]}
GREEK=re.compile(r'[\u0370-\u03FF]')
MYAN=re.compile(r'[\u1000-\u109F\uAA60-\uAA7F]')
STOP=set("the a an to of in on and or is are your you it this that for with as at by be from not has have".split())
def words(s): return [w for w in re.findall(r'[\w]+',str(s).lower(),re.UNICODE) if w not in STOP]
def near(a,b):
    if a==b: return True
    n=min(len(a),len(b))
    if n<3: return False
    k=min(4,n)
    return a[:k]==b[:k] or a.startswith(b) or b.startswith(a)
def sense(src,back):
    S=words(src); Bw=words(back or "")
    if not S: return True
    if back is None and len(S)==1 and len(S[0])<5: return True  # gate exempts short tokens
    if not Bw: return False
    return sum(1 for w in S if any(near(w,b) for b in Bw))/len(S)>=0.5
def norm(s): return " ".join(str(s or "").strip().strip('."\u00ab\u00bb\u201c\u201d').split()).lower()
def latin_runs(t):
    out=[]
    for m in re.findall(r'[A-Za-z][A-Za-z0-9:/._-]{1,}',t or ""):
        w=m.lower().strip(":/._-")
        if w in BRANDS or w.split(".")[0] in BRANDS: continue
        out.append(m)
    return out
def run(model,path,payload,label):
    t0=time.time()
    d=post(path,payload)
    return d,round(time.time()-t0,1)
def score_A(res,backmap):
    rows=[];passed=0
    for it,r in zip(A["items"],res):
        out=r.get("out"); back=backmap.get(norm(it["in"])) or r.get("back")
        why=r.get("rejected")
        greek=bool(GREEK.search(out or ""))
        ident=norm(out)==norm(it["in"])
        mn=[m for m in it.get("must_not",[]) if m and m.lower() in (out or "").lower()]
        ref=norm(out)==norm(it["reference"])
        sk=sense(it["in"],back) if out else False
        ok=bool(out) and greek and not ident and not mn and sk
        if ok: passed+=1
        rows.append({"in":it["in"],"out":out,"raw":r.get("raw"),"back":back,"why":why,"greek":greek,"ident":ident,"must_not":mn,"ref":ref,"sense":sk,"ok":ok})
    return rows,passed
def score_B(res,backmap):
    rows=[];passed=0
    for it,r in zip(Bs["items"],res):
        out=r.get("out"); back=backmap.get(norm(it["in"])) or r.get("back")
        my=bool(MYAN.search(out or ""))
        lat=latin_runs(out)
        sk=sense(it["in"],back) if out else False
        ok=bool(out) and my and not lat and sk
        if ok: passed+=1
        rows.append({"in":it["in"],"out":out,"raw":r.get("raw"),"back":back,"why":r.get("rejected"),"myanmar":my,"latin":lat,"sense":sk,"ok":ok})
    return rows,passed

MODELS=[("m2m100-1.2b","/translate",{}),
        ("llama-3.3-70b-instruct-fp8-fast","/translate-instruct",{"model":"llama","max_tokens":512}),
        ("qwen2.5-coder-32b-instruct","/translate-instruct",{"model":"qwen","max_tokens":512}),
        ("llama-4-scout-17b-16e-instruct","/translate-instruct",{"model":"scout","max_tokens":512})]
out={"sets":{"A":A["set"],"B":Bs["set"]},"models":{}}
for name,path,extra in MODELS:
    rec={"model":name}
    # Set A
    dA,_=run(name,path,{"source":"en","target":"el","strings":[i["in"] for i in A["items"]],**extra},"A")
    resA=dA.get("results",[])
    # back-translation for set A from the route itself (m2m100 has none built in)
    backA={}
    if path=="/translate" and resA:
        outs=[r.get("out") for r in resA]
        pairs=[(i["in"],o) for i,o in zip(A["items"],outs) if o]
        if pairs:
            db=post("/translate",{"source":"el","target":"en","strings":[o for _,o in pairs]})
            for (src,_),rb in zip(pairs,db.get("results",[])):
                backA[norm(src)]=rb.get("out")
    rowsA,pA=score_A(resA,backA)
    rec["A"]={"passed":pA,"total":len(A["items"]),"rows":rowsA,"error":dA.get("error")}
    print(name,"A",pA,"/",len(A["items"]),flush=True)
    # Set B
    dB,_=run(name,path,{"source":"en","target":"my","strings":[i["in"] for i in Bs["items"]],**extra},"B")
    resB=dB.get("results",[])
    backB={}
    outs=[(i["in"],r.get("out")) for i,r in zip(Bs["items"],resB) if r.get("out")]
    if outs:
        # back-translate in one batch on the same route; instruct needs en target with its own prompt
        src_my=[o for _,o in outs]
        if path=="/translate":
            db2=post("/translate",{"source":"my","target":"en","strings":src_my})
        else:
            db2=post("/translate-instruct",{"source":"my","target":"en","strings":src_my,**{k:v for k,v in extra.items() if k!="model"},"model":extra["model"]})
        for (src,_),rb in zip(outs,db2.get("results",[])):
            backB[norm(src)]=rb.get("out") or rb.get("raw")
    rowsB,pB=score_B(resB,backB)
    rec["B"]={"passed":pB,"total":len(Bs["items"]),"rows":rowsB,"error":dB.get("error")}
    print(name,"B",pB,"/",len(Bs["items"]),flush=True)
    out["models"][name]=rec
    json.dump(out,open("bench/result.json","w"),ensure_ascii=False,indent=1)
print("DONE",flush=True)
