#!/usr/bin/env python3
"""Read every product's packs and say whether each one records who wrote it.

    python3 tools/i18n/pack-meta.py --root /workspace/repo
    python3 tools/i18n/pack-meta.py --root /workspace/repo --strict
    python3 tools/i18n/pack-meta.py --fixtures

WHY. FORGE's packs have carried a per-pack record since 2026-12-06 and nobody cited it:
    "_meta": {"machine": "gemini-3.1-flash-lite", "date": "2026-12-06", "hand": ["<english text>", ...]}
machine names the engine, date says when, and hand lists the cells a person wrote rather than a machine.
That is the record every lane has been asked to keep by hand in a side file, already inside the pack and
travelling with it. This makes it the standard and reads it, so the answer to "who wrote this pack" comes
from the pack rather than from a file beside it that can drift, go stale or be forgotten.

WHAT IT READS. Each product's pack directory, .json packs and .js packs alike, because a product that
ships its packs as script modules records its origin the same way or not at all. SENTRIX carries the same
idea under different field names (source, engine, reviewed); that is reported as its own vocabulary rather
than counted as missing, because the question here is whether a pack can answer, not which words it uses.

FOUR STATES: MACHINE, HAND, EDITED, UNRECORDED. `edited` was added on 2027-01-02 for a case the first three
could not describe: a cell a machine wrote and an agent then changed on instruction. It is not hand, because no
person wrote it, and leaving it as the machine record is worse, because that names a batch that did not produce
these words. So a pack carries "edited": [{key, by, date, note, was}], and the note names the instruction. A cell
cannot be both hand and edited: that is the one claim this state exists to refuse, and the fixture proves it.

ABSENCE IS A STATE TOO. A pack that says nothing is UNRECORDED - counted and printed as its own number rather than
left to be read as a zero, because a count that treats a missing record as no fact at all is how 98 packs sat in
this tree without anybody noticing that nothing in them says where they came from. A pack is never guessed into a
state: it stays unrecorded until someone writes the record, and writing "hand" because the pack looks hand-written
is the defect this file exists to catch, one step earlier.

WHAT IT CANNOT DO. It reads what a pack says about itself; a pack that says "machine" and was written by a
person reads as machine, and nothing here can tell. It also cannot see inside a .js pack's object beyond
the text of the file, so a .js pack whose _meta is assembled at runtime reads as unrecorded.

EXIT. 0 every pack in the named products answers; 1 a pack does not (--strict only); 3 no packs were read.
"""
import argparse, glob, json, os, re, sys, time

PRODUCTS = {
    'FORGE': 'forge-desk-src/app/i18n',
    'LUCID': 'lucid-web/i18n',
    'PRISM': 'prism/desk-src/app/i18n',
    'CORTEX desk': 'cortex/desk-src/app/i18n',
    'CORTEX site': 'cortex/site-src/public/i18n',
    'EON': 'eon-android-src/www/i18n',
    'EON web': 'eon-web/i18n',
    'IDENT': 'ident-web/i18n',
    'SENTRIX': 'sentrix-desk-src/public/i18n',
    'ORBIT': 'orion-web/lang',
    'FERRY': 'ferry/page/i18n',
}

# Two vocabularies answer the same question. A pack is recorded if it says who wrote it in either.
SHAPES = {
    'forge': ('machine', 'date', 'hand'),
    'sentrix': ('source', 'reviewed'),
}


def shape_of(meta):
    """Which vocabulary this pack answers in, or None. A shape is not just a set of fields: SENTRIX's
    record demands an engine, and the English pack has none because English is the source, not a
    translation of one. So an engine is required only where the pack says it is machine output, and a
    vocabulary that insisted on one for English would be wrong about English rather than about the pack."""
    if not isinstance(meta, dict) or meta.get('__unparseable'):
        return None
    for shape, fields in SHAPES.items():
        if not all(k in meta for k in fields):
            continue
        if shape == 'sentrix' and str(meta.get('source', '')).lower() == 'machine' and not meta.get('engine'):
            continue
        return shape
    return None


CELL = re.compile(r'"[^"\\]*(?:\\.[^"\\]*)*"\s*:\s*"')


def cells_in(path):
    """How many string cells a pack carries, not counting the _meta block itself. A claim of ["*"] has to be
    measured against the interface the pack holds, and the record's own fields are not part of it."""
    try:
        text = open(path, encoding='utf-8', errors='replace').read()
    except Exception:
        return None
    if path.endswith('.json'):
        try:
            doc = json.loads(text)
        except Exception:
            return None
        def leaves(node, key=None):
            if key == '_meta':
                return 0
            if isinstance(node, str):
                return 1 if node.strip() else 0
            if isinstance(node, dict):
                return sum(leaves(v, k) for k, v in node.items())
            if isinstance(node, list):
                return sum(leaves(v) for v in node)
            return 0
        return leaves(doc)
    m = re.search(r'"\s*_meta\s*"\s*:\s*\{', text)
    if m:
        depth, i = 0, m.end() - 1
        while i < len(text):
            if text[i] == '{':
                depth += 1
            elif text[i] == '}':
                depth -= 1
                if depth == 0:
                    break
            i += 1
        text = text[:m.start()] + text[i + 1:]
    return len(CELL.findall(text))


def hand_claim_broken(meta, pack_path):
    """A pack whose hand list is ["*"] claims every cell was written by a person. That is true of the pack
    as it stood when the claim was made, so the claim carries the count it saw: a pack that gains a cell
    afterwards is no longer covered by it, and the record has to be re-made rather than left to look
    complete."""
    hand = meta.get('hand')
    if not isinstance(hand, list) or hand != ['*']:
        return None
    claimed = meta.get('hand_all_at')
    now = cells_in(pack_path)
    if isinstance(claimed, int) and now is not None and now != claimed:
        return (claimed, now)
    return None
def edited_problems(meta, pack_path):
    """An agent edit is its own state. It must name the cell, who edited it, when and why, and it may not sit on a
    cell the pack also claims a person wrote: "hand" is the one thing an agent edit is not, and a record that says
    both is the defect this state exists to stop."""
    if not isinstance(meta, dict):
        return []
    recs = meta.get('edited')
    if recs is None:
        return []
    if not isinstance(recs, list):
        return ['edited is not a list']
    hand = meta.get('hand') if isinstance(meta.get('hand'), list) else []
    out = []
    for i, r in enumerate(recs):
        if not isinstance(r, dict):
            out.append('edited[%d] is not an object' % i)
            continue
        for f in ('key', 'by', 'date', 'note'):
            if not isinstance(r.get(f), str) or not r[f].strip():
                out.append('edited[%d] names no %s' % (i, f))
        if r.get('by') == 'hand':
            out.append('edited[%d] says by=hand, which is what hand is for: an agent edit names the agent or the lane, not a person' % i)
        if r.get('key') in hand:
            out.append('edited[%d] %r is also in hand: a cell an agent edited cannot be claimed as written by a person'
                       % (i, r.get('key')))
    return out


# English is the source language, not a translation of one, so en is not a pack that owes a record of who
# wrote it: the record would have to name an author for the key space itself. ORBIT's copy of this gate has
# always skipped en.json for that reason, and this copy did not - so IDENT's en.json, landed on 2026-12-22 as
# the product's English key space, was reported as a NEW pack that cannot say who wrote it. That is a false
# defect: the file is the source, and a rule that demands an author for the source is a rule that cannot be
# satisfied honestly. Every non-English pack that says nothing is still unrecorded and still fails.
SKIP = {'index.json', 'provenance.json', 'README.md', 'en.json', 'en.js'}
# A pack is a file named for a locale. LUCID keeps its side records in the same directory (origin.json,
# complete.json, unreferenced.json, brand-debt.json) and counting those as packs with no _meta would report
# four defects that are not packs at all - a count that is wrong in the direction of more work.
LOCALE = re.compile(r'^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$')


def pack_files(d):
    """Every pack under a product's directory, at any depth, with no symlink followed.

    A product that keeps a second set of packs one level down is invisible to a top-level glob: FORGE keeps its
    apps surface in i18n/apps, 97 packs added on 2026-12-24, and this gate counted 97 packs for FORGE where the
    tree holds 194. The number was right about what it looked at and wrong about the product, which is the shape
    of every silent miss this gate exists to catch. os.walk with followlinks=False is deliberate: a symlinked
    directory could point back up the tree, and a gate that hangs is worse than one that misses, so a link is
    never descended and the count only ever comes from real directories.
    """
    out = []
    for base, dirs, files in os.walk(d, followlinks=False):
        dirs.sort()
        for f in sorted(files):
            if f.endswith('.json') or f.endswith('.js'):
                out.append(os.path.join(base, f))
    return out


def pack_where(d, f):
    """The label a reader needs to see where a pack sits: the subdirectory, or the product directory's own name."""
    rel = os.path.relpath(f, d).replace(os.sep, '/')
    return os.path.dirname(rel) or os.path.basename(os.path.abspath(d))


def where_phrase(r):
    """Where the packs sit, when they are not all in the product directory itself.

    A bare total hides the shape: "packs 194" does not tell a reader that half of them are in a subdirectory the
    gate used to skip entirely. So a product with packs outside its top level says so - "97 in apps as well as
    97 in i18n" - and a product whose packs are all in one place says nothing extra.
    """
    where = r.get('where') or {}
    if len(where) < 2:
        return ''
    parts = ['%d in %s' % (n, w) for w, n in sorted(where.items(), key=lambda kv: (-kv[1], kv[0]))]
    return '  (' + ' as well as '.join(parts) + ')'


def read_meta(path):
    """The pack's own record, or None. Works for .json and for a .js module carrying a _meta literal."""
    try:
        text = open(path, encoding='utf-8', errors='replace').read()
    except Exception:
        return None
    if path.endswith('.json'):
        try:
            doc = json.loads(text)
        except Exception:
            return {'__unparseable': True}
        if isinstance(doc, dict) and isinstance(doc.get('_meta'), dict):
            return doc['_meta']
        return None
    m = re.search(r'"_meta"\s*:\s*\{', text)
    if not m:
        return None
    depth, i = 0, m.end() - 1
    while i < len(text):
        if text[i] == '{':
            depth += 1
        elif text[i] == '}':
            depth -= 1
            if depth == 0:
                break
        i += 1
    try:
        return json.loads(text[m.end() - 1:i + 1])
    except Exception:
        return {'__unparseable': True}



READER_FIELDS = ('reviewed_by', 'reader', 'read_by')


def reading_of(meta):
    """Who READ the pack, as the pack's own record says. Three states, and the third is not a fault.

    read     the pack says a person read it and names them.
    unnamed  the pack says a person read it and names nobody - a claim with no reader behind it.
    unread   anything else, including a pack with no _meta at all. A pack that says nothing about being
             read is machine text nobody has read; it is not "probably fine", and it is not dropped from
             the denominator either. The denominator is every pack that exists.
    """
    if not isinstance(meta, dict) or meta.get('__unparseable'):
        return 'unread', None
    says_read = meta.get('reviewed') is True or str(meta.get('reviewed', '')).lower() in ('yes', 'true')
    if not says_read:
        return 'unread', None
    for field in READER_FIELDS:
        who = meta.get(field)
        if isinstance(who, str) and who.strip():
            return 'read', who.strip()
    return 'unnamed', None


UNKNOWN_ENGINE = 'unknown-engine'


def says_machine(meta):
    """Does the pack claim a machine wrote it, in either vocabulary?"""
    if not isinstance(meta, dict):
        return False
    machine = meta.get('machine')
    if machine is True or (isinstance(machine, str) and machine.strip()):
        return True
    return str(meta.get('source', '')).lower() == 'machine'


def engine_of(meta):
    """The engine that wrote this pack, as the pack's own record names it, or None.

    A pack that says it is machine output and names no engine is not a valid record any more. The honest
    value for "machine, engine unknown" is the literal string unknown-engine written in the pack itself -
    not a missing field, and not a fallback to true, because true names nobody.
    """
    if not says_machine(meta):
        return None
    eng = meta.get('engine')
    if isinstance(eng, str) and eng.strip():
        return eng.strip()
    machine = meta.get('machine')
    if isinstance(machine, str) and machine.strip():
        return machine.strip()
    return None

def survey(root, only=None):
    rows = []
    for name, rel in PRODUCTS.items():
        if only and name.lower() not in only:
            continue
        d = os.path.join(root, rel)
        if not os.path.isdir(d):
            rows.append({'product': name, 'dir': rel, 'packs': 0, 'recorded': 0, 'missing': 0,
                         'note': 'no directory in this tree'})
            continue
        packs = [f for f in pack_files(d)
                 if os.path.basename(f) not in SKIP
                 and LOCALE.match(os.path.basename(f).rsplit('.', 1)[0])]
        recorded = 0
        shapes = {}
        hand = 0
        engines = {}
        readings = {'read': 0, 'unnamed': 0, 'unread': 0}
        readers = {}
        unnamed_reader, unnamed_engine = [], []
        unrecorded = []
        edited_cells = 0
        edit_problems = []
        for f in packs:
            meta = read_meta(f)
            state, who = reading_of(meta)
            readings[state] = readings.get(state, 0) + 1
            if who:
                readers[who] = readers.get(who, 0) + 1
            if state == 'unnamed':
                unnamed_reader.append('%s|%s' % (name, os.path.basename(f)))
            if meta is None:
                unrecorded.append('%s|%s' % (name, os.path.basename(f)))
            if isinstance(meta, dict):
                if isinstance(meta.get('edited'), list):
                    edited_cells += len(meta['edited'])
                edit_problems += ['%s|%s %s' % (name, os.path.basename(f), p) for p in edited_problems(meta, f)]
            if not isinstance(meta, dict) or meta.get('__unparseable'):
                continue
            shape = shape_of(meta)
            if says_machine(meta) and engine_of(meta) is None:
                unnamed_engine.append('%s|%s' % (name, os.path.basename(f)))
            if shape:
                recorded += 1
                shapes[shape] = shapes.get(shape, 0) + 1
                if isinstance(meta.get('hand'), list) and meta['hand']:
                    hand += 1
                eng = meta.get('machine') or meta.get('engine')
                if isinstance(eng, str) and eng:
                    engines[eng] = engines.get(eng, 0) + 1
        where = {}
        for f in packs:
            w = pack_where(d, f)
            where[w] = where.get(w, 0) + 1
        rows.append({'product': name, 'dir': rel, 'packs': len(packs), 'recorded': recorded,
                     'missing': len(packs) - recorded, 'unrecorded': len(unrecorded),
                     'unrecorded_packs': unrecorded, 'edited_cells': edited_cells,
                     'edit_problems': edit_problems, 'shapes': shapes, 'engines': engines,
                     'packs_with_hand_cells': hand, 'where': where,
                     'readings': readings, 'readers': readers,
                     'unnamed_reader': unnamed_reader, 'unnamed_engine': unnamed_engine})
    return rows


FIXTURE_ENGINE = {
    'c/de.json': json.dumps({'Hello': 'Hallo', '_meta': {'machine': True, 'engine': 'gt'}}),
    'c/fr.json': json.dumps({'Hello': 'Bonjour', '_meta': {'machine': True}}),
    'c/it.json': json.dumps({'Hello': 'Ciao', '_meta': {'machine': 'unknown-engine'}}),
}

FIXTURE_READINGS = {
    'b/de.json': json.dumps({'Hello': 'Hallo', '_meta': {'machine': 'gemini-x', 'reviewed': True, 'reviewed_by': 'Nadia'}}),
    'b/fr.json': json.dumps({'Hello': 'Bonjour', '_meta': {'machine': 'gemini-x', 'reviewed': True}}),
    'b/it.json': json.dumps({'Hello': 'Ciao', '_meta': {'machine': 'gemini-x', 'reviewed': False}}),
    'b/pt.json': json.dumps({'Hello': 'Ola'}),
}

FIXTURE = {
    'a/de.json': json.dumps({'Hello': 'Hallo', '_meta': {'machine': 'gemini-x', 'date': '2026-12-06', 'hand': []}}),
    'a/fr.json': json.dumps({'Hello': 'Bonjour'}),
    'a/it.js': 'window.T["it"]={"_meta":{"source":"machine","engine":"gt","reviewed":false},"Hello":"Ciao"};',
    'a/pt.js': 'window.T["pt"]={"Hello":"Olá"};',
}



def count_report(rows):
    """The number, and the rows behind it. Every row prints its number, zero included: a row that appears
    only when something is wrong cannot tell a reader that the check ran, and after the fills zero is
    exactly what these rows should say every day.
    """
    packs = sum(r['packs'] for r in rows)
    read = sum(r.get('readings', {}).get('read', 0) for r in rows)
    unnamed = sum(r.get('readings', {}).get('unnamed', 0) for r in rows)
    unread = sum(r.get('readings', {}).get('unread', 0) for r in rows)
    print('%d languages, %d read by a person, %d machine text nobody has read' % (packs, read, unread))
    print('claim a reader and name nobody: %d' % unnamed)
    print()
    print('%-12s %6s %6s %8s %7s' % ('product', 'packs', 'read', 'unnamed', 'unread'))
    for r in rows:
        if not r['packs']:
            continue
        rd = r.get('readings', {})
        print('%-12s %6d %6d %8d %7d' % (r['product'], r['packs'], rd.get('read', 0),
                                         rd.get('unnamed', 0), rd.get('unread', 0)))
    readers = {}
    for r in rows:
        for who, n in r.get('readers', {}).items():
            readers[who] = readers.get(who, 0) + n
    print()
    print('readers named: ' + (', '.join('%s %d' % (k, v) for k, v in sorted(readers.items())) if readers else '0'))
    return 0

def load_claims(path):
    if not os.path.exists(path):
        return None
    try:
        return json.load(open(path, encoding='utf-8'))
    except Exception:
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--only', default='')
    ap.add_argument('--dir', default='', help='scan one pack directory (used by a matrix job); the baseline '
                    'name for it is the product whose path it is, or the path itself')
    ap.add_argument('--advisory', action='store_true',
                    help='report findings and exit 0. The gate itself is strict by default: a gate whose '
                         'default is its permissive mode is a second opinion that arrives first, and the '
                         'person running it by hand reads a zero the gate does not agree with')
    ap.add_argument('--strict', action='store_true', help='kept for old callers; strict is the default now')
    ap.add_argument('--json', action='store_true')
    ap.add_argument('--fixtures', action='store_true')
    ap.add_argument('--claims', default='tools/i18n/pack-claims-baseline.json',
                    help='packs allowed to make a claim with nobody behind it; may only shrink')
    ap.add_argument('--claims-expiry', default='2027-01-31')
    ap.add_argument('--record-claims', action='store_true',
                    help='write the claims baseline from the tree as it stands (run once, in the commit that adopts it)')
    ap.add_argument('--count', action='store_true',
                    help='print who read the packs: languages, read by a person, machine text nobody has read')
    ap.add_argument('--baseline', default='tools/i18n/pack-meta-baseline.json',
                    help='packs that predate the rule and are allowed to be unrecorded')
    ap.add_argument('--record-baseline', action='store_true',
                    help='write the baseline from the packs that are unrecorded today')
    a = ap.parse_args()
    a.strict = not a.advisory

    if a.fixtures:
        import tempfile
        root = tempfile.mkdtemp()
        for rel, body in FIXTURE.items():
            os.makedirs(os.path.join(root, os.path.dirname(rel)), exist_ok=True)
            open(os.path.join(root, rel), 'w', encoding='utf-8').write(body)
        # point one product at the fixture and check all four cases are told apart
        PRODUCTS['FIXTURE'] = 'a'
        rows = survey(root, only='fixture')
        del PRODUCTS['FIXTURE']
        r = rows[0]
        ok = (r['packs'] == 4 and r['recorded'] == 2 and r['missing'] == 2 and r['unrecorded'] == 2
              and r['shapes'] == {'forge': 1, 'sentrix': 1}
              and r['engines'] == {'gemini-x': 1, 'gt': 1})
        print('fixture: %s (packs %d, recorded %d, unrecorded %d, shapes %s, engines %s)' % (
            'ok' if ok else 'FAILED', r['packs'], r['recorded'], r['unrecorded'], r['shapes'], r['engines']))
        # THE EDITED RECORD, BOTH WAYS. A well-formed edit is accepted; a cell claimed as both hand-written and
        # agent-edited is refused, because "hand" is the one thing an agent edit is not.
        good = {'machine': 'gemini-x', 'date': '2026-12-06', 'hand': [],
                'edited': [{'key': 'Menu', 'by': 'agent', 'date': '2027-01-02', 'note': 'main instructed the sense fix'}]}
        clash = {'machine': 'gemini-x', 'date': '2026-12-06', 'hand': ['Menu'],
                 'edited': [{'key': 'Menu', 'by': 'agent', 'date': '2027-01-02', 'note': 'x'}]}
        probs = edited_problems(clash, None)
        edited_ok = (edited_problems(good, None) == [] and len(probs) == 1 and 'also in hand' in probs[0]
                     and edited_problems({'edited': [{'key': 'X', 'by': 'hand', 'date': 'd', 'note': 'n'}]}, None) != [])
        ok = ok and edited_ok
        print('edited fixture: %s (a well-formed edit accepted, a cell claimed as both hand and edited refused, '
              'by=hand refused)' % ('ok' if edited_ok else 'FAILED'))
        # The reading fixture: one read, one unnamed, and two unread - one that says reviewed false and one
        # with no _meta at all. A pack with no record is counted as machine text nobody has read, never as
        # human, and it stays in the denominator.
        for rel, body in FIXTURE_READINGS.items():
            os.makedirs(os.path.join(root, os.path.dirname(rel)), exist_ok=True)
            open(os.path.join(root, rel), 'w', encoding='utf-8').write(body)
        PRODUCTS['FIXTURE2'] = 'b'
        rows2 = survey(root, only='fixture2')
        del PRODUCTS['FIXTURE2']
        r2 = rows2[0]
        ok2 = (r2['packs'] == 4 and r2['readings'] == {'read': 1, 'unnamed': 1, 'unread': 2}
               and r2['readers'] == {'Nadia': 1})
        print('reading fixture: %s (packs %d, %s, readers %s)' % (
            'ok' if ok2 else 'FAILED', r2['packs'], r2['readings'], r2['readers']))
        # The engine fixture, both ways: machine true WITH an engine is a valid record, machine true WITHOUT
        # one is a claim with nobody behind it, and the literal unknown-engine is a value rather than a gap.
        for rel, body in FIXTURE_ENGINE.items():
            os.makedirs(os.path.join(root, os.path.dirname(rel)), exist_ok=True)
            open(os.path.join(root, rel), 'w', encoding='utf-8').write(body)
        PRODUCTS['FIXTURE3'] = 'c'
        rows3 = survey(root, only='fixture3')
        del PRODUCTS['FIXTURE3']
        r3 = rows3[0]
        ok3 = (r3['unnamed_engine'] == ['FIXTURE3|fr.json']
               and engine_of({'machine': True, 'engine': 'gt'}) == 'gt'
               and engine_of({'machine': 'unknown-engine'}) == 'unknown-engine'
               and engine_of({'machine': True}) is None
               and engine_of({'machine': False}) is None)
        print('engine fixture: %s (unnamed engine %s)' % ('ok' if ok3 else 'FAILED', r3['unnamed_engine']))
        return 0 if (ok and ok2 and ok3) else 1

    if a.dir:
        rel = os.path.relpath(os.path.abspath(a.dir), os.path.abspath(a.root)).replace('\\', '/')
        label = next((name for name, path in PRODUCTS.items() if path == rel), rel)
        saved = dict(PRODUCTS)
        PRODUCTS.clear(); PRODUCTS[label] = rel
        try:
            rows = survey(a.root, None)
        finally:
            PRODUCTS.clear(); PRODUCTS.update(saved)
    else:
        only = {x.strip().lower() for x in a.only.split(',') if x.strip()}
        rows = survey(a.root, only or None)
    total = sum(r['packs'] for r in rows)
    if not total:
        print('read 0 packs across %d product directory/directories under %s, so nothing is answered (exit 3)'
              % (len(rows), a.root))
        return 3
    if a.count:
        return count_report(rows)
    claims = load_claims(a.claims)
    if a.record_claims:
        doc = {'why': 'Packs that make a claim with nobody behind it, recorded on the day the rule landed. This '
                      'list may only shrink: a pack that stops making the claim is removed in the same commit, '
                      'and a pack that starts making one fails the gate rather than joining the list.',
               'recorded_on': time.strftime('%Y-%m-%d'),
               'expires': a.claims_expiry,
               'unnamed_reader': sorted(p for r in rows for p in r.get('unnamed_reader', [])),
               'unnamed_engine': sorted(p for r in rows for p in r.get('unnamed_engine', []))}
        with open(a.claims, 'w', encoding='utf-8') as f:
            json.dump(doc, f, ensure_ascii=False, indent=1)
            f.write('\n')
        print('wrote %s: %d unnamed reader(s), %d unnamed engine(s), expires %s'
              % (a.claims, len(doc['unnamed_reader']), len(doc['unnamed_engine']), a.claims_expiry))
        return 0
    claim_bad = 0
    for field, label, sentence in (
            ('unnamed_reader', 'UNNAMED READER',
             'pack(s) claim a person read them and name nobody'),
            ('unnamed_engine', 'UNNAMED ENGINE',
             'pack(s) say a machine wrote them and name no engine - write unknown-engine in the pack if that '
             'is the truth, because a missing field is not a value')):
        found = sorted(p for r in rows for p in r.get(field, []))
        recorded = set(claims.get(field, [])) if claims else set()
        print('%s: %d %s' % (label, len(found), sentence))
        if found:
            for p in found[:20]:
                print('   ' + p + ('' if p in recorded else '   NEW'))
            if len(found) > 20:
                print('   ... and %d more' % (len(found) - 20))
        new = [p for p in found if p not in recorded]
        gone = sorted(recorded - set(found))
        if new:
            claim_bad += len(new)
            print('   %d of these are not in %s: a new claim with nobody behind it fails the gate.' % (len(new), a.claims))
        if gone:
            print('   %d recorded claim(s) no longer made - remove them from %s in this same commit, so the list '
                  'only shrinks:' % (len(gone), a.claims))
            for p in gone[:10]:
                print('      ' + p)
        if claims and claims.get('expires'):
            print('   recorded list expires %s' % claims['expires'])
    if claim_bad and a.strict:
        return 1
    # The rule is forward-only: a pack that already exists and says nothing about its origin stays that way
    # until someone fills it, and every NEW pack has to answer. A baseline of the ones that predate the rule
    # is the only way to say that without either excusing them forever or turning the fleet red in one day.
    unrecorded = []
    stale_hand = []
    scanned = set()
    english_source = 0
    for r in rows:
        d = os.path.join(a.root, r['dir'])
        if not r['packs']:
            continue
        for f in pack_files(d):
            stem = os.path.basename(f).rsplit('.', 1)[0]
            if os.path.basename(f) in SKIP or not LOCALE.match(stem):
                if os.path.basename(f) in ('en.json', 'en.js') and os.path.isdir(d):
                    english_source += 1
                continue
            # A pack's name has to say where it is, because two sets can hold the same locale: FORGE has both
            # i18n/ar.json and i18n/apps/ar.json, and a name of "FORGE|ar.json" for both would make the baseline
            # ambiguous and leave a reader unable to tell which pack a line is about. A top-level pack keeps the
            # bare name, so every line written before this change still matches its own pack.
            relf = os.path.relpath(f, d).replace(os.sep, '/')
            ident = '%s|%s' % (r['product'], relf)
            scanned.add(ident)
            meta = read_meta(f)
            if shape_of(meta):
                broken = hand_claim_broken(meta, f)
                if broken:
                    stale_hand.append('%s|%s (claims all %d cells, carries %d now)' % (r['product'], relf, broken[0], broken[1]))
                continue
            unrecorded.append(ident)

    if a.record_baseline:
        doc = {'why': ('Packs that were in the tree on 2026-12-22, when the _meta rule became forward-only: they '
                       'may be unrecorded until someone fills them, and this list only shrinks. A pack that is '
                       'not here and does not say who wrote it fails the gate - a NEW pack cannot join them.'),
               'recorded_on': '2026-12-22', 'packs': sorted(unrecorded)}
        os.makedirs(os.path.dirname(a.baseline) or '.', exist_ok=True)
        json.dump(doc, open(a.baseline, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        open(a.baseline, 'a', encoding='utf-8').write('\n')
        print('baseline written: %d pack(s) that predate the rule -> %s' % (len(unrecorded), a.baseline))
        return 0

    base = None
    try:
        base = set(json.load(open(a.baseline, encoding='utf-8')).get('packs') or [])
    except Exception:
        base = None

    if a.json:
        print(json.dumps(rows, ensure_ascii=False, indent=1))
        return 0
    print('read %d pack(s) across %d product director(ies) under %s' % (total, len(rows), a.root))
    bad = 0
    for r in rows:
        if not r['packs']:
            print('%-12s %-34s %s' % (r['product'], r['dir'], r.get('note', 'no packs')))
            continue
        if r['missing']:
            bad += 1
            print('%-12s %-34s packs %3d  recorded %3d  UNRECORDED %3d%s%s' % (
                r['product'], r['dir'], r['packs'], r['recorded'], r['unrecorded'],
                ('  (%s)' % ', '.join('%s %d' % (k, v) for k, v in r['shapes'].items())) if r['shapes'] else '',
                where_phrase(r)))
        else:
            print('%-12s %-34s packs %3d  recorded %3d  ok%s%s' % (
                r['product'], r['dir'], r['packs'], r['recorded'],
                ('  (%s; engines %s)' % (', '.join('%s %d' % (k, v) for k, v in r['shapes'].items()),
                                         ', '.join(sorted(r['engines'])) or 'none named')) if r['shapes'] else '',
                where_phrase(r)))
    edits = [(r['product'], p) for r in rows for p in r.get('edit_problems', [])]
    if edits:
        bad += 1
        print('EDIT RECORD REFUSED (%d): an agent edit names the cell, who, when and why, and never claims a person wrote it:' % len(edits))
        for prod, p in edits[:20]:
            print('   %s|%s' % (prod, p))
        if len(edits) > 20:
            print('   ... and %d more' % (len(edits) - 20))
    print('edited cells: %d - cells a machine wrote and an agent changed on instruction, recorded as their own state'
          % sum(r.get('edited_cells', 0) for r in rows))
    if bad:
        print('%d product(s) carry packs that cannot say who wrote them' % bad)

    if english_source:
        print('English source pack(s) not counted as translations: %d - en is the key space itself, not a '
              'translation of one, so it owes no author. Named so the exemption is visible rather than silent.'
              % english_source)
    new = [p for p in unrecorded if base is None or p not in base]
    # Only the packs this run actually looked at can be "recorded since": a scan of one directory must not
    # report the other products' baselined packs as fixed, which is what a plain set difference did.
    fixed = sorted((base & scanned) - set(unrecorded)) if base else []
    if base is None:
        print('NO BASELINE at %s: every unrecorded pack counts as new, which would fail the gate on the packs that '
              'predate the rule. Write it with --record-baseline in the commit that adopts the rule.' % a.baseline)
        return 1 if a.strict else 0
    if new:
        print('NEW pack(s) that cannot say who wrote them (%d) - _meta with machine, date and hand is required '
              'for anything added after 2026-12-22:' % len(new))
        for p in new[:20]:
            print('   ' + p)
        if len(new) > 20:
            print('   ... and %d more' % (len(new) - 20))
    if fixed:
        print('RECORDED since the baseline was taken (%d) - remove these lines from %s in this same commit, so the '
              'list only shrinks:' % (len(fixed), a.baseline))
        for p in fixed[:20]:
            print('   ' + p)
    if stale_hand:
        print('HAND CLAIM NO LONGER HOLDS (%d) - a pack whose hand is ["*"] has gained or lost cells since it was '
              'recorded, so the claim covers a pack that no longer exists. Re-record it in the commit that changed it:'
              % len(stale_hand))
        for x in stale_hand[:20]:
            print('   ' + x)
    if not new and not fixed and not stale_hand:
        print('forward-only rule holds: %d pack(s) unrecorded, all of them in the baseline; no new pack lacks _meta'
              % len(unrecorded))
    return 1 if (a.strict and (new or fixed or stale_hand)) else 0


if __name__ == '__main__':
    sys.exit(main())
