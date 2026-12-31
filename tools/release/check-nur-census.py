#!/usr/bin/env python3
"""The census a Nur package ships must describe the packs that package carries.

WHY THIS EXISTS. Nour-1.0.20.apk shipped assets/www/i18n/census.json saying "keys": 0 for 92 of its
93 packs while every one of those packs held 329 string cells, saying 93 packs where the package
carries 96 i18n JSON files, and saying 92 packs unfilled while 7 carried 565 translated strings. The
package's census was byte-identical to the deployment it was pinned to, so every existing check passed:
the mirror verified each file's sha256 against the manifest, and the manifest described the deployment.
What none of them asked was whether the census described the packs beside it. A census is a number a
person reads to decide whether a language is finished, so a census that describes a different tree is
worse than no census at all.

WHAT IT CHECKS, per pack in the package, from the pack file itself:
  keys            the pack's string cells (a pack may also carry non-cell entries: a flag, a provenance
                  block - those are counted as `entries`, never as cells)
  entries         every entry in the file, cells and non-cells alike
  prose           cells whose key is three words or more, the census's own definition
  chrome_covered  the asked keys the pack answers with a non-empty value that is not the English text
  chrome_missing  the asked keys it does not
A cell counts as translated when it is a non-empty string that differs from the English. That rule
cannot tell a correct translation from a wrong one - it measures whether a language is real, not
whether it is right - and it cannot see a string the app writes at runtime.

    python3 tools/release/check-nur-census.py <assets/www> [--table]
    python3 tools/release/check-nur-census.py --self-test

Exit 0 every row agrees with its pack, 1 a row disagrees (both numbers named), 3 it could not look -
no census, no packs, no asked-key list. A check that could not look has not answered.

THIS SCRIPT ONLY VERIFIES. The writer lives in nur-web: `node census_lang.js` reads the packs in that
tree and writes i18n/census.json, and nur-web's own gate (check_census_current.js) requires the committed
file to be what the generator produces. This checker asks the other question - whether the census in the
PACKAGE describes the packs in the package - and it must not answer it by editing the package.

That was learned the hard way on 2026-12-29. This script briefly carried a --write mode and the workflow
ran it before the check: run 52612270099 corrected 93 rows, printed "wrote 93 row(s) into .../census.json
from the packs in this package", and then exited 1 on the disagreements it had just replaced, so `set -e`
stopped the step and the correction died with the runner. Run 52617301382 fixed that and got one gate
further: the correction made the package differ from the deployment it was pinned to, and the manifest
check refused it - "NOT THE MANIFEST'S BYTES 1, first ten: i18n/census.json", "FAIL: the package is not
the tree the manifest describes, so it is not signed". Both refusals are right. A package cannot both be
the tree the manifest describes and carry a census that tree does not describe, so the correction belongs
upstream, in the tree that deploys, and the package only checks.

--table PRINTS THE WHOLE DISTRIBUTION rather than the disagreements, because a check that prints only
what is wrong cannot say what the 77 packs at 0 have in common. A census row with no pack file is
printed as `no-pack` and a pack with no row as `no-row`, named and never counted as a zero: "0 of 327"
and "there is no file to ask" are different facts, and the second one is not a measurement.
"""
import argparse
import glob
import json
import os
import shutil
import sys
import tempfile

META = lambda k: k.startswith('_')
# Files in i18n/ that are documents ABOUT the packs rather than packs: the census itself, the asked-key
# list, the language index, and coverage.json - a three-cell report derived from the census, which app.js
# reads to show how much of the chrome each language answers. Measured: run 53015972100 on 2026-12-31 read
# 95 packs of 98 JSON files and refused the package with "coverage: the pack is in the package and the census
# has no row for it", naming a derived report as an untranslated language.
#
# This list is now belt to the index's braces, not the only guard: read_packs() asks the same question the
# census writer asks - is this code one the app offers as a language - so a document cannot become a language
# whatever it is called. The names stay because they cost nothing and because a tree with no index.json falls
# back to the shape rule, where a name is still the only thing that can tell a three-cell report from a pack.
# A skip list nobody can explain is how the next person adds a fifth entry for a real pack: if you add one,
# say here what the file is and why it is not a language.
SKIP = ('census', 'chrome-keys', 'index', 'coverage')
# English is the key space, not a translation: en.json is 327 cells that each echo their own key, so a row
# for it would read "0 of 327 translated" and be true and useless at once. It is named `source` in the table
# and never counted as a gap, because the census counts translations and English is the thing translated from.
SOURCE = 'en'


def load(path):
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)


def is_pack(d):
    if not isinstance(d, dict):
        return False
    cells = [v for k, v in d.items() if not META(k)]
    strings = [v for v in cells if isinstance(v, str)]
    return bool(strings) and len(strings) * 2 >= len(cells)


def read_packs(i18n):
    """Which files in i18n/ are packs, and which rule decided it.

    The census writer - `node census_lang.js` in nur-web - never globs: it reads i18n/index.json and iterates
    the language list there, so it cannot row a document by mistake. This verifier used to ask a different
    question - does this file look like strings - and on 2026-12-31 it read i18n/coverage.json, a report
    derived from the census, as a language with no row and refused the package. Naming that one file fixes
    the case; asking the writer's question fixes the class. The shape rule stays as the fallback for a tree
    that carries no index.json, and the caller prints which rule answered, because a tree verified by one
    rule and a tree verified by the other must not read the same.
    """
    found = sorted(glob.glob(os.path.join(i18n, '*.json')))
    listed, rule = None, 'shape (no i18n/index.json in this tree, so a pack is whatever looks like one)'
    try:
        idx = load(os.path.join(i18n, 'index.json'))
        codes = [L.get('code') for L in (idx.get('languages') or []) if isinstance(L, dict) and L.get('code')]
        if codes:
            listed = set(codes)
            rule = 'index (i18n/index.json lists %d language(s))' % len(codes)
    except (OSError, ValueError):
        pass
    packs = {}
    for path in found:
        code = os.path.basename(path)[:-5]
        if code in SKIP:
            continue
        try:
            d = load(path)
        except (OSError, ValueError):
            continue
        if listed is not None:
            if code not in listed:
                continue
        elif not is_pack(d):
            continue
        packs[code] = d
    return packs, found, rule


def counts(d, chrome):
    """What this pack holds, counted from the pack alone."""
    cells = {k: v for k, v in d.items() if not META(k) and isinstance(v, str)}
    translated = {k for k, v in cells.items() if v.strip() and v != k}
    answered = [k for k in chrome if k in translated]
    missing = [k for k in chrome if k not in translated]
    echo = [k for k in chrome if k in cells and cells[k] == k]
    prose = sum(1 for k in cells if len([w for w in k.split() if w.strip()]) >= 3)
    return {'cells': len(cells), 'entries': len(d), 'prose': prose,
            'answered': len(answered), 'missing': missing, 'echo': len(echo)}


def row_for(rows, code):
    return next((r for r in rows if r.get('code') == code), None)


def compare(packs, rows, chrome):
    """Every place a row and the pack beside it disagree. Pure: it writes nothing."""
    findings = []
    for code in sorted(packs):
        if code == SOURCE:
            continue
        c = counts(packs[code], chrome)
        row = row_for(rows, code)
        if row is None:
            findings.append('%s: the pack is in the package and the census has no row for it' % code)
            continue
        if row.get('keys') != c['cells']:
            findings.append('%s: the census says %r key(s); i18n/%s.json holds %d string cell(s) in %d entries'
                            % (code, row.get('keys'), code, c['cells'], c['entries']))
        if row.get('prose') is not None and row['prose'] != c['prose']:
            findings.append('%s: the census says %r prose entr(y/ies); i18n/%s.json holds %d keys of three words or more'
                            % (code, row['prose'], code, c['prose']))
        if row.get('chrome_covered') is not None and row['chrome_covered'] != c['answered']:
            findings.append('%s: the census says %r of the %d asked keys are answered; i18n/%s.json answers %d'
                            % (code, row['chrome_covered'], len(chrome), code, c['answered']))
    return findings


def table(packs, rows, chrome):
    """The whole distribution, one line per code, named rather than zeroed when there is no file."""
    lines = ['code\tcensus_covered\treal_answered\tenglish_echo\tasked_missing\tentries\tstatus']
    seen = set()
    for row in rows:
        code = row.get('code') or '?'
        seen.add(code)
        if code in packs:
            c = counts(packs[code], chrome)
            claim = row.get('chrome_covered')
            status = 'agree' if claim == c['answered'] else 'disagree'
            lines.append('\t'.join(str(x) for x in (code, '' if claim is None else claim, c['answered'],
                                                    c['echo'], len(c['missing']), c['entries'], status)))
        else:
            lines.append('\t'.join(str(x) for x in (code, '' if row.get('chrome_covered') is None else row['chrome_covered'],
                                                    '-', '-', '-', '-', 'no-pack')))
    for code in sorted(packs):
        if code in seen:
            continue
        if code == SOURCE:
            lines.append('\t'.join(str(x) for x in (code, '-', '-', '-', '-', '-', 'source')))
            continue
        c = counts(packs[code], chrome)
        lines.append('\t'.join(str(x) for x in (code, '-', c['answered'], c['echo'], len(c['missing']), c['entries'], 'no-row')))
    return lines


def self_test():
    """A fixture with a known answer: the table names what it cannot measure, and the check fails when the
    census is wrong and passes when it is right. A verifier proved only in one direction is a verifier that
    might be agreeing with anything."""
    tmp = tempfile.mkdtemp(prefix='nur-census-selftest-')
    try:
        www = os.path.join(tmp, 'www')
        i18n = os.path.join(www, 'i18n')
        os.makedirs(i18n)

        def w(name, doc):
            with open(os.path.join(i18n, name), 'w', encoding='utf-8') as fh:
                json.dump(doc, fh, ensure_ascii=False, indent=1)

        keys = ['Alpha', 'Beta', 'Gamma']
        w('chrome-keys.json', {'count': len(keys), 'keys': keys})
        w('en.json', {k: k for k in keys})
        w('xx.json', {'Alpha': '\u0391', 'Beta': '\u0392', 'Gamma': '\u0393'})   # 3 translated
        w('yy.json', {k: k for k in keys})                            # 0 translated, 3 echoed
        w('census.json', {'version': 2, 'packs': [
            {'code': 'xx', 'path': 'i18n/xx.json', 'keys': 3, 'prose': 0, 'chrome_covered': 0},
            {'code': 'yy', 'path': 'i18n/yy.json', 'keys': 3, 'prose': 0, 'chrome_covered': 3},
            {'code': 'zz', 'path': None, 'keys': 0, 'unfilled': True},
        ]})
        packs, _, rule = read_packs(i18n)
        chrome = load(os.path.join(i18n, 'chrome-keys.json'))['keys']
        census = load(os.path.join(i18n, 'census.json'))
        fails = []

        counted = [0]

        def want(label, got, expected):
            counted[0] += 1
            if got != expected:
                fails.append('%s: expected %r, got %r' % (label, expected, got))

        want('packs read', sorted(packs), ['en', 'xx', 'yy'])
        rows = {line.split('\t')[0]: line.split('\t') for line in table(packs, census['packs'], chrome)[1:]}
        want('xx real', rows['xx'][2], '3')
        want('xx status', rows['xx'][6], 'disagree')
        want('yy real', rows['yy'][2], '0')
        want('yy echo', rows['yy'][3], '3')
        want('zz status', rows['zz'][6], 'no-pack')     # named, never counted as a zero
        want('en status', rows['en'][6], 'source')      # the key space, not a gap

        findings = compare(packs, census['packs'], chrome)
        want('a wrong census is refused', len(findings), 2)          # xx and yy
        want('and each finding names its pack', sorted(f.split(':')[0] for f in findings), ['xx', 'yy'])
        want('a pack with no row is named as such, not counted', 
             any('no row' in f for f in findings) is False and rows['en'][6] == 'source', True)

        # The other direction: correct the two rows by hand and the check must pass. If it cannot pass, a green
        # from this script would mean nothing.
        row_for(census['packs'], 'xx')['chrome_covered'] = 3
        row_for(census['packs'], 'yy')['chrome_covered'] = 0
        want('a correct census passes', compare(packs, census['packs'], chrome), [])

        # And the shape that made this file worth writing: a pack holding the English key in every cell reads 0.
        w('zz.json', {k: k for k in keys})
        packs, _, rule = read_packs(i18n)
        row_for(census['packs'], 'zz')['chrome_covered'] = 3
        echo_findings = compare(packs, census['packs'], chrome)
        want('a pack that echoes English is refused twice: its cell count and its coverage', len(echo_findings), 2)
        want('and the coverage finding says it answers 0', any('answers 0' in f for f in echo_findings), True)

        # The shape that failed a real run: a derived document sitting among the packs. coverage.json is three
        # cells derived from the census, and a verifier that reads it as a language refuses every package.
        w('coverage.json', {'note': 'derived from the census', 'generated_from': '2026-12-31',
                            'languages': {'xx': {'covered': 3}}})
        packs, _, rule = read_packs(i18n)
        want('a derived document among the packs is not read as a pack', 'coverage' in packs, False)
        # the fixture's zz pack is the echo case from the assertion above; bring its row back in line so the
        # only thing left to disagree about is the document that is not a pack
        zrow = row_for(census['packs'], 'zz')
        zrow.update({'path': 'i18n/zz.json', 'keys': 3, 'prose': 0, 'chrome_covered': 0, 'unfilled': False})
        want('and the check passes on a tree whose only extra file is that document',
             compare(packs, census['packs'], chrome), [])
        # The other direction of the same fix: a real pack with no row must still be refused, or the skip list
        # above would be a way to silence the check rather than a way to name what is not a pack.
        census['packs'] = [r for r in census['packs'] if r.get('code') != 'xx']
        norow = compare(packs, census['packs'], chrome)
        want('a real pack with no row is still refused', any(f.startswith('xx') and 'no row' in f for f in norow), True)

        # The rule that chose the packs is reported, and the two rules must not read the same: a tree checked by
        # the index and a tree checked by shape are different claims about what was verified.
        want('a tree with no index.json reports the shape rule', rule.startswith('shape'), True)
        w('big.json', {'Key number %d' % i: 'x' for i in range(300)})
        shape_packs, _, _ = read_packs(i18n)
        want('under the shape rule a 300-cell file is a pack', 'big' in shape_packs, True)
        w('index.json', {'version': 1, 'note': 'the codes the app offers', 'languages': [
            {'code': c} for c in ('en', 'xx', 'yy', 'zz')]})
        index_packs, _, index_rule = read_packs(i18n)
        want('a tree with index.json reports the index rule', index_rule.startswith('index'), True)
        want('and a 300-cell file the app does not offer is not a pack', 'big' in index_packs, False)
        want('while a listed code with a pack still is', 'xx' in index_packs, True)

        if fails:
            for line in fails:
                print('SELFTEST FAIL: ' + line)
            return 1
        # The count is read from the assertions that ran, not typed: a sentence naming a number is wrong the
        # first time someone adds a case and forgets the sentence.
        print('SELFTEST OK: %d assertions - the table names a pack with no file and a pack with no row instead of '
              'counting them as zero, English is named as the source rather than a 0, a wrong census is refused '
              'with each finding naming its pack, a correct one passes, a pack that echoes the English reads 0, '
              'a derived document among the packs is not read as a language, an unlisted 300-cell file is not one '
              'either when the index is there, a real pack with no row is still refused, and the rule that chose '
              'the packs is named in the output' % counted[0])
        return 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('www', nargs='?', help='the packaged site root, the directory holding i18n/')
    ap.add_argument('--table', action='store_true', help='print every row and every pack as a TSV distribution instead of only the disagreements')
    ap.add_argument('--self-test', action='store_true', help='prove the table and both directions of the check on a fixture with a known answer')
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    if not args.www:
        ap.error('the packaged site root is required unless --self-test is given')

    i18n = os.path.join(args.www, 'i18n')
    census_path = os.path.join(i18n, 'census.json')
    chrome_path = os.path.join(i18n, 'chrome-keys.json')
    for path in (census_path, chrome_path):
        if not os.path.exists(path):
            print('COULD-NOT-RUN: %s is not in the package, so no row was compared' % path)
            return 3

    packs, found, rule = read_packs(i18n)
    print('read %d pack(s) of %d JSON file(s) in %s - packs chosen by %s' % (len(packs), len(found), i18n, rule))
    if not packs:
        print('COULD-NOT-RUN: no pack in %s, so nothing was compared' % i18n)
        return 3

    try:
        census = load(census_path)
        chrome = load(chrome_path).get('keys') or []
    except (OSError, ValueError) as exc:
        print('COULD-NOT-RUN: %s or the asked-key list does not parse (%s)' % (census_path, exc))
        return 3
    if not chrome:
        print('COULD-NOT-RUN: the asked-key list is empty, so chrome coverage was not compared')
        return 3
    rows = census.get('packs') if isinstance(census.get('packs'), list) else []
    if not rows:
        print('COULD-NOT-RUN: %s carries no rows, so there is nothing to compare' % census_path)
        return 3

    if args.table:
        print('\n'.join(table(packs, rows, chrome)))
        return 0

    findings = compare(packs, rows, chrome)
    if findings:
        for line in findings[:40]:
            print('FAIL: ' + line)
        if len(findings) > 40:
            print('FAIL: ... and %d more' % (len(findings) - 40))
        print('FAIL: %d disagreement(s) between the census and the packs in this package. Regenerate the census '
              'where it is written rather than carrying one forward.' % len(findings))
        return 1
    print('ok: %d census row(s) agree with the packs beside them in this package' % len(packs))
    return 0


if __name__ == '__main__':
    sys.exit(main())
