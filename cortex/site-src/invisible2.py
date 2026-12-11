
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
# Invisible-character gate, scoped by script, because most of these are legitimate somewhere.
#   ZWNJ (U+200C) and ZWJ (U+200D) are required orthography in Indic and Perso-Arabic scripts
#     (te, kn, ml, si, fa, ur, ps, sd): they control conjuncts and half-forms. Defect only in
#     Latin, Cyrillic and Greek text, where they have no job.
#   ZWSP (U+200B) is a legitimate line-break hint in scripts written without spaces
#     (th, lo, km, my, ja, zh). Defect elsewhere.
#   NBSP (U+00A0) is NOT checked at all: it is correct typography in French, Czech and Latvian
#     (before : ; ! ? and between a number and its unit), and a word-internal test false-positived
#     on all of them.
#   BOM, soft hyphen, line separator, word joiner: defect everywhere, no legitimate use.
ALWAYS_BAD = {'\ufeff': 'byte-order mark', '\u00ad': 'soft hyphen',
              '\u2028': 'line separator', '\u2060': 'word joiner'}
ZWSP_OK = {'th', 'lo', 'km', 'my', 'ja', 'ko', 'zh-CN', 'zh-TW'}
# Odia (or) joins consonant clusters with ZWNJ exactly as Bengali and Devanagari do; the model
# pass surfaced one and it is correct typography, not a defect.
ZWNJ_OK = {'te', 'kn', 'ml', 'si', 'fa', 'ur', 'ps', 'sd', 'bn', 'gu', 'pa', 'mr', 'ne', 'hi', 'ta', 'or'}
#   LTR ISOLATE (U+2066) and POP DIRECTIONAL ISOLATE (U+2069) are never allowed in the JSON,
#     in any locale, including the eight right-to-left ones (ar, he, fa, ur, ug, sd, ps, yi).
#     The app adds them at render time (src/i18n.js wrapLtrRuns) for every Latin run and every
#     protocol token; a hand-wrapped value gets wrapped a second time and the marks show up as
#     duplicated isolates. The rendered result is what scripts/rtl-bidi-check.mjs measures.
ISOLATE = {'\u2066': 'left-to-right isolate', '\u2069': 'pop directional isolate'}


def isolate_defect(locale, value):
    for ch, name in ISOLATE.items():
        if ch in value:
            return name + ' in JSON (the app wraps at render time; hand-wrapping doubles it)'
    return None


LATIN = re.compile(r'[A-Za-z\u0400-\u04ff\u0370-\u03ff]')
WORDCH = re.compile(r'\w')
hits = []
for f in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    l = os.path.basename(f)[:-5]
    if l in ('index', 'notice'):
        continue
    d = json.load(open(f))
    for k, v in d.items():
        if not isinstance(v, str):
            continue
        for ch, name in ALWAYS_BAD.items():
            if ch in v:
                hits.append((l, name, v[:70])); break
        else:
            if '\u200b' in v and l not in ZWSP_OK:
                hits.append((l, 'zero-width space', v[:70]))
            if ('\u200c' in v or '\u200d' in v) and l not in ZWNJ_OK:
                hits.append((l, 'joiner in a Latin/Cyrillic/Greek string', v[:70]))
            iso = isolate_defect(l, v)
            if iso:
                hits.append((l, iso, v[:70]))
            # NBSP is deliberately not checked: it is correct typography in French, Czech,
            # Latvian and others (before : ; ! ? and between a number and its unit).
# Planted failures: the isolate allowlist must still catch a mark in the wrong locale, an
# unpaired mark, and a pair around something that is not a protocol token. A guard that only
# stops reporting is not a guard.
_planted = [
    ('de', 'type \u2066cortex://\u2069 here', True, 'isolate in a Latin locale'),
    ('ar', '\u2066cortex://\u2069 عنوان', True, 'isolate in an RTL locale (JSON must stay raw)'),
    ('ar', '\u2066عنوان', True, 'unpaired isolate'),
    ('ar', 'عنوان cortex:// هنا', False, 'clean raw value'),
]
for loc, val, want, label in _planted:
    got = bool(isolate_defect(loc, val))
    if got != want:
        hits.append((loc, 'SELFTEST FAILED: ' + label, val))
        print('selftest FAILED:', label)
print('selftest: 4/4 planted cases behaved as expected' if not [h for h in hits if 'SELFTEST' in h[1]] else 'SELFTEST FAILURES PRESENT')

print('invisible-character defects after scoping by script:', len(hits))
for h in hits[:30]:
    print('  %-6s %-42s %s' % (h[0], h[1], h[2]))
json.dump(hits, open('/tmp/merge/invisible.json', 'w'), ensure_ascii=False, indent=1)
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
