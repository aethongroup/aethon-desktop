import json, io
d=json.load(io.open("/tmp/adhkar_stats.json",encoding="utf-8"))
cats=[c for c in d["out"] if c["id"] not in ("h3morning","h3evening")]
order=["both","morning","evening","prayer","sleep","dua"]
cats.sort(key=lambda c: order.index(c["id"]))
data={"meta":{"title":"أذكار","source":"حصن المسلم (سعيد بن علي بن وهف القحطاني) — النصوص والمراجع كما وردت في المصدر"},
      "cats":cats}
js="window.MK_ADHKAR=" + json.dumps(data, ensure_ascii=False, separators=(",",":")) + ";"
io.open("data/adhkar.js","w",encoding="utf-8").write(js)
tot=sum(len(c["items"]) for c in cats)
print("bytes",len(js),"cats",[(c["id"],len(c["items"])) for c in cats],"total",tot)
print("all have source:", all(i["s"] for c in cats for i in c["items"]))
print("with count>1:", sum(1 for c in cats for i in c["items"] if i["c"]>1))
print("sample:", cats[2]["items"][0]["t"][:60], "|", cats[2]["items"][0]["s"][:40])
