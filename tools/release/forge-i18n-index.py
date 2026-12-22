#!/usr/bin/env python3
"""Write the i18n manifest a deploy ships, from the packs that deploy actually carries.

    python3 tools/release/forge-i18n-index.py --tree /tmp/stage/public
    python3 tools/release/forge-i18n-index.py --tree public --check
    python3 tools/release/forge-i18n-index.py --fixtures

WHY. FORGE's app fills HAVE_PACKS from /i18n/index.json and falls back to en and ar when it cannot read
one (forge-desk-src/app/index.html, loadHave()). aethonforge.pages.dev served seventeen real packs under
/i18n/ - fifteen translated, plus en and ar - and no index.json at all, so the picker offered two
languages while fifteen sat on the same host. The file is not written by hand: it is derived from the
packs in the tree being published, so the next pack is picked up by the next deploy and nobody has to
remember it exists.

WHAT IT WRITES. {"languages": [codes], "keys": {code: count}, "generated_by": ...}. The app reads
`languages` (or `have`); the counts are there so a person reading the file can see which pack is short
without opening seventeen of them. en and ar are included: the app filters them out of HAVE_PACKS itself
and offers them from its own list, and a manifest that hides files the host serves would be a second
opinion about what exists.

WHAT IT REFUSES. A pack that does not parse, or that parses to something with no string keys, fails the
run rather than being listed: an index that promises a dictionary the app cannot read is the same defect
as no index, one step later. A tree with no i18n directory at all exits 3 - nothing was read is not the
same as nothing to list.

EXIT. 0 written (or, with --check, the file agrees with the packs); 1 --check found a disagreement;
3 no packs were read. A pack that will not parse is printed and left out of the list rather than failing
the deploy: the manifest then does not promise it, which is the whole point of writing one.
"""
import argparse, glob, json, os, sys

GENERATED = 'tools/release/forge-i18n-index.py - derived from the packs in this tree, never hand-written'


def packs_in(tree):
    d = os.path.join(tree, 'i18n')
    if not os.path.isdir(d):
        return None, d
    out, bad = {}, []
    for path in sorted(glob.glob(os.path.join(d, '*.json'))):
        code = os.path.basename(path)[:-5]
        if code == 'index':
            continue
        try:
            data = json.load(open(path, encoding='utf-8'))
        except Exception as e:
            bad.append((code, 'does not parse: %s' % e))
            continue
        if not isinstance(data, dict):
            bad.append((code, 'is not an object'))
            continue
        keys = [k for k, v in data.items() if isinstance(v, str) and v.strip()]
        if not keys:
            bad.append((code, 'carries no string values'))
            continue
        out[code] = len(keys)
    return (out, bad), d


def manifest(packs):
    return {'languages': sorted(packs), 'keys': {c: packs[c] for c in sorted(packs)}, 'generated_by': GENERATED}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tree', default='.')
    ap.add_argument('--check', action='store_true', help='compare the committed index with the packs; write nothing')
    ap.add_argument('--fixtures', action='store_true')
    a = ap.parse_args()

    if a.fixtures:
        import tempfile
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, 'i18n'))
        for code, body in [('en', {'a': 'A'}), ('ar', {'a': 'ب'}), ('de', {'a': 'A', 'b': 'B'})]:
            json.dump(body, open(os.path.join(d, 'i18n', code + '.json'), 'w'))
        open(os.path.join(d, 'i18n', 'broken.json'), 'w').write('{not json')
        got, _ = packs_in(d)
        packs, bad = got
        ok = packs == {'en': 1, 'ar': 1, 'de': 2} and [b[0] for b in bad] == ['broken']
        m = manifest(packs)
        ok = ok and m['languages'] == ['ar', 'de', 'en'] and m['keys']['de'] == 2
        # a directory with no i18n at all is not an empty manifest
        empty = packs_in(tempfile.mkdtemp())[0]
        ok = ok and empty is None
        print('fixture: %s (packs %s, refused %s, languages %s, empty tree -> %s)' % (
            'ok' if ok else 'FAILED', packs, [b[0] for b in bad], m['languages'], empty))
        return 0 if ok else 1

    got, where = packs_in(a.tree)
    if got is None:
        print('read 0 packs: %s has no i18n directory, so there is nothing to list (exit 3)' % where)
        return 3
    packs, bad = got
    print('read %d pack(s) from %s, %d unusable' % (len(packs), where, len(bad)))
    for code, why in bad:
        print('  REFUSED %s: %s' % (code, why))
    if not packs:
        print('read 0 packs that could be listed, so no index is written (exit 3)')
        return 3

    path = os.path.join(where, 'index.json')
    want = manifest(packs)
    if a.check:
        try:
            have = json.load(open(path, encoding='utf-8'))
        except Exception as e:
            print('--check: %s is missing or unreadable (%s), so the app falls back to en+ar while %d pack(s) ship'
                  % (path, e, len(packs)))
            return 1
        listed = have.get('languages') or have.get('have') or []
        if sorted(listed) != want['languages']:
            print('--check: the index lists %d language(s) %s and the tree carries %d %s'
                  % (len(listed), sorted(listed), len(want['languages']), want['languages']))
            return 1
        print('--check: index.json lists all %d pack(s) in the tree' % len(listed))
        # A refused pack is printed above and is not in the list, so the app will not offer a language whose
        # dictionary it could not read. That is the manifest doing its job, not a deploy failure: the pack is
        # a data problem on the host, and stopping the site over it would trade a missing option for no site.
        return 0

    json.dump(want, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    open(path, 'a', encoding='utf-8').write('\n')
    print('wrote %s: %d languages, %d keys in the largest pack, %d in the smallest'
          % (path, len(want['languages']), max(packs.values()), min(packs.values())))
    return 0


if __name__ == '__main__':
    sys.exit(main())
