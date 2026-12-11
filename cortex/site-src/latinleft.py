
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
import json, glob, os, re
BRAND = set("""cortex datum aethon lucid prism eon sentrix forge redline orion regen
visual studio developer api https http json m3u m3u8 apk pwa totp mfa csp url html css
sdk gpu cpu id wifi pdf png svg mp4 zip windows android linux mac chrome firefox ios
duckduckgo google github drive cloudflare slack notion linear openai whatsapp telegram
emoji demo local utf genesis plaza crimson arena marketplace applet builder cloud
identity sync freemium crypto online email server design panel menu format code media
video audio photo blog link chat file browser pixel hash token plugin cache buffer
runtime kernel desktop laptop gif jpeg network ecosystem iframe amoled ctrl alt shift enter esc tab post get put delete patch smartscreen quick""".split())
TECH = re.compile(r'^([A-Z]{2,}(_[A-Z0-9]+)+|[A-Z]{3,}$|[a-z]+\.[a-z]{2,}$|v\d+$|XXXX([-X]+)?$)')
LAT = re.compile(r"[A-Za-z][A-Za-z0-9'’\-]{1,}")
def script_mix(s):
    lat = sum(1 for c in s if 'a' <= c.lower() <= 'z')
    oth = sum(1 for c in s if c.isalpha() and not ('a' <= c.lower() <= 'z') and ord(c) < 0x2000)
    return lat, oth
rows = []
for f in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    l = os.path.basename(f)[:-5]
    if l in ('en', 'index', 'notice'):
        continue
    d = json.load(open(f))
    lat = oth = 0
    for v in d.values():
        if isinstance(v, str):
            a, b = script_mix(v); lat += a; oth += b
    if oth <= lat:
        continue          # Latin-script locale: rule does not apply
    hits = []
    for k, v in d.items():
        if not isinstance(v, str):
            continue
        for tok in LAT.findall(v):
            t = tok.strip("-'\u2019")
            if t.lower() in BRAND or t.lower().replace('-', '') in BRAND:
                continue
            if '://' in v and t in v.split('://', 1)[1]:
                continue
            if t.isupper() and len(t) <= 5:
                continue  # short acronyms and unit labels
            if TECH.match(t):
                continue  # env vars, paths, versions, placeholders
            hits.append((k, t, v[:80]))
    if hits:
        rows.append((l, len(hits), hits))
print('non-Latin locales with Latin leftovers:', len(rows), 'total hits:', sum(r[1] for r in rows))
for l, n, hits in sorted(rows, key=lambda x: -x[1]):
    print('== %s (%d)' % (l, n))
    for k, tok, v in hits[:8]:
        print('   [%s] %s' % (tok, v))
json.dump({l: h for l, n, h in rows}, open('/tmp/merge/latinleft.json', 'w'), ensure_ascii=False, indent=1)
