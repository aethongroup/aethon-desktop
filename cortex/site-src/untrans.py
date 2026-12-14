# Translate the untranslated-English class: values that are still the English key, or carry a
# three-word English phrase. Accept a candidate only if it stops tripping the same two tests,
# keeps every brand name, keeps a scheme:// token and keeps placeholders. Anything refused stays
# in the class as a visible gap - it never becomes an exemption.
import json, os, re, subprocess, sys, time

BRAND = re.compile(r'\b(CORTEX|DATUM|AETHON|LUCID|PRISM|EON|SENTRIX|FORGE|REDLINE|ORION|REGEN|Visual Studio|Developer Studio)\b')
TOKEN = re.compile(r'(\{?\d+\}?|%[sd]|Ctrl\+\w|Alt\+\w|Shift\+\w|TOTP|HTTPS?|API|JSON|URL|SDK|MFA)\b')
BRAND_OK = set("""cortex datum aethon lucid prism eon sentrix forge redline orion regen
visual studio developer api https http json m3u m3u8 apk pwa totp mfa csp url html css
sdk gpu cpu id wifi pdf png svg mp4 zip windows android linux mac chrome firefox ios
duckduckgo google github drive cloudflare slack notion linear openai whatsapp telegram
emoji demo local html5 utf genesis plaza crimson arena marketplace applet builder cloud
identity sync""".split())

def words(s):
    out, cur = [], ''
    for ch in s:
        if ch.isalpha(): cur += ch
        else:
            if cur: out.append(cur); cur = ''
    if cur: out.append(cur)
    return out

def still_untranslated(k, v):
    vs = v.strip()
    proper = all((not w[0].isalpha()) or w[0].isupper() or w.isupper() for w in vs.split())
    if vs == k.strip() and len(vs) > 12 and not proper and '://' not in vs:
        return 'identical'
    kw = [(w.lower() if (w[:1].islower() and w.lower() not in BRAND_OK) else None) for w in words(k)]
    vw = [w.lower() for w in words(v)]
    run = 0
    for w in vw:
        run = run + 1 if (run < len(kw) and kw[run] is not None and w == kw[run]) else 0
        if run >= 3: return 'phrase'
    return None

def keeps(key, out):
    for b in set(BRAND.findall(key)):
        if b not in out: return 'brand %s lost' % b
    if '://' in key and '://' not in out: return 'scheme lost'
    for t in set(TOKEN.findall(key)):
        if t not in out: return 'token %s lost' % t
    return None

items = json.load(open('/tmp/untranslated.json'))
by = {}
for loc, why, k in items: by.setdefault(loc, []).append(k)
want = [a for a in sys.argv[1:] if not a.startswith('-')]
summary = {}
for loc in (want or sorted(by)):
    keys = by.get(loc, [])
    if not keys: continue
    d = json.load(open('public/i18n/%s.json' % loc))
    todo = [k for k in keys if isinstance(d.get(k), str)]
    # Names the product so datum-tr books this spend to CORTEX instead of the shared unnamed bucket.
    payload = json.dumps({"product": "cortex", "source": "en", "target": loc, "strings": todo, "model": "llama"})
    open('/tmp/_un.json', 'w').write(payload)
    j = {'results': []}
    for attempt in range(3):
        r = subprocess.run(['curl', '-s', '-m', '150', '-X', 'POST',
                            'https://datum-tr.aethongroup.workers.dev/translate-instruct',
                            '-H', 'content-type: application/json', '-d', '@/tmp/_un.json'],
                           capture_output=True, text=True)
        try:
            j = json.loads(r.stdout); break
        except Exception:
            if attempt == 2: print(loc, 'CALL FAILED', r.stdout[:100])
            else: time.sleep(4)
    acc = nul = rej = 0
    for res in j.get('results', []):
        k, out = res.get('in'), res.get('out')
        if k not in d: continue
        if not out: nul += 1; continue
        why = still_untranslated(k, out) or keeps(k, out)
        if why: rej += 1; continue
        d[k] = out; acc += 1
    if acc:
        json.dump(d, open('public/i18n/%s.json' % loc, 'w'), ensure_ascii=False, indent=1, sort_keys=True)
    summary[loc] = {'todo': len(todo), 'accepted': acc, 'null': nul, 'rejected': rej}
    print(loc, summary[loc], flush=True)
json.dump(summary, open('/tmp/untrans-run-%d.json' % int(time.time()), 'w'), ensure_ascii=False, indent=1)
