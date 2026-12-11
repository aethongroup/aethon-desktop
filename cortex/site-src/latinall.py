
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import json, glob, os, re, sys
# Latin-leftover gate for the locales that carry reach.
# Rule: in a non-Latin-script locale, a Latin-script token is a defect unless it is one of
# the categories below, each of which is legitimate on purpose.
ALLOW_TOKENS = {
    # the example URL used in the "site address" field
    'youm7': 'example domain in the placeholder text', 'com': 'part of youm7.com',
    # the API contract path quoted from the server docs
    'auth': 'part of POST /v1/auth/session', 'session': 'part of POST /v1/auth/session',
    # a radio standard's proper name, written in Latin in every language
    'bluetooth': 'proper noun, radio standard',
    # unit and platform notation
    'bit': 'part of "64-bit"', 'pwa': 'technical acronym', 'iframe': 'HTML element name',
    'amoled': 'display technology proper name', 'smartscreen': 'Windows feature name',
    # AETHON's own app and product names, which stay Latin by the brand rule
    'creator': 'AETHON app name', 'pro': 'AETHON plan name', 'office': 'AETHON app name',
    'hub': 'part of Office Hub', 'science': 'AETHON app name', 'lab': 'part of Science Lab',
    'commerce': 'AETHON demo world name', 'education': 'AETHON demo world name',
    'orbit': 'AETHON app name', 'fit': 'AETHON app name', 'pin': 'AETHON feature name',
    'avatar': 'AETHON feature name', 'hotspot': 'feature name', 'internet': 'proper noun',
    'localhost': 'technical hostname', 'cortex': 'brand', 'datum': 'brand', 'aethon': 'brand',
    'visual': 'part of Visual Studio', 'studio': 'part of Visual Studio', 'developer': 'part of Developer Studio',
    'api': 'technical acronym', 'https': 'technical acronym', 'http': 'technical acronym',
    'json': 'file format', 'm3u': 'file format', 'm3u8': 'file format', 'apk': 'file format',
    'html': 'technical acronym', 'css': 'technical acronym', 'url': 'technical acronym',
    'totp': 'technical acronym', 'mfa': 'technical acronym', 'csp': 'technical acronym',
    'sdk': 'technical acronym', 'gpu': 'technical acronym', 'cpu': 'technical acronym',
    'wifi': 'technical acronym', 'pdf': 'file format', 'png': 'file format', 'svg': 'file format',
    'zip': 'file format', 'windows': 'product name', 'android': 'product name', 'linux': 'product name',
    'mac': 'product name', 'chrome': 'product name', 'firefox': 'product name', 'ios': 'product name',
    'demo': 'label that stays Latin by design', 'local': 'label that stays Latin by design',
    'ctrl': 'keyboard key', 'alt': 'keyboard key', 'shift': 'keyboard key', 'enter': 'keyboard key',
    'esc': 'keyboard key', 'tab': 'keyboard key', 'post': 'HTTP method', 'get': 'HTTP method',
    'mfa_encryption_key': 'env var name',
    'example': 'part of the https://api.example.com placeholder',
    'v': 'part of the /v1/ API path quoted from the server contract',
    'network': "AETHON's Network directory, a feature name",
    'freemium': 'plan name used as a loanword in Korean',
    'worker': 'Cloudflare Worker, the product the setting configures',
    'cloud': 'part of the CORTEX Cloud app name',
    'sync': 'part of the CORTEX Cloud Identity & Sync product name',
    'identity': 'part of the CORTEX Cloud Identity & Sync product name',
    'fajr': 'name of the dawn prayer',
}
TECH = re.compile(r'^([A-Z]{2,}(_[A-Z0-9]+)+|[A-Z]{3,}$|[a-z]+(\.[a-z]{2,})+$|v\d+$|XXXX([-X]+)?$|[A-Za-z]+-[0-9A-F]{4,}$)')
LAT = re.compile(r"[A-Za-z][A-Za-z0-9'\-]{1,}")
# reach = the non-Latin-script locales that carry reach
REACH = ['ar', 'hi', 'ru', 'uk', 'el', 'he', 'fa', 'ur', 'th', 'yi', 'ps', 'sd', 'ja', 'ko', 'zh-CN', 'zh-TW']
report = {}
for f in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    l = os.path.basename(f)[:-5]
    # every locale, not just the reach list: the locale set is decided by script balance
    d = json.load(open(f))
    lat = oth = 0
    for v in d.values():
        if isinstance(v, str):
            lat += sum(1 for c in v if 'a' <= c.lower() <= 'z')
            oth += sum(1 for c in v if c.isalpha() and not c.isascii())
    if oth <= lat:
        continue
    hits = []
    for k, v in d.items():
        if not isinstance(v, str):
            continue
        for tok in LAT.findall(v):
            t = tok.strip("-'’.\\u2019")
            if not t or t.lower() in ALLOW_TOKENS:
                continue
            if TECH.match(t):
                continue
            if t.isupper() and len(t) <= 5:
                continue
            hits.append((k, t, v[:90]))
    report[l] = hits
print('reach non-Latin locales, Latin leftovers after the explicit allowlist:')
for l in REACH:
    if l in report:
        print('  %-6s %3d' % (l, len(report[l])))
print('total:', sum(len(v) for v in report.values()))
json.dump(report, open('/tmp/merge/latinall.json', 'w'), ensure_ascii=False, indent=1)
# Locked at zero. A new Latin leftover in one of these fails the build; the rest of the
# reach set stays a report until its worklist is fixed, and then joins this list.
HARD_LOCALES = ['ja', 'ko', 'zh-CN', 'zh-TW', 'ru', 'hi', 'ar']
fails = [(l, len(report[l])) for l in HARD_LOCALES if l in report and report[l]]
print('hard-gated at zero:', HARD_LOCALES)
print('hard failures:', fails)
if fails:
    raise SystemExit(1)
if len(sys.argv) > 1 and sys.argv[1] == 'show':
    for l, hits in report.items():
        print('==', l)
        for k, t, v in hits:
            print('   [%s] %s' % (t, v))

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
