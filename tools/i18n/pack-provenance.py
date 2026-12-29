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

A RECORD THAT CAUGHT SOMETHING, WHICH IS WHY THE REST OF THEM SHOULD STAY. On 2026-12-29 the STASH packs
directory was refused by this tool: "ar (record describes sha eb37418701dc, pack is d7bef63b6dd7)". The
record was written on 25 December and was exactly true then - 128 keys, 6609 bytes, that digest - and the
pack had moved under it when two commits added eleven Arabic keys and re-stamped nothing. So the writer was
right both times and the pack was the thing that changed. That is the case a sidecar exists for, and it is
the first time one of these has caught a real mismatch rather than agreeing with itself. The lesson that
outlived the fix is not "re-stamp" but "ask every time": a record nobody reads is paperwork, and this one
only worked because a fixture on main ran --check over a tree that a lane had edited without it. STASH's
build now runs the same read before it compiles, for that reason.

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

HOW THE FILL WOULD RUN, WRITTEN DOWN BEFORE AN ENGINE EXISTS. The manifest comes from partial-key.py, which
writes the exact cells that are missing from the same read its gate just did:

    python3 tools/i18n/partial-key.py --root . --packs <dir> --en <en> --manifest /tmp/<product>.json
    read 103 packs, 1174 distinct keys, 20 carried by some packs and not others
    manifest written to /tmp/<product>.json: 20 keys, 538 cells

/tmp/<product>.json is {"packs": ..., "read": 103, "cells": {"<English key>": ["af", "am", ...]}}. A filler
reads cells, writes each locale's pack, and then records every cell it wrote:

    python3 tools/i18n/pack-provenance.py --root . --packs <dir> --record <locale>::<key>=machine

and the gate reads the marker rather than the language, which is the only way a machine cell inside a pack
whose header says "written by hand" can be both present and honest. A person closing one closes it with
--review <locale>::<key>. Measured 2026-12-22, before any fill: CORTEX 20 keys / 538 cells, PRISM 4 / 384,
EON 12 / 1,038, IDENT 11 / 24. LUCID's one key is 102 cells; its other 34,000 are pack-completeness debt and
a different job, which must not be folded into this one so that a number looks better than the state.

A CELL'S ORIGIN, NOT JUST THE PACK'S. A pack-level source cannot tell the truth about a cell added later:
a machine translation dropped into a pack whose header says "written by hand" makes that header a lie, and a
cell added to one of the five packs with no header has nothing true to say about itself. So each record
carries origin_default (what the pack's own evidence says about the cells it already had) and origin, a map
of the cells that differ from it - a machine cell inside a hand-written pack appears there, with its key. A
re-run never overwrites an origin already recorded, because a record rewritten by a later pass is a
reconstruction rather than a record. reviewed_keys lists the cells a person has actually read.

THE ECHO NUMBER IS THE USEFUL ONE. translated counts values that differ from the English key; echoed
counts values that are the English key again. A pack can carry every key and translate none, and that is
the state a key count calls complete.

EXIT. 0 wrote or checked cleanly; 1 a pack has no provenance record (--check), or a fixture failed;
3 it read nothing - no packs, or no English source - which is not a pass.
"""
import hashlib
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
    if path.endswith('.properties'):
        # STASH's shape: one key=value per line. Read with the same rules as the two readers that already
        # exist for it (i18n-key-parity.mjs and i18n-daily-fill.mjs): skip blanks, # and ! comments, split on
        # the first '='. Java's format also allows ':' and backslash escapes; no pack in the tree uses either,
        # and a reader that invented rules the gates do not share would disagree with them about one file.
        pairs = []
        for line in txt.split('\n'):
            s = line.rstrip()
            t = s.strip()
            if not t or t[0] in '#!':
                continue
            i = s.find('=')
            if i < 0:
                continue
            pairs.append((s[:i].strip(), s[i + 1:].strip()))
        return pairs, {'_header': txt[:1200]}
    pairs = []
    for m in re.finditer(r'"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"', txt):
        pairs.append((js_unescape(m.group(1)), js_unescape(m.group(2))))
    for m in re.finditer(r"'((?:[^'\\]|\\.)*)'\s*:\s*'((?:[^'\\]|\\.)*)'", txt):
        pairs.append((js_unescape(m.group(1)), js_unescape(m.group(2))))
    head = txt[:1200]
    return pairs, {'_header': head}

JS_ESCAPES = {'n': '\n', 't': '\t', 'r': '\r', 'b': '\b', 'f': '\f', 'v': '\v', '0': '\0',
              '"': '"', "'": "'", '\\': '\\', '/': '/'}

def js_unescape(s):
    """The string a JavaScript literal means, not the bytes it is written with.

    Measured 2026-12-26: PRISM's ar.json and ar.js hold the same 640 keys and differ on 3 values, and all
    three differences are escaping - the json carries a quote as " and the js carries it as \\", because one
    is a JSON document and the other is a JS string literal. A table is its strings, not its syntax, so the
    two readers hand back the same table; without this the writer saw two packs that disagree, which is what
    it is meant to say only when they really do.
    """
    if '\\' not in s:
        return s
    out, i = [], 0
    while i < len(s):
        c = s[i]
        if c == '\\' and i + 1 < len(s):
            nxt = s[i + 1]
            if nxt == 'u' and i + 5 < len(s):
                try:
                    out.append(chr(int(s[i + 2:i + 6], 16)))
                    i += 6
                    continue
                except ValueError:
                    pass
            out.append(JS_ESCAPES.get(nxt, nxt))
            i += 2
            continue
        out.append(c)
        i += 1
    return ''.join(out)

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
        if not (f.endswith('.json') or f.endswith('.js') or f.endswith('.properties')):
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
        default = {'machine': 'machine', 'authored-by-hand': 'authored'}.get(source, 'unknown')
        # THE DIGEST OF THE SUBJECT. A record with counts and no digest of the bytes it counted cannot be
        # checked by anybody: measured 2026-12-25, lucid's 104 sidecars were byte-identical between 1.10.157 and
        # 1.10.161 while the packs themselves had changed (one new key, present in 50 of 105), so the ledger
        # summed a record that no longer described its pack and reported "same version, same table" for two
        # different tables. With the digest in the record, a stale one is refused instead of summed.
        try:
            pack_sha = hashlib.sha256(open(p, 'rb').read()).hexdigest()
            pack_bytes = os.path.getsize(p)
        except OSError:
            pack_sha, pack_bytes = None, None
        # THE TABLE, NOT THE FILE. Two shapes of one pack are two files holding the same table, and the only
        # way to tell that from two files that disagree - which is a real defect - is to compare what they
        # hold. The digest of the sorted key/value pairs does that without keeping 98 tables in memory.
        table_sha = hashlib.sha256('\n'.join(k + '\x00' + v for k, v in sorted(pairs)).encode('utf-8')).hexdigest()
        rows.append({'locale': locale, 'pack': os.path.basename(p), 'origin_default': default,
                     'pack_sha256': pack_sha, 'pack_bytes': pack_bytes, 'table_sha256': table_sha,
                     'keys': len(pairs),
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
        old = {}
        if os.path.exists(r['record']):
            try:
                old = json.load(open(r['record'], encoding='utf-8'))
            except Exception:
                old = {}
        # An origin already recorded is kept. A pass that rewrote it would erase the only account of who
        # wrote that cell, which is the thing this file exists to hold.
        origin = dict(old.get('origin') or {})
        reviewed = list(old.get('reviewed_keys') or [])
        # A FIELD THAT ASSERTS NOTHING IS NOT A RECORD. Until 2026-12-22 every pack whose header said nothing about
        # its origin got source "unknown", engine null, evidence "no evidence in the pack" and origin_default
        # "unknown" - so 96 IDENT files and 400 across the fleet read as diligence while recording nothing, and the
        # interface told the reader "machine translation, may contain errors" on the strength of a file that had
        # never established it. A missing field is honest; a field that says unknown is not. The measured counts
        # stay - keys, translated, echoed, reviewed - because those are facts about the pack.
        rec = {'locale': r['locale'], 'pack': r['pack'],
               'reviewed': r['reviewed'], 'keys': r['keys'], 'translated': r['translated'],
               'echoed': r['echoed'], 'origin': origin, 'reviewed_keys': reviewed}
        if r.get('pack_sha256'):
            rec['pack_sha256'] = r['pack_sha256']
            rec['pack_bytes'] = r['pack_bytes']
        # WHICH FILES THIS RECORD COVERS. A locale that ships one table in two shapes gets one record, and a
        # reader holding the other file needs to know the record speaks for it too.
        if r.get('shapes'):
            rec['shapes'] = r['shapes']
        # A WRITER MAY ADD AND REFRESH; IT MAY NOT DELETE WHAT IT CANNOT PRODUCE. Measured 2026-12-25 on the
        # language lane's own tree: de-DE carried source "machine", evidence "the pack's own header comment",
        # origin_default "machine" and a set of counts, and a --write pass left reviewed/keys/translated/echoed
        # and origin {} behind - a known origin replaced by an empty one, on every record it touched. That is
        # the opposite of what a record is for, and it is the second time this file has had to learn that a
        # field saying nothing is worse than a field that is absent.
        for field in ('source', 'engine', 'evidence', 'origin_default'):
            new_value = r.get(field)
            if new_value and new_value not in ('unknown', 'no evidence in the pack'):
                rec[field] = new_value
            elif old.get(field):
                rec[field] = old[field]   # the scan cannot produce it now; the record still holds it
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
    # THE RECORD MUST SAY WHICH BYTES IT DESCRIBES. Measured 2026-12-25: lucid's 104 records were
    # byte-identical across two releases whose packs differed, so a reader summing them saw "unchanged"
    # for a table that had changed. The digest is what makes a stale record refusable.
    import hashlib as _h
    arpack = os.path.join(d, 'ar.json')
    check('record carries the digest of its pack',
          rec.get('pack_sha256'), _h.sha256(open(arpack, 'rb').read()).hexdigest())
    # a pack edited after its record was written is refused, not summed
    open(arpack, 'w', encoding='utf-8').write('{"a":"A","b":"B","c":"C","d":"D"}')
    rows2 = scan(d, '.', 'en.json')
    ar2 = [r for r in rows2 if r['locale'] == 'ar'][0]
    check('an edited pack no longer matches its record',
          read_json(ar2['record']).get('pack_sha256') == ar2['pack_sha256'], False)
    # A CELL'S ORIGIN: what the pack's evidence says by default, an override that survives a later pass, and
    # a review that survives it too. Without the second, the only account of who wrote a cell is erased by
    # the next regeneration, which is the failure this field exists to prevent.
    check('origin_default where nothing is known', by['ar']['origin_default'], 'unknown')
    check('origin_default where the header says hand-written', by['de']['origin_default'], 'authored')
    recp = by['de']['record']
    r0 = read_json(recp); r0['origin']['a'] = 'machine'; r0['reviewed_keys'].append('b')
    json.dump(r0, open(recp, 'w', encoding='utf-8'))
    write_records(rows)
    r1 = read_json(recp)
    check('an origin recorded survives a re-run', r1['origin'].get('a'), 'machine')
    check('a review recorded survives a re-run', r1['reviewed_keys'], ['b'])
    shutil.rmtree(d)
    # A .PROPERTIES PACK IS A PACK. STASH ships one key=value file per locale and 97 records that name
    # them; before this reader existed the tool read 0 packs there and answered COULD-NOT-RUN, so the one
    # product with a different pack shape was the one product the gate could not see.
    d3 = tempfile.mkdtemp()
    open(os.path.join(d3, 'en.properties'), 'w').write('a=A\nb=B\n# a comment\n\n! another\nc=C\n')
    open(os.path.join(d3, 'ar.properties'), 'w').write('# header\na=\u0623\nb=\u0628\nc=\u062c\n')
    rows3 = scan(d3, '.', 'en.properties')
    check('a .properties pack is read as a pack', [r['locale'] for r in rows3], ['ar'])
    check('its cells are counted', rows3[0]['keys'], 3)
    check('a comment line is not a cell', 'a comment' in str(rows3[0]), False)
    shutil.rmtree(d3)
    # exit 3 when nothing was read
    empty = tempfile.mkdtemp()
    check('empty dir reads nothing', scan(empty, '.') , [])
    shutil.rmtree(empty)
    # ONE TABLE IN TWO SHAPES IS ONE PACK, AND TWO TABLES IN TWO SHAPES ARE NOT. Measured 2026-12-26: PRISM's
    # built page loads i18n/<code>.json by fetch and i18n/<code>.js by script tag, because a file:// page
    # cannot fetch its own files. Both files hold one table, so one record covers both; if they ever stop
    # holding the same table, that is the old defect and the writer still refuses it.
    d5 = tempfile.mkdtemp()
    open(os.path.join(d5, 'en.json'), 'w').write(json.dumps({'a': 'a', 'b': 'b'}))
    open(os.path.join(d5, 'ar.json'), 'w').write(json.dumps({'a': 'أ', 'b': 'b'}))
    open(os.path.join(d5, 'ar.js'), 'w').write("window.__I18NPACK={'a':'أ','b':'b'};")
    rows5 = scan(d5, '.', 'en.json')
    check('two shapes of one table are two rows before resolving', len(rows5), 2)
    one5, shapes5, bad5 = one_pack_per_locale(rows5)
    check('and one pack after resolving', [r['locale'] for r in one5], ['ar'])
    check('the record names the shape a reader looks for first', shapes5, {'ar': ['ar.json', 'ar.js']})
    check('nothing disagrees', bad5, {})
    write_records(one5)
    check('the record says which files it covers',
          read_json(os.path.join(d5, 'provenance', 'ar.provenance.json')).get('shapes'), ['ar.json', 'ar.js'])
    open(os.path.join(d5, 'ar.js'), 'w').write("window.__I18NPACK={'a':'X','b':'b'};")
    rows6 = scan(d5, '.', 'en.json')
    one6, shapes6, bad6 = one_pack_per_locale(rows6)
    check('two shapes that disagree are still refused', sorted(bad6), ['ar'])
    shutil.rmtree(d5)
    return 0 if ok else 1

SHAPE_ORDER = {'json': 0, 'properties': 1, 'js': 2}

def one_pack_per_locale(rows):
    """One row per locale, or the locales whose files are not one pack.

    Measured 2026-12-26: PRISM ships every one of its 98 packs twice - i18n/<code>.json, which its page
    fetches, and i18n/<code>.js, which the same page injects as a script tag because a file:// page cannot
    fetch its own files. Both are loaded; neither is dead. The writer refused the built directory 98 times
    for a shape the product needs, which made the rule untested exactly where the built output would trip it.

    A record describes a table, so files holding the same table are one pack: the record names the file a
    reader would look for first and lists the shapes it covers. Files holding different tables are still a
    defect and still refused, because then the record would describe whichever sorted last and the other
    table would go uncounted - which is the fault this refusal was written for.

    Returns (rows with one row per locale, {locale: [files]}, {locale: [files]} that disagree).
    """
    seen = {}
    for r in rows:
        seen.setdefault(r['locale'], []).append(r)
    shapes, disagreeing, keep = {}, {}, set()
    for loc, rs in sorted(seen.items()):
        if len(rs) < 2:
            continue
        exts = [r['pack'].rsplit('.', 1)[-1] for r in rs]
        if len(set(r['table_sha256'] for r in rs)) == 1 and len(set(exts)) == len(exts):
            rs = sorted(rs, key=lambda r: SHAPE_ORDER.get(r['pack'].rsplit('.', 1)[-1], 9))
            shapes[loc] = [r['pack'] for r in rs]
            keep.add(id(rs[0]))
        else:
            disagreeing[loc] = [r['pack'] for r in rs]
    if disagreeing:
        return rows, shapes, disagreeing
    out = []
    for r in rows:
        if r['locale'] in shapes and id(r) not in keep:
            continue
        if r['locale'] in shapes:
            r['shapes'] = shapes[r['locale']]
        out.append(r)
    return out, shapes, disagreeing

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
    if '--record' in a or '--review' in a:
        # --record LOCALE::KEY=machine   records one cell's origin
        # --review LOCALE::KEY           records that a person read one cell
        by_locale = {r['locale']: r for r in rows}
        pairs = []
        for i, x in enumerate(a):
            if x == '--record':
                pairs.append(('record', a[i + 1]))
            elif x == '--review':
                pairs.append(('review', a[i + 1]))
        for kind, spec in pairs:
            loc, _, rest = spec.partition('::')
            if loc not in by_locale:
                print('FAIL: no pack for locale ' + loc); return 2
            rec_path = by_locale[loc]['record']
            if not os.path.exists(rec_path):
                print('FAIL: %s has no provenance record yet; run --write first' % loc); return 2
            rec = json.load(open(rec_path, encoding='utf-8'))
            if kind == 'record':
                key, _, origin = rest.rpartition('=')
                if not origin:
                    print('FAIL: %s names no origin; a record with no origin is not a record' % spec); return 2
                rec.setdefault('origin', {})[key] = origin
            else:
                rec.setdefault('reviewed_keys', []).append(rest)
            json.dump(rec, open(rec_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            print('recorded %s %s::%s' % (kind, loc, rest))
        return 0
    # TWO PACKS CLAIMING ONE LOCALE IS AN ERROR, AND THE WRITER REFUSES IT. Measured 2026-12-25: LUCID's tree
    # carries ar.js, which app.js and sw.js load, and ar.json, an older 333-key table that still shipped. Both
    # matched locale "ar" and both resolved to provenance/ar.provenance.json, so the sorted listing made one the
    # last writer and the record silently described the file that sorted last - the dead one. Printing a
    # warning and then writing anyway is the fault this file keeps meeting: honest in the output, silent in the
    # action. A record that describes a table nobody loads is worse than no record, because it looks like
    # evidence, so the pass stops here and names both files.
    rows, shapes, disagreeing = one_pack_per_locale(rows)
    if disagreeing:
        for loc, packs in sorted(disagreeing.items()):
            print(f'REFUSED: two packs claim locale {loc}: {", ".join(sorted(packs))}, and they do not hold '
                  f'the same table. A record is named by locale, so it cannot describe both, and the one it '
                  f'would describe is whichever sorted last.')
        print(f'REFUSED: {len(disagreeing)} locale(s) claimed by packs that disagree. Nothing was written. '
              f'Make them one table, or drop the pack that is not served, then run --write again.')
        return 1
    if shapes:
        print(f'{len(shapes)} locale(s) are one table in more than one shape, so one record covers them: '
              + ', '.join(f"{loc} ({', '.join(fs)})" for loc, fs in sorted(shapes.items())[:4])
              + (' ...' if len(shapes) > 4 else ''))
    if '--write' in a:
        write_records(rows)
    missing = [r['locale'] for r in rows if not os.path.exists(r['record'])]
    if '--check' in a:
        print(f'read {len(rows)} packs, found {len(rows) - len(missing)} provenance records')
        stale, undigested = [], []
        for r in rows:
            if r['locale'] in missing:
                continue
            try:
                rec = json.load(open(r['record'], encoding='utf-8'))
            except Exception:
                stale.append(r['locale'] + ' (record not readable)')
                continue
            got = rec.get('pack_sha256')
            if not got:
                undigested.append(r['locale'])
            elif got != r['pack_sha256']:
                stale.append(f"{r['locale']} (record describes sha {got[:12]}, pack is {r['pack_sha256'][:12]})")
            else:
                # THE DIGEST SAYS WHICH BYTES, THE COUNTS SAY WHAT THEY HELD. Measured 2026-12-25: a record can
                # carry a matching digest and counts from an older read - de-DE said 334 keys against a pack of
                # 340 - because nothing compared the two halves of the same claim. A digest that matches while
                # the counts do not is not a record of this pack, so it is refused like any other stale one.
                wrong = [f'{k} {rec.get(k)} vs {r[k]}' for k in ('keys', 'translated', 'echoed')
                         if rec.get(k) is not None and rec.get(k) != r[k]]
                if wrong:
                    stale.append(f"{r['locale']} (counts disagree with the pack it claims: {', '.join(wrong)})")
        bad = bool(missing or stale or undigested)
        if missing:
            print('no provenance record for: ' + ', '.join(missing))
        if undigested:
            print(f'{len(undigested)} records carry no digest of the pack they describe, so nothing can tell a '
                  'current one from a stale one (run --write once to stamp them): ' + ', '.join(undigested[:8])
                  + (' ...' if len(undigested) > 8 else ''))
        if stale:
            print(f'{len(stale)} records describe bytes their pack no longer has - refused, not summed: '
                  + '; '.join(stale[:8]) + (' ...' if len(stale) > 8 else ''))
        if bad:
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
