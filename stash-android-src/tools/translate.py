import json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = os.path.expanduser("~/mavix/app/assets/locales")
EN = os.path.join(BASE, "en.properties")

def parse(path):
    out = []
    for line in open(path, encoding="utf-8"):
        line = line.rstrip("\n")
        if not line or line.startswith("#"): continue
        i = line.find("=")
        if i < 0: continue
        out.append((line[:i], line[i+1:]))
    return out

KEYS = parse(EN)
SPEC = re.compile(r"%(\d+\$)?[sd]")

def tokenize(v):
    specs = []
    def rep(m):
        specs.append(m.group(0))
        return "\u27e6%d\u27e7" % (len(specs) - 1)
    return SPEC.sub(rep, v), specs

def restore(v, specs):
    for i, s in enumerate(specs):
        v = v.replace("\u27e6%d\u27e7" % i, s).replace("\u27e6 %d \u27e7" % i, s)
    return v

def gtx(text, tl):
    q = urllib.parse.urlencode({"client": "gtx", "sl": "en", "tl": tl, "dt": "t", "q": text})
    url = "https://translate.googleapis.com/translate_a/single?" + q
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.loads(r.read().decode("utf-8"))
    return "".join(seg[0] for seg in data[0] if seg and seg[0])

def one(code):
    lines, specs = [], []
    for k, v in KEYS:
        t, sp = tokenize(v)
        lines.append(t)
        specs.append(sp)
    payload = "\n".join(lines)
    for attempt in range(4):
        try:
            out = gtx(payload, code)
            got = out.split("\n")
            if len(got) != len(KEYS):
                # retry line by line for this language
                got = []
                for t in lines:
                    got.append(gtx(t, code).replace("\n", " "))
                    time.sleep(0.05)
            res = []
            for i, (k, v) in enumerate(KEYS):
                val = got[i].strip() if i < len(got) else ""
                if not val: val = v
                res.append((k, restore(val, specs[i])))
            with open(os.path.join(BASE, code + ".properties"), "w", encoding="utf-8") as f:
                for k, v in res:
                    f.write(k + "=" + v.replace("\n", " ") + "\n")
            return code, len(res), True
        except Exception as e:
            time.sleep(1.2 * (attempt + 1))
    return code, 0, False

if __name__ == "__main__":
    codes = sys.argv[1].split(",")
    ok = fail = 0
    with ThreadPoolExecutor(max_workers=4) as ex:
        for code, n, good in ex.map(one, codes):
            if good: ok += 1
            else:
                fail += 1
                print("FAIL", code)
    print("done ok=%d fail=%d" % (ok, fail))
