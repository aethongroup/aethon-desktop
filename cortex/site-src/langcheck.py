
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import sys
import json,re,subprocess
keys=json.load(open('i18n-src.json'))
L=json.loads(subprocess.run(['node','-e',"import('./scripts/langs.mjs').then(m=>console.log(JSON.stringify(m.LANGS)))"],capture_output=True,text=True,cwd='/tmp/omni').stdout)
PH=re.compile(r'\$\{[^}]*\}|\{\w+\}|%[sd]')
rep={}
for l in L:
    if l=='en': rep[l]=dict(missing=0,untranslated=0,empty=0,placeholder=0,n=len(keys)); continue
    try: d=json.load(open(f'public/i18n/{l}.json'))
    except: rep[l]=dict(error='NOFILE'); continue
    miss=[k for k in keys if k not in d]
    un=[k for k in keys if k in d and d[k]==k and re.search('[A-Za-z]{4,}',k) and not re.fullmatch(r'[A-Z0-9 ·:/\-\.\+]+',k)]
    emp=[k for k in keys if k in d and not str(d[k]).strip()]
    ph=[k for k in keys if k in d and PH.findall(k)!=PH.findall(str(d[k]))]
    tof=[k for k in keys if k in d and ('\ufffd' in str(d[k]))]
    rep[l]=dict(missing=len(miss),untranslated=len(un),empty=len(emp),placeholder=len(ph),replchar=len(tof),n=len(keys),sample_un=un[:3],sample_ph=ph[:2])
json.dump(rep,open('/tmp/langstatic.json','w'),ensure_ascii=False)
bad={l:r for l,r in rep.items() if r.get('error') or r['missing'] or r['empty'] or r['placeholder'] or r.get('replchar')}
print('langs',len(L),'with hard gaps',len(bad)); print({l:(r.get('missing'),r.get('empty'),r.get('placeholder'),r.get('replchar')) for l,r in bad.items()})
top=sorted(rep.items(),key=lambda x:-x[1].get('untranslated',0))[:10]; print([(l,r['untranslated']) for l,r in top])

# --- whole-file value guards (v5.100): the Settings key list was the wrong scope ---
# every key in every file is checked for placeholder drift, empty values and U+FFFD,
# because a broken value outside Settings is just as broken.
import glob as _g
from os.path import basename as _base
UNION=set()
for _f in _g.glob('public/i18n/*.json'):
    _l=_base(_f)[:-5]
    if _l in ('index','notice'): continue
    UNION|=set(json.load(open(_f)).keys())
WHOLEBAD=[]
for _f in sorted(_g.glob('public/i18n/*.json')):
    _l=_base(_f)[:-5]
    if _l in ('index','notice','en'): continue
    _d=json.load(open(_f))
    for k,v in _d.items():
        if not isinstance(v,str): continue
        if not v.strip(): WHOLEBAD.append((_l,'empty',k[:36]))
        elif '\ufffd' in v: WHOLEBAD.append((_l,'replchar',k[:36]))
        elif PH.findall(k)!=PH.findall(v): WHOLEBAD.append((_l,'placeholder',k[:36]))
print('whole-file value defects (empty/placeholder/replchar):',len(WHOLEBAD),WHOLEBAD[:5])
COV={}
for _f in sorted(_g.glob('public/i18n/*.json')):
    _l=_base(_f)[:-5]
    if _l in ('index','notice','en'): continue
    COV[_l]=len(UNION-set(json.load(open(_f)).keys()))
print('keys missing vs the union of all files:',sorted(COV.items(),key=lambda x:-x[1])[:8],'total langs with gaps',sum(1 for v in COV.values() if v))

# --- quality guards (v5.80) ---
# 1) two identical adjacent words in a value (machine-pass stutter), every language that uses spaces
# 2) Arabic: a lam-prefixed word whose stem also appears with the article elsewhere in the file (lost article: لخرائط vs للخرائط)
AR_DEFECTS=[]
# stems reviewed by hand (v5.80): indefinite or masdar uses, not a lost article
AR_OK={'لأحداث','لأعلى','لإجراءات','لإدارة','لإنشاء','لتخزين','لتغيير','لتقرير','لحفظ','لسرعة','لشبكة','لعالم','لعرض','لفتح','لمرة','لمزامنة','لنظام','لواجهة'}
# real reduplications (not stutters), reviewed by hand
REDUP_OK={'ig':{'ngwa','nso','anụnụ','agwụ',"n'akụkụ",'iche'}}
dups={}
for l in L:
    if l=='en': continue
    try: d=json.load(open(f'public/i18n/{l}.json'))
    except: continue
    for k,v in d.items():
        w=[x for x in re.split(r'[\s،,.;:!?؟()«»"]+',str(v)) if x]
        nw=[re.sub(r'^(و)?(ال)?','',x) if l=='ar' else x for x in w]
        if any(a==b and len(a)>1 and not a.isdigit() and a not in REDUP_OK.get(l,()) for a,b in zip(nw,nw[1:])):
            dups.setdefault(l,[]).append(k)
    if l=='ar':
        words=set(x for v in d.values() for x in re.split(r'[\s،,.;:!?؟()«»"]+',str(v)))
        for k,v in d.items():
            for x in re.split(r'[\s،,.;:!?؟()«»"]+',str(v)):
                if len(x)>3 and x[0]=='ل' and not x.startswith('لل') and x[1:] and ('ال'+x[1:]) in words and x not in AR_OK:
                    AR_DEFECTS.append((k,x))
# 4+ identical tokens in a row is a defect in every language, allowlist or not
RUN4=[]
for l2 in L:
    if l2=='en': continue
    try: d2=json.load(open(f'public/i18n/{l2}.json'))
    except: continue
    for k,v in d2.items():
        w=[x for x in re.split(r'[\s,.;:!?()«»"]+',str(v)) if x]
        run=1
        for a,b in zip(w,w[1:]):
            run=run+1 if a==b else 1
            if run>=4 and not a.isdigit(): RUN4.append((l2,k)); break
print('strings with a token repeated 4+ times:',len(RUN4),RUN4[:5])
if RUN4: raise SystemExit('FAIL: 4+ repeated token')
print('adjacent-duplicate-word strings per language:',{l:len(v) for l,v in dups.items()})
print('ar duplicate samples:',[(k,) for k in dups.get('ar',[])[:5]])
print('ar lost-article candidates:',sorted(set(x for _,x in AR_DEFECTS)))
if dups.get('ar') or AR_DEFECTS:
    raise SystemExit('FAIL: Arabic quality guard')

# --- structural: every language file must parse and carry no control characters ---
import glob,os
PARSEBAD=[]
for f in sorted(glob.glob('public/i18n/*.json')):
    b=os.path.basename(f)
    try:
        dd=json.load(open(f))
        if any(('\n' in k or '\r' in k or '\t' in k) for k in dd): PARSEBAD.append((b,'control char in key'))
        elif any(isinstance(v,str) and ('\n' in v or '\r' in v or '\t' in v) for v in dd.values()): PARSEBAD.append((b,'control char in value'))
    except Exception as e: PARSEBAD.append((b,str(e)[:60]))
print('unparseable or corrupt language files:',PARSEBAD)
if PARSEBAD: raise SystemExit('FAIL: language file corrupt')

# --- brand guard (v5.85): own product and brand names stay Latin in every language ---
# Key side: whole word, case-insensitive (so cortex:// counts as the name).
# Value side: the name may carry a short grammatical affix (up to 4 word chars), e.g. CORTEXin, CORTEX'e.
BR=["Visual Studio","Developer Studio","CORTEX","DATUM","AETHON","LUCID","PRISM","EON","SENTRIX","FORGE","REDLINE","ORION","REGEN"]
def name_in_key(n,k): return re.search(r'(?<![A-Za-z])'+n+r'(?![A-Za-z])',k,re.I)
def name_in_val(n,v): return re.search(r'(?<![A-Za-z])'+n+r"(?:[\w'\u2019]{1,4})?(?![A-Za-z])",v,re.I) or re.search(r'(?<![A-Za-z])[A-Za-z]{1,4}'+n+r'(?![A-Za-z])',v,re.I)
BRBAD=[]
for f in glob.glob('public/i18n/*.json'):
    l3=os.path.basename(f)[:-5]
    if l3 in('index','notice','en'): continue
    d3=json.load(open(f))
    for k,v in d3.items():
        if isinstance(v,str) and any(name_in_key(n,k) and not name_in_val(n,v) for n in BR): BRBAD.append((l3,k[:40]))
CORTEXBAD=[b for b in BRBAD if b[1].lower().find('cortex')>=0]
print('brand-name guard violations:',len(BRBAD),BRBAD[:5])
print('  of which CORTEX keys:',len(CORTEXBAD))
if BRBAD: raise SystemExit('FAIL: brand name translated away ('+str(len(BRBAD))+' strings)')

# --- scheme guard (v5.85): the cortex:// address scheme stays exactly cortex:// ---
SCHEMEBAD=[]
for f in glob.glob('public/i18n/*.json'):
    l4=os.path.basename(f)[:-5]
    if l4 in('index','notice','en'): continue
    d4=json.load(open(f))
    for k,v in d4.items():
        if isinstance(v,str) and 'cortex://' in k and 'cortex://' not in v: SCHEMEBAD.append((l4,k[:40]))
print('cortex:// scheme violations:',len(SCHEMEBAD),SCHEMEBAD[:5])
if SCHEMEBAD: raise SystemExit('FAIL: cortex:// scheme mangled')

# --- duplicate-name guard (v5.86): a value must not carry the name more times than its key ---
DUPBAD=[]
for f in glob.glob('public/i18n/*.json'):
    l5=os.path.basename(f)[:-5]
    if l5 in('index','notice','en'): continue
    d5=json.load(open(f))
    for k,v in d5.items():
        if isinstance(v,str) and len(re.findall(r'cortex',v,re.I))>len(re.findall(r'cortex',k,re.I)): DUPBAD.append((l5,k[:40]))
print('duplicated-name violations:',len(DUPBAD),DUPBAD[:5])
WRAPBAD=[(os.path.basename(f)[:-5],k[:30]) for f in glob.glob('public/i18n/*.json') for k,v in json.load(open(f)).items() if isinstance(v,str) and ('\u2066' in v or '\u2069' in v)]
print('hand-wrapped bidi isolates in language files:',len(WRAPBAD),WRAPBAD[:3])
if WRAPBAD: raise SystemExit('FAIL: bidi wrap belongs in src/i18n.js, not in the JSON')
if DUPBAD: raise SystemExit('FAIL: name duplicated in a value')

# --- v5.101 locale-load test: every language the app lists must have a real file ---
_IDX=json.load(open('public/i18n/index.json'))
BOOT=[]
for _l in L:
    if _l=='en': continue
    _p='public/i18n/%s.json'%_l
    if not os.path.exists(_p): BOOT.append((_l,'no file')); continue
    _d=json.load(open(_p))
    if not _d: BOOT.append((_l,'empty'))
    elif 'Settings' not in _d: BOOT.append((_l,'no Settings key'))
if set(_IDX['languages'])!=set(L): BOOT.append(('index.json','language list disagrees with LANGS'))
print('locale-load test failures:',len(BOOT),BOOT[:5])
if BOOT: raise SystemExit('FAIL: a listed language cannot load')

# --- v5.102 register scan: one form per language, flagged when the other appears ---
# Marker check, not comprehension. German is compared case-sensitively because
# lowercase "sie" means "they"; every other language is compared lowercased.
REG = {
 'de':(['Sie','Ihnen','Ihr','Ihre','Ihren','Ihrem','Ihres'],['du','dich','dir','dein','deine','deinen','deinem','deiner'],True),
 'nl':(['u','uw','uwe'],['je','jij','jouw','jou'],False),
 'fr':(['vous','votre','vos'],['tu','ton','ta','tes','toi'],False),
 'es':(['usted','ustedes'],['tu','tus','te','ti'],False),
 # 'suo','sua' removed: they are possessives ("il suo mondo"), not the formal address form;
 # they false-positived on a correctly informal Italian string.
 'it':(['lei'],['tu','tuo','tua','tuoi','tue'],False),
 'pt':(['voce','voces'],['tu','teu','tua'],False),
 'ru':(['вы','вас','вам','ваш','ваша','ваше','ваши'],['ты','тебя','тебе','твой','твоя','твое','твои'],False),
 'uk':(['ви','вас','вам','ваш','ваша','ваші'],['ти','тебе','тобі','твій','твоя','твої'],False),
 'pl':(['pan','pani'],['ty','cie','ci','twoj','twoja','twoje'],False),
 'tr':(['siz','sizin','size'],['sen','senin','sana'],False),
 'id':(['anda'],['kamu','kau'],False),
 'hi':(['आप','आपका','आपकी'],['तुम','तू','तुम्हारा'],False),
 # 'on' removed: it is an ordinary Hungarian word and also appears as a UI label ("ON"),
 # so it false-positived; 'onne' is the real formal pronoun.
 'hu':(['onne'],['te','neked','teged'],False),
 'sv':(['ni','er'],['du','dig','din'],False),
 'cs':(['vy','vas','vam'],['ty','te','ti','tvuj'],False),
}
def _toks(v):
    out=[]; cur=''
    for ch in v:
        if ch.isalnum():
            cur+=ch
        else:
            if cur: out.append(cur); cur=''
    if cur: out.append(cur)
    return out
REGREP=[]
for _l,(_F,_I,_cs) in REG.items():
    _p='public/i18n/%s.json'%_l
    if not os.path.exists(_p): continue
    _d=json.load(open(_p)); fc=0; ic=0; fk=0; ik=0
    Fs=set(_F); Is=set(_I)
    for k,v in _d.items():
        if not isinstance(v,str): continue
        t=_toks(v)
        if not _cs:
            t=[w.lower() for w in t]
            Fs={x.lower() for x in _F}; Is={x.lower() for x in _I}
        f=sum(1 for w in t if w in Fs); i=sum(1 for w in t if w in Is)
        fc+=f; ic+=i
        if f and not i: fk+=1
        if i and not f: ik+=1
    dom='formal' if fc>ic else 'informal'
    minority=fk if dom=='informal' else ik
    REGREP.append((_l,dom,fc,ic,minority))
print('register scan (lang, dominant, formal tokens, informal tokens, strings in the minority form):')
for r in sorted(REGREP,key=lambda x:-x[4]):
    if r[4]: print('  ',r)

# --- v5.105 register hard gate + string-count floors ---
# A register pass only means something if it cannot be satisfied by deleting strings,
# so each language has a recorded key-count floor, and a language that has been
# converted must have zero strings in the minority form.
# Languages whose register is settled: the expected form, and the minimum number of
# markers of that form, so the check cannot be satisfied by deleting strings.
REG_EXPECT = {'de':'informal','nl':'informal','it':'informal','hu':'informal',
              'fr':'formal','ru':'formal','uk':'formal','id':'formal'}
REG_MIN = {'de':(50,'informal'), 'nl':(60,'informal'), 'it':(35,'informal'), 'hu':(1,'informal'),
           'fr':(60,'formal'), 'ru':(20,'formal'), 'uk':(25,'formal'), 'id':(60,'formal')}
REG_FAIL = []
for _l in sorted(REG_EXPECT):
    _row = [r for r in REGREP if r[0] == _l]
    if not _row:
        REG_FAIL.append('%s: no register data' % _l); continue
    _l2, _dom, _fc, _ic, _min = _row[0]
    _want = REG_EXPECT[_l]
    _got = _fc if _want == 'formal' else _ic
    if _dom != _want:
        REG_FAIL.append('%s: dominant register is %s, expected %s' % (_l, _dom, _want))
    if _min:
        REG_FAIL.append('%s: %d strings still in the other register' % (_l, _min))
    _floor, _form = REG_MIN.get(_l, (0, _want))
    if _got < _floor:
        REG_FAIL.append('%s: only %d %s markers, minimum %d (strings may have been stripped)' % (_l, _got, _form, _floor))
_floors = json.load(open('scripts/i18n_floors.json'))
for _l, _f in _floors.items():
    _p = 'public/i18n/%s.json' % _l
    if not os.path.exists(_p):
        REG_FAIL.append('%s: file missing' % _l); continue
    _n = len(json.load(open(_p)))
    if _n < _f:
        REG_FAIL.append('%s: %d keys, floor is %d (strings may have been stripped)' % (_l, _n, _f))
print('register hard gate failures:', len(REG_FAIL), REG_FAIL)
if REG_FAIL: raise SystemExit(1)

# --- v5.109 untranslated-string check ---
# The dictionary key IS the English source string (t() falls back to the key).
# Two signals are reliable enough to fail on:
#   1. a value identical to its key (the string was never translated)
#   2. three or more consecutive source words carried over in the same order
#      (a whole English phrase left inside a translated string)
# The softer signal - one English content word that appears once in the locale - is a
# report, not a failure: every language borrows words ("Multiplayer" in German,
# "accent" in French, "apps" in Portuguese), and a rule that cannot tell a loanword
# from a leftover must not fail the build.
BRAND_OK = set("""cortex datum aethon lucid prism eon sentrix forge redline orion regen
visual studio developer api https http json m3u m3u8 apk pwa totp mfa csp url html css
sdk gpu cpu id wifi pdf png svg mp4 zip windows android linux mac chrome firefox ios
duckduckgo google github drive cloudflare slack notion linear openai whatsapp telegram
emoji demo local html5 utf genesis plaza crimson arena marketplace applet builder cloud
identity sync""".split())
def _words(s):
    out=[]; cur=''
    for ch in s:
        if ch.isalpha():
            cur+=ch
        else:
            if cur: out.append(cur); cur=''
    if cur: out.append(cur)
    return out
HARD_LEFT = []
SOFT_LEFT = []
for _f in sorted(glob.glob('public/i18n/*.json')):
    _l = os.path.basename(_f)[:-5]
    if _l in ('en', 'index', 'notice'):
        continue
    _d = json.load(open(_f))
    _soft = []
    for k, v in _d.items():
        if not isinstance(v, str) or not v.strip():
            continue
        _vs = v.strip()
        _proper = all((not w[0].isalpha()) or w[0].isupper() or w.isupper() for w in _vs.split())
        if _vs == k.strip() and len(_vs) > 12 and not _proper and '://' not in _vs:
            HARD_LEFT.append((_l, 'identical', k[:60]))
            continue
        # only ordinary lowercase English words count toward a carried-over phrase;
        # brand and product names (CORTEX, Developer Studio) stay English on purpose.
        kw = [(w.lower() if (w[:1].islower() and w.lower() not in BRAND_OK) else None) for w in _words(k)]
        vw = [w.lower() for w in _words(v)]
        run = 0
        for w in vw:
            run = run + 1 if (run < len(kw) and kw[run] is not None and w == kw[run]) else 0
            if run >= 3:
                HARD_LEFT.append((_l, 'phrase', v[:60]))
                break
print('untranslated strings (identical to key, or 3+ source words in a row):', len(HARD_LEFT))
for _l, _why, _t in HARD_LEFT[:12]:
    print('  %-6s %-9s %s' % (_l, _why, _t))
# Report only for now: this class is fixed language by language in the language pass,
# and it becomes a hard failure once the count reaches zero, the same way the register
# gate did after German was consistently du.
json.dump(HARD_LEFT, open('/tmp/untranslated.json','w'), ensure_ascii=False, indent=1)

# --- corpus floor (rule: a scan that finds zero values must fail, not pass) -------------------
# Floors are the current corpus size rounded down. A run that walks fewer files or values than
# this did not scan the corpus, so its "clean" result means nothing and it must exit non-zero.
import glob as _glob, os as _os, json as _json
_FILES = [f for f in _glob.glob('public/i18n/*.json')
          if _os.path.basename(f) not in ('index.json', 'notice.json')]
_VALUES = sum(len(_json.load(open(f))) for f in _FILES)
FLOOR_FILES, FLOOR_VALUES = 95, 100000
print('corpus walked: %d locale files, %d values (floors %d files / %d values)' % (len(_FILES), _VALUES, FLOOR_FILES, FLOOR_VALUES))
if len(_FILES) < FLOOR_FILES or _VALUES < FLOOR_VALUES:
    raise SystemExit('CORPUS FLOOR NOT MET: walked %d files / %d values, floors are %d / %d' % (len(_FILES), _VALUES, FLOOR_FILES, FLOOR_VALUES))
