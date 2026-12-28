#!/usr/bin/env python3
"""The guards the Al-Hayat Android build applies to the page it wraps, and the capability list it declares.

Two jobs, one source:
  page-guards.py --page PAGE                refuse the build if the page is not this product
  page-guards.py --page PAGE --capabilities print the capability list as JSON, for build-identity.json

Why a list and not a grep: a gate that greps the payload for words can only be checked against whoever wrote the
grep, and on 2026-12-16 two needles in a row ('#k=' then 'm-cancel-link') failed a correct build because neither was
in the artifact. The build is the only thing that can say truthfully what it ships, because the build is what decides.
So each guard below declares an id, the sentence the build refuses with, and what the page must hold or not hold. The
same declarations are written into the APK as assets/build-identity.json, and the device gate asserts them against the
bytes actually installed instead of inventing words of its own.
"""
import argparse
import json
import re
import sys

# The product is one server that everyone with the app is on: no room, no code, no entry link, nothing to type
# before you are in. Each guard is a fact about the page, with the sentence the build refuses on.
GUARDS = [
    {
        'id': 'one-server-no-per-room-link',
        'says': 'one server: the page carries no per-room entry link',
        'absent': ['#k='],
        'present': [],
        'refuses': "a per-room entry link is back in the page ('#k='): the product is one server, "
                   "and a link that carries a secret is the room model coming back",
    },
    {
        'id': 'one-server-no-room-secret',
        'says': 'one server: the page carries no per-room secret',
        'absent': ['roomSecret(', 'mintRoomSecret('],
        'present': [],
        'refuses': 'a per-room secret is back in the page: the server is named by a constant and '
                   'has no secret to carry',
    },
    {
        # TWO THINGS THAT STAND OR FALL TOGETHER, which is the first guard here that does. On 2026-12-28 the page
        # gained a room code that is real - randomCode(6) mints one, #cl-make creates it, #cl-code and #cl-link
        # show it with copy and share, #in-code with #btn-code is how a student enters it - so the old guard,
        # which refused any page carrying a code field, refused a page that works. The invariant it was reaching
        # for is kept and made two-way, and each direction names the half that was missing.
        'id': 'one-server-code-field-has-a-generator',
        'says': 'a code field is only there when the page also makes codes',
        'absent': [],
        'present': [],
        'together': [
            {'if': ['id="in-code"', 'id="btn-code"'],
             'then': ['id="cl-make"', 'id="cl-code"'],
             'refuses': 'the page offers a code field and nothing on it creates a code: it asks the student for a '
                        'code and gives a teacher no way to make one (#in-code and #btn-code are here, #cl-make '
                        'and #cl-code are not)'},
            {'if': ['id="cl-make"', 'id="cl-code"'],
             'then': ['id="in-code"', 'id="btn-code"'],
             'refuses': 'the page creates a code and nothing on it accepts one: a teacher can make a code the app '
                        'has no field for (#cl-make and #cl-code are here, #in-code and #btn-code are not)'},
        ],
        'refuses': 'the page carries one half of a room code and not the other',
    },
    {
        'id': 'names-its-server',
        'says': 'the page names the room server it opens',
        'absent': [],
        'present': ['AH_ROOM_BASE'],
        'refuses': 'the page names no room server: the build cannot tell which server it opens',
    },
    {
        'id': 'credit-line',
        'says': 'the credit line the centre asked for is in the page',
        'absent': [],
        'present': ['مرخص من وزارة العمل'],
        'refuses': 'the credit line the centre asked for is missing from the page',
    },
    {
        'id': 'names-no-datum',
        'says': 'the page carries the centre and the ministry line, and no DATUM mark',
        'absent': ['DATUM'],
        'present': ['مركز الحياة للتدريب المهني', 'مرخص من وزارة العمل'],
        'refuses': 'Al-Hayat is the centre\'s app: it is published under their name, so the DATUM mark must not '
                   'appear in it and the ministry line must. This guard used to require the DATUM credit line, '
                   'because that was what he asked for on 2026-12-15; on 2026-12-17 he settled it the other way - '
                   'the app goes to the centre as their gift, not as our product - so the check now enforces the '
                   'opposite. The window-title rule that needs the DATUM mark still holds for every other product.',
    },

]


def holds(text, guard):
    """True when the page satisfies this guard's own statement.

    A guard is a list of needles the page must not hold (absent), needles it must hold (present), and pairs that
    stand or fall together (together): a pair fails when everything in its 'if' is on the page and something in its
    'then' is not. The pair's own sentence is what gets printed, so a refusal names the half that was missing
    rather than the guard's general statement.
    """
    if any(n in text for n in guard.get('absent') or []):
        return False
    if any(n not in text for n in guard.get('present') or []):
        return False
    for pair in guard.get('together') or []:
        if all(n in text for n in pair['if']) and any(n not in text for n in pair['then']):
            return False
    return True


def refusals(text):
    """The sentences this page earns, one per guard or per failed pair."""
    out = []
    for g in GUARDS:
        if g.get('absent') or g.get('present'):
            if not holds(text, g):
                out.append(g['refuses'])
            continue
        for pair in g.get('together') or []:
            if all(n in text for n in pair['if']) and any(n not in text for n in pair['then']):
                out.append(pair['refuses'])
    return out


def self_test():
    """The code-field guard, both directions, planted.

    A rule that refuses a working page is as bad as one that passes a broken one, and this rule has been both, so
    the passing page and the refusing pages are here rather than in a log. The refusing case is the one that
    matters: it is what the old one-way rule was reaching for when it caught a half-built page.
    """
    g = next((x for x in GUARDS if x['id'] == 'one-server-code-field-has-a-generator'), None)
    if g is None:
        print('FAIL: the code-field guard is not in GUARDS')
        return 1

    def problems_for(page):
        out = []
        for pair in g['together']:
            if all(n in page for n in pair['if']) and any(n not in page for n in pair['then']):
                out.append(pair['refuses'])
        return out

    both = 'id="in-code" id="btn-code" id="cl-make" id="cl-code"'
    entry_only = 'id="in-code" id="btn-code"'
    make_only = 'id="cl-make" id="cl-code"'
    neither = 'id="u-go" id="stagebar"'
    cases = [
        ('a page with the field and the generator passes', both, 0, None),
        ('a page with the field and nothing that makes a code is refused', entry_only, 1, '#cl-make'),
        ('a page that makes a code and has no field for it is refused', make_only, 1, '#in-code'),
        ('a page with neither is not this guard\'s business', neither, 0, None),
    ]
    bad = 0
    for name, page, want, needle in cases:
        got = problems_for(page)
        ok = len(got) == want and (needle is None or (got and needle in got[0]))
        print(('PASS: ' if ok else 'FAIL: ') + name + ('' if ok else ' -> %r' % (got,)))
        if not ok:
            bad += 1
    print('selftest: %d case(s), %d wrong' % (len(cases), bad))
    return 1 if bad else 0


def capabilities():
    """What build-identity.json carries: the ids and sentences, and the needles each one is asserted with."""
    return [
        {'id': g['id'], 'says': g['says'], 'absent': g.get('absent') or [], 'present': g.get('present') or [],
         'together': g.get('together') or []}
        for g in GUARDS
    ]


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if '--self-test' in argv:
        return self_test()
    ap = argparse.ArgumentParser()
    ap.add_argument('--page', required=True)
    ap.add_argument('--capabilities', action='store_true')
    ap.add_argument('--version-from-page', action='store_true',
                    help='print "<versionName> <versionCode>" read from the page stamp')
    ap.add_argument('--shell-version', default='',
                    help='the room shell this tree builds (alhayat-room/app/version.json webVersion); a page '
                         'declaring an older shell is refused')
    args = ap.parse_args(argv)

    text = open(args.page, 'rb').read().decode('utf-8')

    if args.capabilities:
        print(json.dumps(capabilities(), indent=1, sort_keys=True))
        return 0

    if args.version_from_page:
        m = re.search(r'alhayat-web-(\d+)\.(\d+)\.(\d+)', text)
        if not m:
            sys.exit('refusing to build: the page carries no alhayat-web-<major>.<minor>.<patch> stamp, so '
                     'the APK could not say which version it is')
        name = '%s.%s.%s' % m.groups()
        print('%s %d' % (name, int(m.group(1)) * 10000 + int(m.group(2)) * 100 + int(m.group(3))))
        return 0

    problems = refusals(text)
    if args.shell_version:
        # THE STAMP IS THE SITE'S CONTENT ID NOW, AND THIS CHECK STILL DEMANDED A RELEASE NUMBER. The page's
        # <meta name="build"> moved to the content id at 1.5.321 (build.sh writes it from build-id.py), and
        # bundle-page.py followed it on 2026-12-28 - but this guard kept matching alhayat-room-web-<x.y.z>, so
        # run 52249083673's page, composed correctly at 1.5.323 with content id v277358342ced, was refused for
        # declaring "no room shell" while carrying one. Measured here: the page the run built is byte-identical
        # to the one this tree composes (5746586 bytes, sha256 52ea2fe6...), so nothing was lost between compose
        # and package - only this line could not read it.
        #
        # BOTH FORMS ARE READ, AND NEITHER IS GUESSED. A content id must be a content id; the legacy
        # release-number form is still checked for being older than the tree, because a package cut from an
        # older tree would still open an older room. Anything else is refused by name rather than passed.
        m = re.search(r'<meta\s+name=["\']build["\']\s+content=["\']([^"\']+)["\']', text)
        if not m:
            problems.append('the page declares no room shell (<meta name="build" content="...">), so which room '
                            'it opens cannot be measured')
        else:
            have = m.group(1).strip()
            if re.match(r'^v[0-9a-f]{7,}$', have):
                pass  # the site's content id: the parity check compares it with what the site serves
            elif re.match(r'^alhayat-room-web-\d+\.\d+\.\d+$', have):
                h = tuple(int(x) for x in have.rsplit('-', 1)[1].split('.'))
                want = tuple(int(x) for x in args.shell_version.split('.'))
                if h < want:
                    problems.append('the page declares room shell %s and this tree builds %s: the package would '
                                    'open a room older than the one we deploy'
                                    % ('.'.join(map(str, h)), args.shell_version))
            else:
                problems.append('the page declares a room shell this guard cannot read: %r - neither a content id '
                                '(v plus hex) nor alhayat-room-web-<x.y.z>' % have)
    if problems:
        sys.exit('refusing to build: ' + '; '.join(problems))
    print('page guards: %d of %d hold' % (len(GUARDS), len(GUARDS)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
