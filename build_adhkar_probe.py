import json, io, re, sys
SRC="/downloads/mishkat/data-src/"
def norm(s):
    s=re.sub(r"[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED\u0640]","",s)
    s=re.sub(r"[^\u0621-\u064A\s]"," ",s)
    return re.sub(r"\s+"," ",s).strip()
me=json.load(io.open(SRC+"adhkar-morning-evening-seen.json",encoding="utf-8-sig"))
h3=json.load(io.open(SRC+"duas-hisnulmuslim-sehal.json",encoding="utf-8-sig"))["segments"]
titles=[]
for s in h3:
    for c in s["categories"]:
        for t in c["titles"]:
            titles.append((s["segment_name"],c["category_name"],t))
idx={}
for seg,cat,t in titles:
    for d in t["duas"]:
        idx.setdefault(norm(d["arabic"]),[]).append({"seg":seg,"cat":cat,"title":t["title_name"],"d":d})
out=[]
stats={"me":0,"me_counted":0,"h3":0,"h3_nosrc":0,"matched":0}
for typ,key,ar,en in [(0,"both","أذكار الصباح والمساء","Morning and evening"),(1,"morning","أذكار الصباح","Morning"),(2,"evening","أذكار المساء","Evening")]:
    items=[]
    for x in me:
        if x["type"] not in (0,typ): continue
        items.append({"t":x["content"],"s":x["source"],"c":x.get("count",1),"cd":x.get("count_description","")})
        stats["me"]+=1
        if x.get("count",1)>1: stats["me_counted"]+=1
        if norm(x["content"]) in idx: stats["matched"]+=1
    out.append({"id":key,"ar":ar,"en":en,"items":items})
def grab(names,key,ar,en):
    items=[]
    for seg,cat,t in titles:
        if t["title_name"] in names:
            for d in t["duas"]:
                items.append({"t":d["arabic"],"s":d.get("source") or "","c":1,"cd":"","sub":t["title_name"]})
                stats["h3"]+=1
                if not d.get("source"): stats["h3_nosrc"]+=1
    out.append({"id":key,"ar":ar,"en":en,"items":items})
grab(["Morning Remembrance"],"h3morning","x","x")
grab(["Evening Remembrance"],"h3evening","x","x")
grab(["After Prayer Remembrances","After Salah (Prayer) Tasbeeh","After Fajr Prayer"],"prayer","الأذكار بعد الصلاة","After prayer")
grab(["Before Sleeping","When you wake up"],"sleep","أذكار النوم","Sleep")
dua=[t for seg,cat,t in titles if seg=="Remembrance" and t["title_name"] not in ("Morning Remembrance","Evening Remembrance")]
grab([t["title_name"] for t in dua],"dua","أدعية وأذكار","Duas")
json.dump({"out":out,"stats":stats},io.open("/tmp/adhkar_stats.json","w",encoding="utf-8"),ensure_ascii=False)
for c in out: print(c["id"],c["ar"],len(c["items"]),sum(1 for i in c["items"] if i["s"]))
print(stats)
