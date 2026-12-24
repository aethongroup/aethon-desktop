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

    python3 tools/release/check-nur-census.py <assets/www> [--write]

Exit 0 every row agrees with its pack, 1 a row disagrees (both numbers named), 3 it could not look -
no census, no packs, no asked-key list. A check that could not look has not answered.
"""
import argparse
import glob
import json
import os
import sys

META = lambda k: k.startswith('_')


def load(path):
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)


def is_pack(d):
    if not isinstance(d, dict):
        return False
    cells = [v for k, v in d.items() if not META(k)]
    strings = [v for v in cells if isinstance(v, str)]
    return bool(strings) and len(strings) * 2 >= len(cells)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('www', help='the packaged site root, the directory holding i18n/')
    ap.add_argument('--write', action='store_true', help='rewrite the census rows from the packs')
    args = ap.parse_args()

    i18n = os.path.join(args.www, 'i18n')
    census_path = os.path.join(i18n, 'census.json')
    chrome_path = os.path.join(i18n, 'chrome-keys.json')
    for path in (census_path, chrome_path):
        if not os.path.exists(path):
            print('COULD-NOT-RUN: %s is not in the package, so no row was compared' % path)
            return 3

    found = sorted(glob.glob(os.path.join(i18n, '*.json')))
    packs = {}
    for path in found:
        code = os.path.basename(path)[:-5]
        if code in ('census', 'chrome-keys', 'index'):
            continue
        try:
            d = load(path)
        except (OSError, ValueError):
            continue
        if is_pack(d):
            packs[code] = d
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

    findings, written = [], 0
    for code in sorted(packs):
        d = packs[code]
        cells = {k: v for k, v in d.items() if not META(k) and isinstance(v, str)}
        translated = {k for k, v in cells.items() if v.strip() and v != k}
        prose = sum(1 for k in cells if len([w for w in k.split() if w.strip()]) >= 3)
        answered = [k for k in chrome if k in translated]
        missing = [k for k in chrome if k not in translated]
        row = next((r for r in rows if r.get('code') == code), None)
        if row is None:
            findings.append('%s: the pack is in the package and the census has no row for it' % code)
            continue
        if row.get('keys') != len(cells):
            findings.append('%s: the census says %r key(s); i18n/%s.json holds %d string cell(s) in %d entries'
                            % (code, row.get('keys'), code, len(cells), len(d)))
        if row.get('prose') is not None and row['prose'] != prose:
            findings.append('%s: the census says %r prose entr(y/ies); i18n/%s.json holds %d keys of three words or more'
                            % (code, row['prose'], code, prose))
        if row.get('chrome_covered') is not None and row['chrome_covered'] != len(answered):
            findings.append('%s: the census says %r of the %d asked keys are answered; i18n/%s.json answers %d'
                            % (code, row['chrome_covered'], len(chrome), code, len(answered)))
        if args.write:
            row['keys'] = len(cells)
            row['cells'] = len(cells)
            row['entries'] = len(d)
            row['prose'] = prose
            row['chrome_covered'] = len(answered)
            row['chrome_missing'] = len(missing)
            row['missing'] = missing
            written += 1

    if args.write and written:
        with open(census_path, 'w', encoding='utf-8') as fh:
            json.dump(census, fh, ensure_ascii=False, indent=1)
        print('wrote %d row(s) into %s from the packs in this package' % (written, census_path))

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
