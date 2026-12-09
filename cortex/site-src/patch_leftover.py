s = open('/tmp/merge/langcheck.py').read()
i = s.index("# --- v5.109 leftover-source-word check ---")
new = r'''# --- v5.109 leftover-source-word check ---
# The dictionary key IS the English source string (t() falls back to the key).
# A leftover English word is one that also appears in its own key, is long enough to be a
# content word, and is rare in that locale: a genuine loanword shows up all over the file
# (Portuguese "apps", Czech "data"), while an untranslated leftover appears once.
BRAND_OK = set("""cortex datum aethon lucid prism eon sentrix forge redline orion regen
visual studio developer api https http json m3u m3u8 apk pwa totp mfa csp url html css
sdk gpu cpu id wifi pdf png svg mp4 zip windows android linux mac chrome firefox ios
duckduckgo google github drive cloudflare slack notion linear openai whatsapp telegram
emoji demo local html5 utf freemium crypto online email server cloud design panel menu
format code media video audio photo blog link chat file browser pixel hash token
plugin cache buffer runtime kernel desktop laptop gif jpeg""".split())
LOAN_OK = set("""apps data color centre center total normal digital modern studio premium
standard export import profile system service version update install download
portal status monitor report client account security policy session""".split())
def _words(s):
    out=[]; cur=''
    for ch in s:
        if ch.isalpha():
            cur+=ch
        else:
            if cur: out.append(cur); cur=''
    if cur: out.append(cur)
    return out
LEFT_REPORT=[]
for _f in sorted(glob.glob('public/i18n/*.json')):
    _l=os.path.basename(_f)[:-5]
    if _l in ('en','index','notice'): continue
    _d=json.load(open(_f))
    _freq={}
    for v in _d.values():
        if isinstance(v,str):
            for w in _words(v): _freq[w.lower()]=_freq.get(w.lower(),0)+1
    _ws=_words(' '.join(v for v in _d.values() if isinstance(v,str)))
    _latin=sum(1 for w in _ws if all('a'<=c.lower()<='z' for c in w))
    _nonlat=sum(1 for w in _ws if any(c.isalpha() and not('a'<=c.lower()<='z') and ord(c)<0x2000 for c in w))
    _script='nonlatin' if _nonlat > _latin else 'latin'
    _hits=[]
    for k,v in _d.items():
        if not isinstance(v,str) or v.strip()==k.strip(): continue
        kw={w.lower() for w in _words(k) if len(w)>=5 and w.lower() not in BRAND_OK and w.lower() not in LOAN_OK}
        for w in _words(v):
            lw=w.lower()
            if len(w)>=5 and lw in kw and lw not in BRAND_OK and lw not in LOAN_OK and _freq.get(lw,0)<=2:
                _hits.append(('carried',k,w,v[:70])); break
        if _script=='nonlatin':
            for w in _words(v):
                lw=w.lower()
                if len(w)>=5 and all('a'<=c.lower()<='z' for c in w) and lw not in BRAND_OK and lw not in LOAN_OK and _freq.get(lw,0)<=2:
                    _hits.append(('latin',k,w,v[:70])); break
    if _hits:
        LEFT_REPORT.append((_l,_script,len(_hits),_hits))
print('leftover source words (lang, script, count, first sample):')
for _l,_s,_n,_h in sorted(LEFT_REPORT,key=lambda x:-x[2])[:25]:
    print('  %-6s %-8s %3d  %s in "%s"' % (_l,_s,_n,_h[0][2],_h[0][3]))
print('languages with leftover source words:', len(LEFT_REPORT), ' total hits:', sum(x[2] for x in LEFT_REPORT))
json.dump({x[0]:x[3] for x in LEFT_REPORT}, open('/tmp/leftovers.json','w'), ensure_ascii=False, indent=1)
'''
open('/tmp/merge/langcheck.py','w').write(s[:i] + new)
print('guard rewritten with the rarity rule')
