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
        'id': 'one-server-no-join-code',
        'says': 'one server: there is nothing to type to get in',
        'absent': ['id="in-code"', "'join.code':"],
        'present': [],
        'refuses': 'a room code field is back in the page: there is nothing to type to get in',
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
    """True when the page satisfies this guard's own statement."""
    if any(n in text for n in guard['absent']):
        return False
    if any(n not in text for n in guard['present']):
        return False
    return True


def capabilities():
    """What build-identity.json carries: the ids and sentences, and the needles each one is asserted with."""
    return [
        {'id': g['id'], 'says': g['says'], 'absent': g['absent'], 'present': g['present']}
        for g in GUARDS
    ]


def main(argv=None):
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

    problems = [g['refuses'] for g in GUARDS if not holds(text, g)]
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
