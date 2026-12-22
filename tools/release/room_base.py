#!/usr/bin/env python3
"""Give the Al-Hayat Room page the address of its own room, in whichever package carries it.

The page computes its server from where it was loaded:

    const ROOM = LS.get("ah.room", location.protocol === "https:"
      ? location.origin + "/room/hayat" : "http://127.0.0.1:8100");

On the site that is right. In a package it is wrong twice over: the Android app serves the page from
http://127.0.0.1:<port> and a desktop window loads it from file://, so the page asks 127.0.0.1:8100 for its
room - a port nothing listens on - and the app opens, draws its login, and never connects. Measured
2026-12-22 in the shipped desktop 1.5.73 package: the room screen said "بيعيد الاتصال…" and listed 0 groups
while the phone beside it, wrapping the same page, listed the group.

The Android bundler has rewritten this line since the app was built. The desktop fetcher never did, which is
why the same page works on a phone and is mute on a computer. One rule, in one place, called by both - the
same reason tools/release/fetch_rules.py exists: a rewrite kept in each packager is a rewrite that will be
true in some of them.

    rewrite(app_js_text, 'https://alhayat-room.aethongroup.workers.dev/room/hayat')

Refuses rather than returning the text unchanged when the line is not where it expects it: a package built
from a page whose room line moved is a package whose room will not connect, and silence is how that ships.
"""
import sys

OLD = ('const ROOM = LS.get("ah.room", location.protocol === "https:" ? '
       'location.origin + "/room/hayat" : "http://127.0.0.1:8100")')
NEW = ('const ROOM = (window.AH_ROOM_BASE || LS.get("ah.room", '
       'location.protocol === "https:" ? location.origin + "/room/hayat" '
       ': "http://127.0.0.1:8100"))')


class RoomBaseNotFound(Exception):
    pass


def rewrite(app_js, base):
    """Return app_js with its room line reading window.AH_ROOM_BASE first, and the injected base."""
    if OLD not in app_js:
        raise RoomBaseNotFound('the room base line is not where this script expects it: %s' % OLD[:60])
    if not base or not base.startswith(('https://', 'http://')):
        raise RoomBaseNotFound('the room base %r is not an address' % (base,))
    out = app_js.replace(OLD, NEW)
    inject = '<script>window.AH_ROOM_BASE=%s;</script>' % _js_str(base)
    return out, inject


def _js_str(s):
    import json
    return json.dumps(s)


def main():
    if '--self-test' in sys.argv:
        cases = [
            ('rewrites the line and names the base', OLD + ';\nfoo();', 'https://x.test/room/hayat', True),
            ('refuses a page whose line moved', 'const ROOM = somethingElse;', 'https://x.test/room/hayat', False),
            ('refuses a base that is not an address', OLD, 'room/hayat', False),
        ]
        bad = 0
        for name, src, base, want in cases:
            try:
                out, inject = rewrite(src, base)
                ok = want and 'window.AH_ROOM_BASE' in out and base in inject
            except RoomBaseNotFound as e:
                ok = (not want) and bool(str(e))
            print(('PASS ' if ok else 'FAIL ') + name)
            bad += 0 if ok else 1
        print('SELF-TEST PASSED: %d cases' % len(cases) if not bad else 'SELF-TEST FAILED: %d case(s)' % bad)
        return 1 if bad else 0
    print('usage: room_base.py --self-test (import rewrite(app_js_text, base) from a packager)', file=sys.stderr)
    return 2


if __name__ == '__main__':
    sys.exit(main())
