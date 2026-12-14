# Translate the keys that are absent from a locale file, with three independent checks per value:
#   1. script check  - the value must be written in the script that locale already uses
#   2. token check   - brand names, scheme tokens, placeholders and numbers survive
#   3. back-translation - the endpoint's English back-translation must share a word root with the
#      source key. The translator's own gate is not trusted; it has passed wrong-sense values before.
# A rejected candidate is not written: the key stays absent and stays counted.
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import json, os, re, subprocess, sys, time, difflib

BRAND = re.compile(r'\b(CORTEX|DATUM|AETHON|LUCID|PRISM|EON|SENTRIX|FORGE|REDLINE|ORION|REGEN|Visual Studio|Developer Studio|WORLD|NETWORK|IDENTITY|CREATOR|MARKET)\b')
ALLOW_LATIN = set("""cortex datum aethon lucid prism eon sentrix forge redline orion regen world network
identity creator market visual studio developer api https http json url sdk totp mfa csp html css
id tv app apps studio code id ui gpu cpu wifi pdf png svg mp4 zip windows android linux mac chrome
firefox ios duckduckgo google github drive cloudflare slack notion linear openai whatsapp telegram
emoji demo local utf genesis plaza crimson arena marketplace applet builder cloud sync totp json
m3u m3u8 apk pwa www ok v s ms gb mb kb tb px""".split())
LAT = re.compile(r"[A-Za-z][A-Za-z'\-]*")
TOK = re.compile(r'(\{?\d+\}?|%[sd]|Ctrl\+\w|Alt\+\w|Shift\+\w|TOTP|HTTPS?|API|JSON|URL|SDK|MFA)')

def scripts_of(v):
    """which writing systems a value uses, coarsely: latin, or the script of its non-ASCII letters"""
    out = set()
    for ch in v:
        o = ord(ch)
        if ch.isalpha():
            if o < 128: out.add('latin')
            elif 0x0590 <= o <= 0x05FF: out.add('hebrew')
            elif 0x0600 <= o <= 0x06FF or 0x0750 <= o <= 0x077F: out.add('arabic')
            elif 0x0900 <= o <= 0x097F: out.add('devanagari')
            elif 0x0980 <= o <= 0x09FF: out.add('bengali')
            elif 0x0A00 <= o <= 0x0A7F: out.add('gurmukhi')
            elif 0x0A80 <= o <= 0x0AFF: out.add('gujarati')
            elif 0x0B80 <= o <= 0x0BFF: out.add('tamil')
            elif 0x0C00 <= o <= 0x0C7F: out.add('telugu')
            elif 0x0C80 <= o <= 0x0CFF: out.add('kannada')
            elif 0x0D00 <= o <= 0x0D7F: out.add('malayalam')
            elif 0x0D80 <= o <= 0x0DFF: out.add('sinhala')
            elif 0x0E00 <= o <= 0x0E7F: out.add('thai')
            elif 0x0E80 <= o <= 0x0EFF: out.add('lao')
            elif 0x1000 <= o <= 0x109F: out.add('myanmar')
            elif 0x10A0 <= o <= 0x10FF: out.add('georgian')
            elif 0x0530 <= o <= 0x058F: out.add('armenian')
            elif 0x1200 <= o <= 0x137F: out.add('ethiopic')
            elif 0x3040 <= o <= 0x30FF: out.add('japanese')
            elif 0x4E00 <= o <= 0x9FFF: out.add('han')
            elif 0xAC00 <= o <= 0xD7AF: out.add('hangul')
            elif 0x0400 <= o <= 0x04FF: out.add('cyrillic')
            elif 0x0370 <= o <= 0x03FF: out.add('greek')
            else: out.add('other')
    return out

def roots(w):
    w = w.lower().strip("'’-")
    return w[:4] if len(w) >= 4 else w

def repair_brand(key, out, back):
    """Put the Latin brand back where the model transliterated it.

    The rule is that CORTEX, DATUM and the rest stay Latin in every language, and the translator
    transliterates them (КОРТЕКС, كورتكس). The back-translation usually keeps the transliteration,
    so the brand can be found by comparing word positions, or by similarity when the word counts
    differ. Returns the repaired value, or None when the brand cannot be located.
    """
    brands = BRAND.findall(key)
    if not brands:
        return out
    fixed = out
    for b in brands:
        if b in fixed:
            continue
        ow, bw = fixed.split(), (back or '').split()
        hit = None
        if len(ow) == len(bw):
            for i, w in enumerate(bw):
                if difflib.SequenceMatcher(None, b.lower(), w.lower()).ratio() >= 0.45:
                    hit = i; break
        if hit is None:
            best, bestr = None, 0.0
            for i, w in enumerate(ow):
                r = difflib.SequenceMatcher(None, b.lower(), w.lower()).ratio()
                if r > bestr: best, bestr = i, r
            if best is not None and bestr >= 0.45: hit = best
        if hit is None:
            return None
        fixed = ' '.join(ow[:hit] + [b] + ow[hit+1:])
    return fixed


def validate(key, out, back, locale_scripts):
    if not out or not out.strip(): return 'empty'
    if out.strip() == key.strip(): return 'identical'
    # 1. script
    sc = scripts_of(out)
    latin_only = sc == {'latin'}
    if not latin_only and not (sc & locale_scripts): return 'wrong script %s' % sorted(sc)
    if latin_only and locale_scripts and 'latin' not in locale_scripts:
        # a non-Latin locale must not come back with a purely Latin value unless every Latin word
        # is a brand or technical token we allow through
        leftover = [w for w in LAT.findall(out) if w.lower() not in ALLOW_LATIN and not (w.isupper() and len(w) <= 5)]
        if leftover: return 'latin leftover %s' % leftover[:2]
    # 2. tokens
    for b in set(BRAND.findall(key)):
        if b not in out: return 'brand %s lost' % b
    if '://' in key and '://' not in out: return 'scheme lost'
    for t in set(TOK.findall(key)):
        if t not in out: return 'token %s lost' % t
    # 3. back-translation has to agree with the source. A shared word root is the strong test; for
    # short labels the root often moves under transliteration ("KORTEKS AYDI" for "CORTEX ID"), so a
    # label of three words or fewer may also pass on string similarity of 0.5 or more. Anything
    # longer needs the root, which is what caught the wrong-sense values in the earlier batch.
    if back:
        kr = {roots(w) for w in re.findall(r"[A-Za-z][A-Za-z'\-]+", key) if len(w) > 2}
        br = {roots(w) for w in re.findall(r"[A-Za-z][A-Za-z'\-]+", back) if len(w) > 2}
        if kr and br and not (kr & br):
            short = len(key.split()) <= 3
            sim = difflib.SequenceMatcher(None, key.lower(), back.lower()).ratio()
            if not (short and sim >= 0.5):
                return 'back-translation disagrees (%s)' % back[:40]
    else:
        return 'no back-translation'
    return None

files = [f for f in sorted(os.listdir('public/i18n')) if f.endswith('.json') and f not in ('index.json', 'notice.json')]
D = {f[:-5]: json.load(open('public/i18n/' + f)) for f in files}
uni = set()
for d in D.values(): uni |= set(d)
# the locale's own script profile, taken from values it already has
prof = {}
for l, d in D.items():
    acc = set()
    for v in d.values():
        if isinstance(v, str): acc |= scripts_of(v)
    prof[l] = acc

want = [a for a in sys.argv[1:] if not a.startswith('-')]
apply = '--apply' in sys.argv
summary = {'calls': 0, 'cached': 0, 'accepted': 0, 'null': 0, 'rejected': 0, 'reasons': {}, 'locales': {}}
for loc in want:
    d = D[loc]
    todo = [k for k in sorted(uni) if k not in d]
    if not todo: continue
    acc = nul = rej = 0; reasons = {}
    for i in range(0, len(todo), 200):
        batch = todo[i:i+200]
        # Names the product so datum-tr books this spend to CORTEX instead of the shared unnamed bucket.
        payload = json.dumps({"product": "cortex", "source": "en", "target": loc, "strings": batch, "model": "llama"})
        open('/tmp/_um.json', 'w').write(payload)
        t0 = time.time(); j = {'results': []}
        for attempt in range(3):
            r = subprocess.run(['curl', '-s', '-m', '150', '-X', 'POST',
                                'https://datum-tr.aethongroup.workers.dev/translate-instruct',
                                '-H', 'content-type: application/json', '-d', '@/tmp/_um.json'],
                               capture_output=True, text=True)
            try: j = json.loads(r.stdout); break
            except Exception:
                if attempt == 2: print(loc, 'CALL FAILED', r.stdout[:100], flush=True)
                else: time.sleep(4)
        dt = time.time() - t0
        summary['calls'] += 1
        if any(r.get('cached') for r in j.get('results', [])): summary['cached'] += 1
        for res in j.get('results', []):
            k, out, back = res.get('in'), res.get('out'), res.get('back')
            if k not in uni: continue
            if not out: nul += 1; continue
            repaired = repair_brand(k, out, back)
            if repaired is None:
                rej += 1; reasons['brand could not be located'] = reasons.get('brand could not be located', 0) + 1
                continue
            out = repaired
            why = validate(k, out, back, prof[loc])
            if why:
                rej += 1; reasons[why.split(' (')[0]] = reasons.get(why.split(' (')[0], 0) + 1
                continue
            if apply: d[k] = out
            acc += 1
    if apply and acc:
        json.dump(d, open('public/i18n/%s.json' % loc, 'w'), ensure_ascii=False, indent=1, sort_keys=True)
    summary['accepted'] += acc; summary['null'] += nul; summary['rejected'] += rej
    for k2, v2 in reasons.items(): summary['reasons'][k2] = summary['reasons'].get(k2, 0) + v2
    summary['locales'][loc] = {'todo': len(todo), 'accepted': acc, 'null': nul, 'rejected': rej}
    print('%s todo=%d accepted=%d null=%d rejected=%d %s' % (loc, len(todo), acc, nul, rej, reasons if reasons else ''), flush=True)
print(json.dumps({k: v for k, v in summary.items() if k != 'locales'}, ensure_ascii=False))
