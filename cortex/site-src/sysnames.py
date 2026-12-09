# Hard gate: the six CORTEX system names are brand names and stay uppercase Latin in every
# language (CORTEX OS, WORLD, NETWORK, IDENTITY, CREATOR, MARKET). A mechanical pass once
# lowercased some of them inside the "integrated digital environment" sentence (ur "Identity,
# creator", sd "IdentITY", ig "World"), which the brand guard did not cover because it only
# looked for CORTEX and the app names. Every key, every file.
import json, glob, os, re, sys

NAMES = ('WORLD', 'NETWORK', 'IDENTITY', 'CREATOR', 'MARKET')
hits = []
for f in sorted(glob.glob('/tmp/merge/public/i18n/*.json')):
    l = os.path.basename(f)[:-5]
    if l in ('index', 'notice'):
        continue
    d = json.load(open(f))
    for k, v in d.items():
        if not isinstance(v, str) or 'CORTEX OS' not in v:
            continue
        for name in NAMES:
            for m in re.finditer(r'\b' + name + r'\b', v, re.I):
                if m.group(0) != name:
                    hits.append((l, name, m.group(0), v[:70]))
                    break
print('mangled system names:', len(hits))
for h in hits[:20]:
    print('  %-6s %-8s -> %-10s %s' % h)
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
