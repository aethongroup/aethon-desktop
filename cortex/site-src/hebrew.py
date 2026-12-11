# Hard gate: Hebrew interface text carries no niqqud (vowel points) and no cantillation marks.
# Hebrew UIs are written unpointed. The he file arrived fully vocalised (176 values, e.g.
# "מִיקרוֹפוֹן", "מַצלֵמָה") because a model emitted dictionary-style pointed text. Range
# U+0591-U+05C7 covers cantillation, points, the dagesh, the rafe and the meteg.
# Yiddish (yi) is NOT checked here: it uses its own pointing conventions on purpose.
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

POINTS = re.compile(r'[\u0591-\u05c7]')
hits = []
for f in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    l = os.path.basename(f)[:-5]
    if l in ('index', 'notice'):
        continue
    d = json.load(open(f))
    for k, v in d.items():
        if not isinstance(v, str):
            continue
        if l == 'he' and POINTS.search(v):
            hits.append((l, k[:40], v[:60]))
        elif l != 'he' and POINTS.search(v):
            # niqqud outside Hebrew: only a defect when the value has no Hebrew letters
            if not re.search(r'[\u05d0-\u05ea]', v):
                hits.append((l, k[:40], v[:60]))
print('pointed Hebrew values:', len(hits))
for h in hits[:15]:
    print('  %-6s %-42s %s' % h)
if hits:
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
