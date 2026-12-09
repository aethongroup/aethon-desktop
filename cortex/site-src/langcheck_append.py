# --- v5.109 leftover-source-word check ---
# Two ways untranslated English hides in a complete file: a word carried over from the
# English value of the same key, and Latin words sitting inside a non-Latin script.
BRAND_OK = set("""cortex datum aethon lucid prism eon sentrix forge redline orion regen
visual studio developer api https http json m3u m3u8 apk pwa totp mfa csp url html css
sdk gpu cpu id wifi pdf png svg mp4 zip windows android linux mac chrome firefox ios
duckduckgo google github drive cloudflare slack notion linear openai whatsapp telegram
emoji demo local html5 utf""".split())
def _words(s):
    out=[]; cur=''
    for ch in s:
        if ch.isalpha():
            cur+=ch
        else:
            if cur: out.append(cur); cur=''
    if cur: out.append(cur)
    return out
EN = json.load(open('public/i18n/en.json'))
LEFT_REPORT=[]
for _f in sorted(glob.glob('public/i18n/*.json')):
    _l=os.path.basename(_f)[:-5]
    if _l in ('en','index','notice'): continue
    _d=json.load(open(_f))
    _ws=_words(' '.join(v for v in _d.values() if isinstance(v,str)))
    _latin=sum(1 for w in _ws if all('a'<=c.lower()<='z' for c in w))
    _nonlat=sum(1 for w in _ws if any(c.isalpha() and not('a'<=c.lower()<='z') and ord(c)<0x2000 for c in w))
    _script='nonlatin' if _nonlat > _latin else 'latin'
    _hits=[]
    for k,v in _d.items():
        if not isinstance(v,str): continue
        src=EN.get(k)
        if isinstance(src,str) and src.strip() and src.strip()!=v.strip():
            sw={w.lower() for w in _words(src) if len(w)>=4 and w.lower() not in BRAND_OK}
            for w in _words(v):
                if len(w)>=4 and w.lower() in sw and w.lower() not in BRAND_OK:
                    _hits.append(('carried',k,w,v[:70])); break
        if _script=='nonlatin':
            for w in _words(v):
                if len(w)>=4 and all('a'<=c.lower()<='z' for c in w) and w.lower() not in BRAND_OK:
                    _hits.append(('latin',k,w,v[:70])); break
    if _hits:
        LEFT_REPORT.append((_l,_script,len(_hits),_hits))
print('leftover source words (lang, script, count, first sample):')
for _l,_s,_n,_h in sorted(LEFT_REPORT,key=lambda x:-x[2])[:40]:
    print('  %-6s %-8s %3d  %s in "%s"' % (_l,_s,_n,_h[0][2],_h[0][3]))
print('languages with leftover source words:', len(LEFT_REPORT), ' total hits:', sum(x[2] for x in LEFT_REPORT))
json.dump({x[0]:x[3] for x in LEFT_REPORT}, open('/tmp/leftovers.json','w'), ensure_ascii=False, indent=1)
