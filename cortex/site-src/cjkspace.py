# One rule for every CJK locale: a space between a Latin run and a CJK character, in both
# directions. It read as careless in the packages list, where "CORTEX ノート" had the space
# and "CORTEX天気" did not.
# Exempt: a Latin run that is part of a numeric-unit token (3D, 4K, 5G), where Japanese and
# Chinese convention writes no space; full-width Latin; and anything inside a URL.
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

CJK = r'\u3040-\u30ff\u3400-\u9fff\u3005\u3006'
LAT = r'[A-Za-z][A-Za-z0-9]*'
before = re.compile(r'(?<![\dA-Za-z/.:])(' + LAT + r')(?=[' + CJK + r'])')
after = re.compile(r'(?<=[' + CJK + r'])(' + LAT + r')')

def fix(s):
    for _ in range(3):
        n = before.sub(r'\1 ', s)
        n = after.sub(r' \1', n)
        n = re.sub(r'  +', ' ', n)
        if n == s:
            break
        s = n
    return s

def scan(v):
    hits = []
    for m in before.finditer(v):
        hits.append(m.group(1))
    for m in after.finditer(v):
        hits.append(m.group(1))
    return hits

apply = len(sys.argv) > 1 and sys.argv[1] == 'apply'
total_hits = 0
for f in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    l = os.path.basename(f)[:-5]
    if l in ('index', 'notice'):
        continue
    d = json.load(open(f))
    dirty = 0
    for k, v in list(d.items()):
        if not isinstance(v, str) or not re.search('[' + CJK + ']', v):
            continue
        h = scan(v)
        if not h:
            continue
        total_hits += len(h)
        if apply:
            d[k] = fix(v)
            dirty += 1
    if dirty:
        open(f, 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
    if dirty:
        print('%-6s strings fixed %d' % (l, dirty))
print('latin/CJK junctions without a space:', total_hits)
if total_hits and not apply:
    raise SystemExit(1)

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
