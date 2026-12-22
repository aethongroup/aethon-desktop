#!/usr/bin/env python3
"""Give every pack a record of how it was made, so "machine-written" and "reviewed" stop being unknown.

    python3 tools/i18n/pack-provenance.py --root <product tree> --packs <dir> [--en NAME] [--write]
    python3 tools/i18n/pack-provenance.py --root <product tree> --packs <dir> --check
    python3 tools/i18n/pack-provenance.py --fixtures

A LESSON THAT BELONGS IN THIS FILE, NOT ONLY IN A REPORT. The first version of this tool wrote its records
into the pack directory, and four other scanners glob that directory: for four hours on 2026-12-22 the
half-strings gate read 400 provenance records as packs and reported 927 "pack keys that are not the English
key" in CORTEX and 776 in PRISM, when both had zero. The author knew exactly what this tool did with that
directory and never asked what the other four did. Before adding files to a shared directory, list who scans
it. It is the same fault as a checker that reads a different source from the one the product writes, with the
sign flipped: right about the file, wrong about the directory.

WHY. On 2026-12-22 the four-number table (listed / machine / reviewed / complete) could be filled for two
of eight products. SENTRIX writes a _meta block into each pack; ORBIT keeps a per-locale provenance file.
The other five record nothing, so for them "machine-written" and "reviewed by a person" are not zero -
they are unknown, and a zero would be the same lie as reading a language list as working languages.
This writes the record where the pack lives, in the shape ORBIT already uses: a sidecar file per locale,
so the pack itself is untouched and no served byte changes.

WHAT IT DOES NOT DO. It does not decide who wrote a pack. It records what the evidence says and says
"unknown" when there is none. Evidence, in order: a _meta block already in the pack; then the pack's own
header comment, which in LUCID's case says "written by hand in Egyptian Arabic" or names a machine engine;
then nothing. A record that guessed would be worse than the absence it replaces.

THE ECHO NUMBER IS THE USEFUL ONE. translated counts values that differ from the English key; echoed
counts values that are the English key again. A pack can carry every key and translate none, and that is
the state a key count calls complete.

EXIT. 0 wrote or checked cleanly; 1 a pack has no provenance record (--check), or a fixture failed;
3 it read nothing - no packs, or no English source - which is not a pass.
"""
import json, os, re, shutil, sys, tempfile

KEY_DQ = re.compile(r'"((?:[^"\\]|\\.)*)"\s*:')
KEY_SQ = re.compile(r"'((?:[^'\\]|\\.)*)'\s*:")
HAND = re.compile(r'written by hand|hand-?written|written in|by hand', re.I)
# A pack is a locale. The pack directory also holds files that are not packs - a language list, an
# allowlist of brand debt, a README - and treating one of those as a pack writes a provenance record for
# a file no interface ever loads. Measured 2026-12-22: LUCID's i18n/ holds complete.json (the list of
# languages claimed complete) and brand-debt.json (an allowlist), and both were counted as packs.
LOCALE = re.compile(r'^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$')
MACHINE = re.compile(r'machine|translate\.googleapis|google translate|translated by', re.I)

def read_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)

def pack_pairs(path):
    """(key, value) pairs from a JSON pack or a JS pack. JS is read by regex, so a key built at runtime
    is invisible here - the same limit the key checker states about itself."""
    txt = open(path, encoding='utf-8', errors='replace').read()
    if path.endswith('.json'):
        try:
            d = json.loads(txt)
        except Exception:
            return None
        if isinstance(d, dict):
            meta = d.get('_meta')
            # SENTRIX shape: {"_meta": {...}, "strings": {...}} - the strings nest one level down, so it
            # has to be unwrapped before the _meta key is dropped, or the pack reads as empty.
            if isinstance(d.get('strings'), dict):
                d = d['strings']
            elif isinstance(meta, dict):
                d = {k: v for k, v in d.items() if k != '_meta'}
            return [(k, v) for k, v in d.items() if isinstance(v, str)], meta
    pairs = []
    for m in re.finditer(r'"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"', txt):
        pairs.append((m.group(1), m.group(2)))
    for m in re.finditer(r"'((?:[^'\\]|\\.)*)'\s*:\s*'((?:[^'\\]|\\.)*)'", txt):
        pairs.append((m.group(1), m.group(2)))
    head = txt[:1200]
    return pairs, {'_header': head}

def evidence(meta, path):
    if isinstance(meta, dict) and meta.get('source'):
        return meta.get('source'), meta.get('engine'), meta.get('reviewed', False), 'the pack itself'
    head = (meta or {}).get('_header') or open(path, encoding='utf-8', errors='replace').read()[:1200]
    if HAND.search(head):
        return 'authored-by-hand', None, False, "the pack's own header comment"
    if MACHINE.search(head):
        return 'machine', None, False, "the pack's own header comment"
    return 'unknown', None, False, 'no evidence in the pack'

def scan(root, packs_rel, en_name=None):
    d = os.path.join(root, packs_rel)
    if not os.path.isdir(d):
        return None
    packs = []
    for f in sorted(os.listdir(d)):
        if f.startswith('README') or f.endswith('.README.md') or '.provenance.' in f:
            continue
        if not (f.endswith('.json') or f.endswith('.js')):
            continue
        if en_name and f == en_name:
            continue
        if f.startswith('en.'):
            continue
        if not LOCALE.match(f.rsplit('.', 1)[0]):
            continue
        packs.append(os.path.join(d, f))
    rows = []
    for p in packs:
        got = pack_pairs(p)
        if got is None:
            print(f'NOT READ (not valid JSON): {os.path.basename(p)}')
            continue
        pairs, meta = got
        if not pairs:
            continue
        translated = sum(1 for k, v in pairs if v.strip() != k.strip())
        source, engine, reviewed, why = evidence(meta, p)
        locale = os.path.basename(p).rsplit('.', 1)[0]
        rows.append({'locale': locale, 'pack': os.path.basename(p), 'keys': len(pairs),
                     'translated': translated, 'echoed': len(pairs) - translated,
                     'source': source, 'engine': engine, 'reviewed': bool(reviewed), 'evidence': why,
                     'record': os.path.join(d, 'provenance', locale + '.provenance.json')})
    return rows

# WHERE A RECORD LIVES, AND WHY IT MOVED. The first version wrote <locale>.provenance.json into the pack
# directory itself. Every other scanner in this repository globs *.json there, so four gates read 400
# provenance files as packs: the half-strings gate reported 927 "pack keys that are not the English key" in
# CORTEX and 776 in PRISM, and both products have zero. A record belongs beside the packs, not among them:
# it now goes in <packs>/provenance/, which is ORBIT's shape (it keeps its records in tools/provenance,
# outside lang/). Nothing that scans a pack directory can see it, including a scanner written later by
# someone who has never heard of this file.

def write_records(rows):
    for r in rows:
        os.makedirs(os.path.dirname(r['record']), exist_ok=True)
        rec = {'locale': r['locale'], 'pack': r['pack'], 'source': r['source'], 'engine': r['engine'],
               'reviewed': r['reviewed'], 'keys': r['keys'], 'translated': r['translated'],
               'echoed': r['echoed'], 'evidence': r['evidence']}
        with open(r['record'], 'w', encoding='utf-8') as f:
            json.dump(rec, f, ensure_ascii=False, indent=1)
            f.write('\n')

def fixtures():
    ok = True
    def check(name, got, want):
        nonlocal ok
        if got != want:
            ok = False
            print(f'FIXTURE FAILED {name}: got {got!r} want {want!r}')
        else:
            print(f'fixture ok {name}: {got!r}')
    d = tempfile.mkdtemp()
    open(os.path.join(d, 'en.json'), 'w').write(json.dumps({'a': 'a', 'b': 'b', 'c': 'c'}))
    open(os.path.join(d, 'ar.json'), 'w').write(json.dumps({'a': 'أ', 'b': 'b', 'c': 'ج'}))
    open(os.path.join(d, 'de.js'), 'w').write("/* de - written by hand in German. */\nwindow.T=window.T||{};window.T['de']={'a':'A','b':'B','c':'C'};")
    open(os.path.join(d, 'fr.js'), 'w').write("/* fr - machine, translate.googleapis.com */\nwindow.T=window.T||{};window.T['fr']={'a':'A','b':'B','c':'C'};")
    open(os.path.join(d, 'es.js'), 'w').write("window.T=window.T||{};window.T['es']={'a':'A','b':'b','c':'C'};")
    open(os.path.join(d, 'it.json'), 'w').write(json.dumps({'_meta': {'source': 'machine', 'reviewed': True}, 'a': 'A', 'b': 'B', 'c': 'C'}))
    rows = scan(d, '.', 'en.json')
    by = {r['locale']: r for r in rows}
    check('json pack keys', by['ar']['keys'], 3)
    check('echo counted', by['ar']['echoed'], 1)
    check('no evidence is unknown', by['ar']['source'], 'unknown')
    check('hand header', by['de']['source'], 'authored-by-hand')
    check('machine header', by['fr']['source'], 'machine')
    check('js pack read', (by['es']['keys'], by['es']['echoed']), (3, 1))
    check('meta block wins', (by['it']['source'], by['it']['reviewed']), ('machine', True))
    check('en excluded', 'en' in by, False)
    # --check: red before records exist, green after
    rc = 0 if all(os.path.exists(r['record']) for r in rows) else 1
    check('check red before writing', rc, 1)
    write_records(rows)
    rc = 0 if all(os.path.exists(r['record']) for r in rows) else 1
    check('check green after writing', rc, 0)
    rec = read_json(os.path.join(d, 'provenance', 'ar.provenance.json'))
    check('record carries echo', rec['echoed'], 1)
    shutil.rmtree(d)
    # exit 3 when nothing was read
    empty = tempfile.mkdtemp()
    check('empty dir reads nothing', scan(empty, '.') , [])
    shutil.rmtree(empty)
    return 0 if ok else 1

def main():
    a = sys.argv[1:]
    if '--fixtures' in a:
        return fixtures()
    def opt(name, default=None):
        return a[a.index(name) + 1] if name in a else default
    root = opt('--root'); packs = opt('--packs')
    if not root or not packs:
        print('usage: pack-provenance.py --root <tree> --packs <dir> [--en en.json] [--write|--check] [--fixtures]')
        return 2
    rows = scan(root, packs, opt('--en'))
    if rows is None:
        print(f'COULD-NOT-RUN: no pack directory at {os.path.join(root, packs)}')
        return 3
    if not rows:
        print(f'COULD-NOT-RUN: read 0 packs in {os.path.join(root, packs)} - this is not a pass')
        return 3
    if '--write' in a:
        write_records(rows)
    missing = [r['locale'] for r in rows if not os.path.exists(r['record'])]
    if '--check' in a:
        print(f'read {len(rows)} packs, found {len(rows) - len(missing)} provenance records')
        if missing:
            print('no provenance record for: ' + ', '.join(missing))
            return 1
        return 0
    if '--write' in a:
        print(f'wrote {len(rows)} provenance records in {os.path.join(root, packs)}')
        return 0
    for r in rows:
        print(f"{r['locale']:8s} keys={r['keys']:5d} translated={r['translated']:5d} echoed={r['echoed']:5d} "
              f"source={r['source']:18s} reviewed={str(r['reviewed']):5s} evidence={r['evidence']}")
    return 0

if __name__ == '__main__':
    sys.exit(main())
