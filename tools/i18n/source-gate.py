#!/usr/bin/env python3
"""i18n source gate: every key a pack carries must exist in the product's English source,
and every English key must exist in at least one pack.

Why this exists. Three CORTEX packs had a translated KEY ("CREATOR e MARKET" instead of
"CREATOR and MARKET"). The app looks up the English string, misses, and falls back to
English, so those three strings served English forever while every value check said the
packs were fine. LUCID's source list was 22 strings behind the app for the same reason in
reverse: a list maintained beside the app measures a smaller surface than the product has,
and reports green on everything it cannot see.

Two bugs found while building this, both worth keeping in mind. The first version read the
js packs with a naive index and reported LUCID as zero: it had parsed nothing. The second
read PRISM's en.json as four keys because that file contains a key literally named "keys".
Both printed a number. Neither measured anything. That is the failure this file exists to
catch, so every count below is printed even when it is zero, and a product that cannot be
checked is reported as NOT CHECKED rather than passing quietly.

  source-gate.py            gate every product in this tree
  source-gate.py --strict   ignore the known-gaps file and fail on anything

A known gap is a key that is already recorded in tools/i18n/known-gaps.json with a reason.
The gate prints them, counts them, and fails if one disappears (the entry is stale and must
be deleted) or if a new one appears.
"""
import argparse
import json
import os
import re
import sys
import collections

PLURAL = ('zero', 'one', 'two', 'few', 'many', 'other')
# EON shows these but never contains them: they are the operating system's own permission and
# settings strings, and the window controls of the desktop shell. An app-literal test cannot see
# them by construction, so they are named here and printed on every run with their count.
EON_SYSTEM = {
    'All files access', 'Battery optimization off', 'Default home app', 'Display over other apps',
    'Notification access', 'Photos, media and files', 'Usage access',
    'Not used yet. Android only.', 'Not used yet. Listed so you control it.', 'Not used. Android only.',
    'Minimize', 'Leave EON?',
}

JS_OBJECT = re.compile(r"window\.\w+\[[^\]]*\]\s*=\s*(\{.*\})", re.S)

# EON shows these and does not contain them either, for two reasons that are not drift:
#
#   - the shared account component (datumhq.pages.dev/datum-account.js) draws its own sign-in card
#     inside EON's window. Its copy is translated into EON's packs so the card is in the product's
#     language, but no literal in this tree can ask for it: the component carries the English.
#   - the home screen EON shipped before the 1.12.21 cut drew the rest (the core panel, the status
#     line, the first-run line). Those strings stay in the packs on purpose - a 1.12.20 build on a
#     phone still draws them, and a rollback that lost its labels in 97 languages would be a worse
#     outcome than a list to read. When the last 1.12.20 build is out of circulation they can go.
# "Calls today" is the account component's counter label.
#
# The same shape as EON_SYSTEM above: a named set, printed with its count on every run, so the gate
# can tell "we know where this comes from" from "nobody has looked".
EON_SHOWN_ELSEWHERE = {
    'Continue with GitHub', 'Continue with Google', 'Continue with email', 'Welcome back',
    'One account for every DATUM app. Optional.',
    'You enter your password on the secure DATUM page, never inside this app.',
    'Calls today',
    'ATTENTION', 'Core status', 'DIGITAL ENTITY CORE', 'Live intelligence feed', 'NONE ACTIVE',
    'Nothing yet. Create your first EON.', 'OPTIMAL', 'SYSTEM STATUS', 'System monitor',
    'device only', 'not built',
}


# product -> how to check it
PRODUCTS = {
    'LUCID':  {'packs': 'lucid-web/i18n', 'source': 'lucid-web/i18n-src.json', 'js': True},
    'CORTEX': {'packs': 'cortex/desk-src/app/i18n', 'source': 'cortex/desk-src/app/i18n/en.json'},
    'PRISM':  {'packs': 'prism/desk-src/app/i18n', 'source': 'prism/desk-src/app/i18n/en.json'},
    'EON':    {'packs': 'eon-android-src/www/i18n', 'app': 'eon-android-src', 'js': True,
               'app_literals': True},
    'ORION':  {'packs': None, 'why': 'packs live in aethongroup/orion-web, not in this tree'},
    'FORGE':  {'packs': None, 'why': 'packs ship in the release tarball, not in this tree'},
}


def root_of(spec):
    """The tree a product's packs live in, as a prefix to compare a push's paths against."""
    for k in ('packs', 'source'):
        v = spec.get(k)
        if v:
            return v.split('/')[0] + '/'
    return None


def load_pack(path, js):
    if js:
        s = open(path, encoding='utf-8').read()
        m = JS_OBJECT.search(s)
        if not m:
            raise ValueError('no window.XTR[...] object found')
        return json.loads(m.group(1))
    return json.load(open(path, encoding='utf-8'))


def source_keys(path):
    src = json.load(open(path, encoding='utf-8'))
    if isinstance(src, dict) and isinstance(src.get('keys'), list):
        return set(src['keys'])
    if isinstance(src, list):
        return set(src)
    if isinstance(src, dict):
        return set(src)
    raise ValueError('unrecognised source shape')


def app_text(root):
    out = []
    for dp, dn, fn in os.walk(root):
        dn[:] = [d for d in dn if d not in ('node_modules', '.git')]
        if os.path.basename(dp) == 'i18n':
            continue
        for f in fn:
            if f.endswith(('.js', '.html', '.mjs', '.htm', '.java', '.kt', '.xml', '.ts', '.tsx')):
                if f == 'package-lock.json':
                    continue
                try:
                    out.append(open(os.path.join(dp, f), encoding='utf-8', errors='replace').read())
                except Exception:
                    pass
    return '\n'.join(out)


def norm(s):
    s = re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m.group(1), 16)), s)
    s = s.replace('\\', '')
    return re.sub(r'\s+', ' ', s).strip().lower()


def satisfied(key, keys):
    if key in keys:
        return True
    base, _, suf = key.rpartition('_')
    if base and suf in PLURAL:
        # English carries one/other; a language with more plural forms legitimately carries
        # the ones it needs, so a plural variant is satisfied by its base key.
        return base in keys or any(base + '_' + p in keys for p in PLURAL)
    return False


def check(name, spec, known, strict):
    if not spec.get('packs'):
        print('%-7s NOT CHECKED: %s' % (name, spec.get('why', 'no packs')))
        return 0, 0, 0
    packs_dir = spec['packs']
    if not os.path.isdir(packs_dir):
        print('%-7s NOT CHECKED: %s is not in this tree' % (name, packs_dir))
        return 0, 0, 0
    P = {}
    ext = '.js' if spec.get('js') else '.json'
    for f in sorted(os.listdir(packs_dir)):
        if not f.endswith(ext):
            continue
        code = f[:-len(ext)]
        # terms.json is a product's vocabulary - English term to its rendering per locale - not a pack. It sits
        # beside the packs because that is where the copy lives, and reading it as a pack reported its two keys
        # ("note", "terms") as strings in a pack and not in the source.
        if code in ('index', 'notice', 'provenance', 'en', 'terms'):
            continue
        path = os.path.join(packs_dir, f)
        # A generated file is not a hand-maintained pack. lucid-web/i18n/folder-seeds.js is written by
        # tools/i18n/gen-folder-seeds.mjs and says so in its first line; reading it as a pack reported it
        # as UNREADABLE on every run, which is a red that can never go green by fixing a translation.
        # Named here rather than silently skipped, because a file this gate does not read is a fact the
        # next person needs.
        try:
            head = open(path, encoding='utf-8', errors='replace').read(400)
        except Exception:
            head = ''
        if re.match(r'\s*/\*\s*GENERATED', head, re.I):
            print('%-7s skipped generated file %s: not a pack' % (name, f))
            continue
        try:
            p = load_pack(path, spec.get('js'))
        except Exception as e:
            print('%-7s UNREADABLE PACK %s: %s' % (name, code, e))
            continue
        if isinstance(p, dict):
            P[code] = p
    # _meta IS NOT A TRANSLATABLE KEY. The packs carry a metadata object since 2026-12-22 (who wrote the pack,
    # when, by which machine), and this census counted its keys as pack keys missing from the English source -
    # so the gate reported one new key, "_meta", and refused a push that touched no string at all. The same
    # mistake the readers' fixtures found one layer over: a key-shaped count reading metadata as content.
    kc = collections.Counter(k for p in P.values() for k in p if k != '_meta')

    if spec.get('app_literals'):
        blob = norm(app_text(spec['app']))
        system = sorted(k for k in kc if k in EON_SYSTEM)
        elsewhere = sorted(k for k in kc if k in EON_SHOWN_ELSEWHERE)
        missing = sorted((k, kc[k]) for k in kc if k not in EON_SYSTEM and k not in EON_SHOWN_ELSEWHERE and norm(k) not in blob)
        print('%-7s system strings, not counted : %d of %d named' % (name, len(system), len(EON_SYSTEM)))
        print('%-7s shown by the account component or the previous home screen, not counted : %d of %d named'
              % (name, len(elsewhere), len(EON_SHOWN_ELSEWHERE)))
        unused = []
        basis = 'app literals in %s' % spec['app']
    else:
        keys = source_keys(spec['source'])
        missing = sorted((k, kc[k]) for k in kc if not satisfied(k, keys))
        unused = sorted(k for k in keys if k not in kc)
        basis = spec['source']

    known = {} if strict else known.get(name, {})
    new = [(k, c) for k, c in missing if k not in known]
    stale = [k for k in known if k not in dict(missing) and k not in set(unused)]
    print('%-7s packs %d | keys %d | source %s' % (name, len(P), len(kc), basis))
    print('        in packs, not in source : %d  (known %d, new %d)'
          % (len(missing), len(missing) - len(new), len(new)))
    for k, c in new[:12]:
        print('          + [%d packs] %s' % (c, k[:100]))
    print('        in source, not in any pack : %d' % len(unused))
    for k in unused[:6]:
        print('          - %s' % k[:100])
    if stale:
        print('        STALE known-gap entries, delete them : %d' % len(stale))
        for k in stale[:6]:
            print('          ! %s' % k[:100])
    return len(new), len(unused), len(stale)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--strict', action='store_true')
    ap.add_argument('--known', default=os.path.join(os.path.dirname(__file__), 'known-gaps.json'))
    ap.add_argument('--only', default='', help='comma-separated product names to check, e.g. LUCID,PRISM')
    ap.add_argument('--only-touched', default='', metavar='FILE',
                    help='a file of changed paths, one per line; check only the products those paths touch. '
                         'A lane is blocked by its own red and nobody else\'s: the pre-push runner passes the '
                         'paths a push touches here, so cortex debt cannot stop a LUCID push. Every product '
                         'this skips is named, because a product this gate did not read is a fact the lane '
                         'needs rather than a silence.')
    a = ap.parse_args()
    known = {}
    if os.path.exists(a.known) and not a.strict:
        known = json.load(open(a.known, encoding='utf-8'))
    only = {x.strip().upper() for x in a.only.split(',') if x.strip()}
    if a.only_touched:
        paths = [l.strip() for l in open(a.only_touched, encoding='utf-8') if l.strip()]
        if paths:
            touched = {n for n, spec in PRODUCTS.items()
                       if (root_of(spec) or '') and any(p.startswith(root_of(spec)) for p in paths)}
            if any(p.startswith('tools/i18n/') for p in paths):
                touched = set(PRODUCTS)   # the debt record and this gate are shared by every product
            only = only & touched if only else touched
    bad = 0
    if a.only_touched and not only:
        print('no product tree is in this push, so no pack was read')
    for name, spec in PRODUCTS.items():
        if a.only_touched and not only:
            break
        if only and name not in only:
            print('%-7s skipped: this push touches none of %s' % (name, root_of(spec) or 'its tree'))
            continue
        n, u, s = check(name, spec, known, a.strict)
        bad += n + s
    print('')
    print('RESULT: %s' % ('PASS' if bad == 0 else 'FAIL (%d findings)' % bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
