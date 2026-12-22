#!/usr/bin/env python3
"""Compare the number of languages a product claims with the number of packs it actually ships.

    python3 tools/i18n/lang-claim.py --spec tools/i18n/language-claims.json [--root .]
    python3 tools/i18n/lang-claim.py --fixtures

WHY. FORGE's site says "in 98 languages" and "a language switcher (98 languages, machine translation)"; its
desk tree ships no pack directory at all, and the served site carries fifteen packs. The number is a claim
nothing checks, which is the same failure as reading a language list as working languages - except that this
one is in the copy a customer reads.

WHAT IT DOES. For each product in the spec it reads the files (or URLs) where the claim is made, extracts
every "<number> languages" it finds, counts the packs in the directories that would honour the claim, and
fails when the two disagree. A product that claims a number and ships no pack directory is a failure, not a
skip: nothing ships, so nothing honours the claim.

WHAT IT CANNOT DO. It reads a number, not a meaning: "98 languages" about the switcher a generated site gets
and "98 languages" about the app's own interface are different claims with the same shape, so the spec names
which directories honour each claim. It also cannot tell a real pack from a file named like one - the count is
files whose name is a locale and whose body is not empty.

EXIT. 0 every claim matches what ships; 1 a claim is larger than what ships; 3 nothing was read.
"""
import json, os, re, subprocess, sys, tempfile, shutil, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
LOCALE = re.compile(r'^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$')
CLAIM = re.compile(r'(\d{1,3})\s*(?:languages|langues|idiomas|linguas|sprachen|لغات|diller|язык)', re.I)

def read(src, root):
    if re.match(r'^https?://', src):
        req = urllib.request.Request(src, headers={'User-Agent': 'Mozilla/5.0 (compatible; lang-claim)'})
        return urllib.request.urlopen(req, timeout=30).read().decode('utf-8', 'replace')
    path = src if os.path.isabs(src) else os.path.join(root, src)
    return open(path, encoding='utf-8', errors='replace').read()

def packs_in(path):
    """(packs that are not English, whether an English pack exists). The claim may or may not count English,
    so both are printed: a product claiming 98 that ships 97 plus an English pack is not one short, it is
    counting differently, and the reader should see which."""
    if not os.path.isdir(path):
        return None
    n = 0; has_en = False
    for f in os.listdir(path):
        stem, dot, ext = f.rpartition('.')
        if not dot or ext not in ('json', 'js'):
            continue
        if not LOCALE.match(stem):
            continue
        if stem == 'en':
            has_en = True
            continue
        try:
            body = open(os.path.join(path, f), encoding='utf-8', errors='replace').read()
        except Exception:
            continue
        if not body.strip() or body.strip() == '{}':
            continue
        n += 1
    return (n, has_en)

def complete_maps(nat):
    """The maps that carry every English key.

    The record beside this tool states them, and a live measurement does not: the census emits per-map
    rows, not a summary. Reading only the record printed "complete maps: none" beside a measurement of
    Arabic at 218 of 218 keys - the line contradicting the table under it. So a map is complete when its
    own row carries every key, and the record is used only when there are no rows to read.
    """
    if nat.get('complete_maps'):
        return nat['complete_maps']
    rows = nat.get('rows') or []
    total = nat.get('english_keys')
    if not rows or not total:
        return []
    return [r['tag'] for r in rows if r.get('keys') == total]


def measure_native(path):
    """Call the census tool for a native dictionary. Returns its parsed row, or {'unmeasured': reason}."""
    tool = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'redline-tr-census.py')
    if not os.path.exists(path):
        # The repository this file lives in is private. A lane that cannot read it still has to be able to
        # read the row, so a measurement taken from the file is kept beside this tool with its provenance
        # (blob sha1, commit, date). It is used only when the file itself cannot be read, and it says so.
        rec_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'redline-native-dict.json')
        try:
            rec = json.load(open(rec_path, encoding='utf-8'))
        except Exception:
            rec = None
        if rec and rec.get('file') and path.replace('\\', '/').endswith(rec['file']):
            out = dict(rec); out['source'] = 'record'
            return out
        return {'unmeasured': path + ' is not readable from this lane'}
    try:
        out = subprocess.run([sys.executable, tool, '--file', path, '--json'],
                             capture_output=True, text=True, timeout=120)
    except Exception as e:
        return {'unmeasured': 'the census tool did not run: %s' % e}
    if out.returncode != 0:
        return {'unmeasured': (out.stdout or out.stderr).strip().split('\n')[-1]}
    return json.loads(out.stdout)


def ensure_clone(prod, root):
    """Clone a product's declared repository when its packs are not here.

    A row whose tree is not checked out cannot be measured, and "cannot be measured" is not "ships
    nothing": the first version of this file read FORGE's desk tree, which carries no packs at all, and
    reported 98 claimed against 0 shipped. The repository is named in the spec, so the row can be measured
    instead of guessed at - and when the clone cannot be made, the row says which repository at which path
    it needed, never a count of zero.
    """
    c = prod.get('clone') or {}
    repo, path = c.get('repo'), c.get('path')
    if not repo or not path:
        return None
    dest = path if os.path.isabs(path) else os.path.join(root, path)
    if os.path.isdir(dest):
        return None
    tok = os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN') or ''
    helper = os.path.join(os.path.dirname(HERE), 'release', 'git-auth.sh')
    clone = ['clone', '--quiet', '--depth', '1', 'https://github.com/%s.git' % repo, dest]
    # With a token, through the helper: the header goes on the command line, so the clone's .git/config
    # carries no credential. Without one, plain git, which works for a public repository.
    cmd = (['bash', helper, tok] if tok and os.path.isfile(helper) else ['git']) + clone
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        return 'could not clone %s at %s: %s' % (repo, path, (r.stderr or r.stdout).strip()[:200])
    return None


def run(spec, root='.', clone_ok=False):
    rows = []
    for prod in spec['products']:
        claims = []
        errors = []
        # Cloned first: the claim lives in the same tree as the packs, and a row that reads the copy before
        # the tree is there reports "could not read" about a file the clone a line later provides.
        if clone_ok:
            err = ensure_clone(prod, root)
            if err:
                errors.append(err)
        for src in prod.get('claim_files', []):
            try:
                text = read(src, root)
            except Exception as e:
                errors.append('could not read %s: %s' % (src, e)); continue
            claims += [int(x) for x in CLAIM.findall(text)]
        # A product that vendors the same packs in two trees (CORTEX keeps a copy under site-src) must not
        # count them twice: the claim is about how many languages the product ships, not how many files the
        # repository holds. The largest directory is the count.
        shipped = 0; has_en = False; missing = []; seen = []
        for d in prod.get('pack_dirs', []):
            got = packs_in(d if os.path.isabs(d) else os.path.join(root, d))
            if got is None:
                missing.append(d)
            else:
                seen.append((d, got[0] + (1 if got[1] else 0)))
                shipped = max(shipped, got[0]); has_en = has_en or got[1]
        # A product whose English is the source strings rather than a pack still ships English. EON's i18n
        # directory holds 97 locale packs and no en.js, so counting packs alone reads 97 against a claim of
        # 98 and calls a true statement false. The spec declares it rather than the reader guessing it.
        if prod.get('english_is_source'):
            has_en = True
        # A product whose languages are not in a pack directory at all. REDLINE's 95 languages are an
        # object Tr in the Android app, keyed by tag with the English text as the key; a census that counts
        # directories reads that as zero languages, which is a number somebody acts on. So the surface is
        # named here and measured when the file is readable, and said out loud as unmeasured when it is not.
        native = {}
        for nd in prod.get('native_dict', []):
            path = nd if os.path.isabs(nd) else os.path.join(root, nd)
            native[nd] = measure_native(path)
        rows.append({'product': prod['name'], 'claims': sorted(set(claims)), 'shipped': shipped + (1 if has_en else 0), 'dirs': seen,
                     'missing_dirs': missing, 'errors': errors, 'note': prod.get('note', ''), 'native': native,
                     'moved_from': prod.get('moved_from'), 'clone': prod.get('clone')})
    return rows

def report(rows):
    bad = 0
    for r in rows:
        if r['errors']:
            print('%-8s COULD-NOT-RUN: %s' % (r['product'], '; '.join(r['errors']))); bad += 1; continue
        for path, nat in (r.get('native') or {}).items():
            if 'unmeasured' in nat:
                print('%-8s native dictionary %s - NOT MEASURED from this lane (%s). That is not zero languages: '
                      'its maps are the product\'s interface in every language it ships.'
                      % (r['product'], path, nat['unmeasured']))
            else:
                hand = nat.get('hand_written_by_person') or nat.get('hand_written') or []
                src = (' measured from the file' if nat.get('source') != 'record' else
                       ' measured %s from blob %s at %s' % (nat.get('measured_at'), str(nat.get('blob_sha1'))[:12], str(nat.get('commit'))[:9]))
                print('%-8s native dictionary: %d maps over %d English keys, %d of %d cells fall back to English, '
                      'complete maps: %s, hand-written by a person: %s;%s'
                      % (r['product'], nat['maps'], nat['english_keys'], nat['fallback_cells'], nat['cells'],
                         ', '.join(complete_maps(nat)) or 'none', ', '.join(hand) or 'none named', src))
        if r['missing_dirs'] and r.get('clone'):
            # Not a claim larger than what ships: a tree that is not here. Saying "ships 0" about it is the
            # error this file was written to stop - FORGE's 98 languages read as zero because the census
            # looked at a wrapper tree that carries no packs.
            print('%-8s COULD-NOT-RUN: needs a clone of %s at %s%s; nothing was counted for this product'
                  % (r['product'], r['clone'].get('repo'), r['clone'].get('path'),
                     (' (this row used to read %s)' % r['moved_from']) if r.get('moved_from') else ''))
            bad += 1
            continue
        if not r['claims']:
            # A product measured through a native dictionary has no pack count to print, and printing
            # "0 pack(s) ship" beside it would say zero languages again in the line below the one that
            # says it is not zero. The surface line above is the whole answer for that product.
            if (r.get('native') and not r['shipped']):
                continue
            print('%-8s no claim in the files named; %d pack(s) ship' % (r['product'], r['shipped'])); continue
        if r.get('moved_from') and not r['missing_dirs']:
            print('%-8s read from %s; this row used to read %s' % (r['product'], ', '.join(r['dirs'] and [d for d, _ in r['dirs']] or []), r['moved_from']))
        top = max(r['claims'])
        extra = (' missing: ' + ', '.join(r['missing_dirs'])) if r['missing_dirs'] else ''
        if r['shipped'] < top:
            bad += 1
            print('%-8s claims %-10s ships %3d  CLAIM > SHIPPED%s' % (r['product'], '/'.join(map(str, r['claims'])), r['shipped'], extra))
        else:
            print('%-8s claims %-10s ships %3d  ok%s' % (r['product'], '/'.join(map(str, r['claims'])), r['shipped'], extra))
    return 1 if bad else 0

def fixtures():
    ok = True
    def check(name, got, want):
        nonlocal ok
        if got != want:
            ok = False; print('FIXTURE FAILED %s: got %r want %r' % (name, got, want))
        else:
            print('fixture ok %s: %r' % (name, got))
    d = tempfile.mkdtemp()
    os.makedirs(os.path.join(d, 'packs'))
    open(os.path.join(d, 'packs', 'de.json'), 'w').write('{"A":"a"}')
    open(os.path.join(d, 'packs', 'fr.json'), 'w').write('{"A":"a"}')
    open(os.path.join(d, 'site.html'), 'w').write('<p>Builds in 3 languages.</p><p>98 languages, machine translation</p>')
    spec = {'products': [{'name': 'T', 'claim_files': ['site.html'], 'pack_dirs': ['packs']}]}
    r = run(spec, d)[0]
    check('every number in the copy is a claim', r['claims'], [3, 98])
    check('packs counted (English counts as one)', r['shipped'], 2)
    check('a claim larger than the packs fails', report([r]), 1)
    open(os.path.join(d, 'packs', 'es.json'), 'w').write('{}')
    check('an empty pack is not a pack', packs_in(os.path.join(d, 'packs')), (2, False))
    open(os.path.join(d, 'packs', 'en.json'), 'w').write('{"A":"A"}')
    check('an English pack is counted and flagged', packs_in(os.path.join(d, 'packs')), (2, True))
    spec2 = {'products': [{'name': 'U', 'claim_files': ['site.html'], 'pack_dirs': ['nope']}]}
    r2 = run(spec2, d)[0]
    check('missing directory is reported', r2['missing_dirs'], ['nope'])
    check('missing directory fails', report([r2]), 1)
    spec3 = {'products': [{'name': 'V', 'claim_files': [], 'pack_dirs': ['packs']}]}
    check('no claim, no failure', report(run(spec3, d)), 0)
    spec_nd = {'products': [{'name': 'X', 'claim_files': [], 'pack_dirs': [], 'native_dict': ['nope/Tr.kt']}]}
    rnd = run(spec_nd, d)[0]
    check('an unreadable native dictionary is named, not counted as zero',
          'unmeasured' in list(rnd['native'].values())[0], True)
    check('an unreadable native dictionary does not fail the run', report([rnd]), 0)
    spec4 = {'products': [{'name': 'W', 'claim_files': ['nofile.html'], 'pack_dirs': ['packs']}]}
    check('an unreadable claim file fails loudly', report(run(spec4, d)), 1)
    shutil.rmtree(d)
    return 0 if ok else 1

def main():
    a = sys.argv[1:]
    if '--fixtures' in a:
        return fixtures()
    def opt(n, d=None):
        return a[a.index(n) + 1] if n in a else d
    spec_path = opt('--spec')
    if not spec_path:
        print('usage: lang-claim.py --spec <json> [--root DIR] [--fixtures]')
        return 2
    spec = json.load(open(spec_path, encoding='utf-8'))
    rows = run(spec, opt('--root', '.'), clone_ok='--clone' in sys.argv)
    if not rows:
        print('COULD-NOT-RUN: the spec names no products'); return 3
    return report(rows)

if __name__ == '__main__':
    sys.exit(main())
