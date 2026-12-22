#!/usr/bin/env python3
"""Does every packed language file define the namespace the app's loader reads?

WHY THIS EXISTS. LUCID's Android package shipped ar.js defining window.__I18NPACK while the app's loader reads
window.LUCIDTR. The file was present, it carried 333 correct keys, and every completeness count in the fleet
called the pack complete - so the hand-written Arabic never loaded on the phone and the app fell back to English.
A count of keys cannot see that: the pack is complete and unreadable at the same time. Only the name the file
defines, read against the name the loader asks for, can.

WHAT IT MEASURES. For each packed language file: the namespace it assigns on `window`, and whether that is the one
the loader reads. Three verdicts, kept apart because they need different fixes:
  ok              the file defines the namespace the loader reads
  WRONG-NAMESPACE the file defines a different one - it will never load, whatever its key count says
  NO-NAMESPACE    the file assigns nothing on window, so nothing can read it

usage:
  i18n-namespace-check.py --loader <app.js|index.html> --packs '<glob>' [--expect NAME] [--json]
  i18n-namespace-check.py --self-test

Exit 0 all ok, 1 any row wrong, 3 could not look (no loader namespace, no packs matched, unreadable file).
"""
import glob
import json
import os
import re
import sys

NAMESPACE_ASSIGN = re.compile(r'window\s*\.\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*(?:=(?!=)|\|\|=)')
NAMESPACE_READ = re.compile(r'window\s*\.\s*([A-Z][A-Z0-9_]{2,})\b')


def loader_namespace(text):
    """The namespace the app reads. A name in caps is a language dictionary; the first one the loader mentions is
    the one it loads, and if it mentions none this returns None - which is a could-not-look, not a pass."""
    seen = []
    for m in NAMESPACE_READ.finditer(text):
        name = m.group(1)
        if name not in seen:
            seen.append(name)
    return seen[0] if seen else None


def pack_namespace(text):
    """The namespace a packed language file assigns on window, or None if it assigns none."""
    for m in NAMESPACE_ASSIGN.finditer(text):
        return m.group(1)
    return None


def check(loader_path, packs_glob, expect=None):
    try:
        loader_text = open(loader_path, encoding='utf8', errors='replace').read()
    except OSError as e:
        return 3, [{'verdict': 'COULD-NOT-RUN', 'why': 'the loader could not be read: %s' % e}], None
    want = expect or loader_namespace(loader_text)
    if not want:
        return 3, [{'verdict': 'COULD-NOT-RUN', 'why': 'the loader names no window.<CAPS> dictionary, so there is '
                                                       'nothing to compare a pack against - naming the namespace '
                                                       'by hand is --expect'}], None
    files = sorted(glob.glob(packs_glob))
    if not files:
        return 3, [{'verdict': 'COULD-NOT-RUN', 'why': 'no packed language file matched %s, so nothing was checked'
                    % packs_glob}], want
    rows, bad = [], 0
    for f in files:
        try:
            text = open(f, encoding='utf8', errors='replace').read()
        except OSError as e:
            rows.append({'file': f, 'verdict': 'COULD-NOT-RUN', 'why': str(e)})
            bad += 1
            continue
        got = pack_namespace(text)
        if got is None:
            rows.append({'file': f, 'verdict': 'NO-NAMESPACE',
                         'why': 'assigns nothing on window, so the loader cannot read it whatever it contains'})
            bad += 1
        elif got != want:
            rows.append({'file': f, 'verdict': 'WRONG-NAMESPACE',
                         'why': 'defines window.%s while the loader reads window.%s, so this pack never loads' % (got, want)})
            bad += 1
        else:
            rows.append({'file': f, 'verdict': 'ok', 'namespace': got})
    return (1 if bad else 0), rows, want


def self_test():
    import tempfile
    tmp = tempfile.mkdtemp(prefix='i18nns-')
    bad = 0

    def row(name, want_rc, rc, rows, must):
        nonlocal bad
        text = json.dumps(rows)
        if rc != want_rc or (must and must not in text):
            print('SELF-TEST FAIL: %s -> exit %s (wanted %s), rows %s' % (name, rc, want_rc, text[:200]))
            bad += 1
        else:
            print('ok   %s' % name)

    loader = os.path.join(tmp, 'app.js')
    open(loader, 'w').write("var t = window.LUCIDTR || {}; function k(x){return window.LUCIDTR[x]}")
    good = os.path.join(tmp, 'good.js')
    open(good, 'w').write("window.LUCIDTR = {'a':'b'};")
    wrong = os.path.join(tmp, 'wrong.js')
    open(wrong, 'w').write("window.__I18NPACK = {'a':'b'};")
    empty = os.path.join(tmp, 'empty.js')
    open(empty, 'w').write("var x = 1;")

    rc, rows, want = check(loader, good)
    row('a pack defining the loader namespace passes', 0, rc, rows, 'ok')
    rc, rows, want = check(loader, wrong)
    row('the LUCID defect: a pack defining another namespace is refused by name', 1, rc, rows, 'WRONG-NAMESPACE')
    rc, rows, want = check(loader, empty)
    row('a file that assigns nothing on window is not a language', 1, rc, rows, 'NO-NAMESPACE')
    rc, rows, want = check(loader, os.path.join(tmp, 'nope-*.js'))
    row('no packs matched is could-not-look, not a pass', 3, rc, rows, 'COULD-NOT-RUN')
    blind = os.path.join(tmp, 'blind.js')
    open(blind, 'w').write("var t = {};")
    rc, rows, want = check(blind, good)
    row('a loader that names no dictionary is could-not-look', 3, rc, rows, 'COULD-NOT-RUN')
    rc, rows, want = check(loader, good, expect='LUCIDTR')
    row('an explicit namespace is honoured', 0, rc, rows, 'ok')

    print('self-test: %d failure(s)' % bad)
    return 0 if bad == 0 else 1


def main(argv):
    if '--self-test' in argv:
        return self_test()
    def arg(name, dflt=None):
        return argv[argv.index(name) + 1] if name in argv else dflt
    loader = arg('--loader')
    packs = arg('--packs')
    if not loader or not packs:
        print('COULD-NOT-RUN: --loader and --packs are both required')
        return 3
    rc, rows, want = check(loader, packs, arg('--expect'))
    if '--json' in argv:
        print(json.dumps({'loader': loader, 'packs': packs, 'expected': want, 'rows': rows}, indent=1))
        return rc
    if want:
        print('the loader reads window.%s; checking %d packed language file(s)' % (want, len(rows)))
    for r in rows:
        print('  %-15s %s%s' % (r['verdict'], r.get('file', ''), (' - ' + r['why']) if r.get('why') else ''))
    wrong = sum(1 for r in rows if r['verdict'] != 'ok')
    print('i18n namespace: %d file(s), %d not readable by the loader' % (len(rows), wrong))
    return rc


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
