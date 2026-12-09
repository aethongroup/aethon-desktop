import hashlib, json, io, os, re, glob

root = os.path.dirname(os.path.abspath(__file__))
os.chdir(root)

# every script the site serves has to be in here. offline.js was missing, so two different
# builds - one without the length check and one with it - both stamped nur-web-v139.
files = ["index.html", "app.js", "app.css", "prayer.js", "prayer-ui.js",
         "adhkar-ui.js", "sw.js", "manifest.webmanifest",
         "hadith-all.js", "search-worker.js", "norm.js", "mushaf-ui.js", "ramadan-ui.js",
         "offline.js", "hifz.js", "fill-ui.js", "story-meta.js"] + \
        sorted(glob.glob("data/*.js")) + sorted(glob.glob("lang/*.json"))

h = hashlib.sha256()
# the payload: audio and the chunked hadith data change without touching a script,
# and a stamp that ignores them cannot prove what a package is serving
for base, dirs, names in os.walk('audio'):
    dirs.sort()
    for n in sorted(names):
        st = os.stat(os.path.join(base, n))
        h.update(('%s %d\n' % (os.path.join(base, n), st.st_size)).encode())
for base, dirs, names in os.walk('data'):
    dirs.sort()
    for n in sorted(names):
        if n.endswith('.js'):
            continue  # already hashed above
        st = os.stat(os.path.join(base, n))
        h.update(('%s %d\n' % (os.path.join(base, n), st.st_size)).encode())
for f in files:
    if not os.path.exists(f):
        continue
    b = io.open(f, "rb").read()
    if f == "index.html":
        b = re.sub(rb'<meta name="build"[^>]*>\n?', b"", b)
    h.update(f.encode())
    h.update(b)
hh = h.hexdigest()[:16]

sp = os.path.join(root, "..", ".build.json")
st = json.load(io.open(sp, encoding="utf-8")) if os.path.exists(sp) else {"n": 0, "hash": ""}
if st["hash"] != hh:
    st["n"] += 1
    st["hash"] = hh

stamp = "nur-web-v%d" % st["n"]

s = io.open("index.html", encoding="utf-8").read()
s = re.sub(r'<meta name="build"[^>]*>\n?', "", s)
s = s.replace('<meta charset="utf-8">',
              '<meta charset="utf-8">\n<meta name="build" content="%s">' % stamp, 1)
io.open("index.html", "w", encoding="utf-8").write(s)
io.open(sp, "w", encoding="utf-8").write(json.dumps(st, ensure_ascii=False))
print(stamp, hh, "files", len(files))
