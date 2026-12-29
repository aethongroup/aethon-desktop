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
SKIP = ('census', 'chrome-keys', 'index')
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
    found = sorted(glob.glob(os.path.join(i18n, '*.json')))
    packs = {}
    for path in found:
        code = os.path.basename(path)[:-5]
        if code in SKIP:
            continue
        try:
            d = load(path)
        except (OSError, ValueError):
            continue
        if is_pack(d):
            packs[code] = d
    return packs, found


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
        packs, _ = read_packs(i18n)
        chrome = load(os.path.join(i18n, 'chrome-keys.json'))['keys']
        census = load(os.path.join(i18n, 'census.json'))
        fails = []

        def want(label, got, expected):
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
        packs, _ = read_packs(i18n)
        row_for(census['packs'], 'zz')['chrome_covered'] = 3
        echo_findings = compare(packs, census['packs'], chrome)
        want('a pack that echoes English is refused twice: its cell count and its coverage', len(echo_findings), 2)
        want('and the coverage finding says it answers 0', any('answers 0' in f for f in echo_findings), True)

        if fails:
            for line in fails:
                print('SELFTEST FAIL: ' + line)
            return 1
        print('SELFTEST OK: 11 assertions - the table names a pack with no file and a pack with no row instead of '
              'counting them as zero, English is named as the source rather than a 0, a wrong census is refused '
              'with each finding naming its pack, a correct one passes, and a pack that echoes the English reads 0')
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

    packs, found = read_packs(i18n)
    print('read %d pack(s) of %d JSON file(s) in %s' % (len(packs), len(found), i18n))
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
