#!/usr/bin/env python3
"""Give the Al-Hayat Room page the address of its own room, in whichever package carries it.

The page computes its server from where it was loaded, in more than one script:

    const ROOM = LS.get("ah.room", location.protocol === "https:"
      ? location.origin + "/room/hayat" : "http://127.0.0.1:8100");     # app.js
    const ROOM = LSGET("ah.room", null) || (location.protocol === "https:"
      ? location.origin + "/room/hayat" : "http://127.0.0.1:8100");     # chat.js

On the site that is right. In a package it is wrong twice over: the desktop window loads the page from
file:// and the Android app serves it from http://127.0.0.1:<port>, so `location.protocol` is not "https:"
and the page asks 127.0.0.1:8100 for its room - a port nothing listens on.

Measured 2026-12-22, shipped desktop 1.5.73: the room said "بيعيد الاتصال…" and the chat section listed
0 groups while the phone beside it listed the group. 1.5.74 rewrote app.js and the room connected, but the
chat section still listed 0 groups: chat.js carries its OWN copy of the line, in a different shape, and a
rule written for one file's exact text left the second file computing the dead port. That is the whole
lesson of this module: the rewrite belongs to the DECLARATION, not to one file's spelling of it.

So this module rewrites every `const ROOM = ...` that carries the hardcoded fallback, in every script it is
given, and then VERIFIES that none is left computing the fallback. It refuses rather than returning text it
did not change: a package built from a page whose room line moved is a package whose room will not connect,
and silence is how that ships.

    import room_base
    room_base.apply_to_dir('/tmp/pkg', 'https://alhayat-room.aethongroup.workers.dev/room/hayat')

Called by the desktop fetcher (alhayat-room-desktop/fetch-alhayat-room-web.py) and by the Android bundler
(alhayat-room-android-src/bundle-page.py) - one rule, in one place, for both packagers.
"""
import glob
import json
import os
import re
import sys

FALLBACK = '127.0.0.1:8100'
DECL = re.compile(r'^(?P<ind>[ \t]*)const ROOM = (?P<expr>.*);[ \t]*$', re.M)
MARK = 'window.AH_ROOM_BASE'


class RoomBaseNotFound(Exception):
    pass


def _check_base(base):
    if not base or not str(base).startswith(('https://', 'http://')):
        raise RoomBaseNotFound('the room base %r is not an address' % (base,))


def rewrite(src, base, where='page'):
    """Return (text, inject). Every room declaration carrying the fallback now reads window.AH_ROOM_BASE.

    A script with no room declaration comes back unchanged with an empty inject: a page that does not talk
    to the room has nothing to be told.
    """
    _check_base(base)
    inject = '<script>%s=%s;</script>' % (MARK, json.dumps(base))
    hits = [m for m in DECL.finditer(src) if FALLBACK in m.group('expr')]
    if not hits:
        if FALLBACK in src:
            raise RoomBaseNotFound(
                '%s names the fallback room port but not in a room declaration this rule rewrites, so it '
                'would ship computing a dead port' % where)
        return src, ''

    def sub(m):
        if FALLBACK not in m.group('expr') or MARK in m.group('expr'):
            return m.group(0)
        return '%sconst ROOM = (%s || (%s));' % (m.group('ind'), MARK, m.group('expr'))

    out = DECL.sub(sub, src)
    return out, inject


def verify(src, where='page'):
    """Raise unless every room declaration in this text reads window.AH_ROOM_BASE."""
    for m in DECL.finditer(src):
        if MARK not in m.group('expr'):
            raise RoomBaseNotFound('%s still computes its room without %s: %s'
                                   % (where, MARK, m.group(0).strip()[:90]))
    return True


def apply_to_dir(dest, base):
    """Rewrite every top-level .js in dest that declares the room, inject the base once, then verify all.

    Returns (rewritten_filenames, injected_into). Raises RoomBaseNotFound if any script is left unfixed -
    which is the check that would have caught chat.js in 1.5.74.
    """
    _check_base(base)
    rewritten, inject = [], ''
    for path in sorted(glob.glob(os.path.join(dest, '*.js'))):
        name = os.path.basename(path)
        src = open(path, encoding='utf-8', errors='replace').read()
        out, inj = rewrite(src, base, name)
        if out != src:
            open(path, 'w', encoding='utf-8').write(out)
            rewritten.append(name)
        if inj and not inject:
            inject = inj
    for path in sorted(glob.glob(os.path.join(dest, '*.js'))):
        verify(open(path, encoding='utf-8', errors='replace').read(), os.path.basename(path))
    injected_into = ''
    idx = os.path.join(dest, 'index.html')
    if inject and os.path.exists(idx):
        page = open(idx, encoding='utf-8').read()
        if MARK not in page:
            open(idx, 'w', encoding='utf-8').write(page.replace('</head>', inject + '\n</head>', 1))
            injected_into = 'index.html'
    return rewritten, injected_into


def main():
    if '--self-test' in sys.argv:
        base = 'https://x.test/room/hayat'
        app_js = ('const ROOM = LS.get("ah.room", location.protocol === "https:" ? location.origin + '
                  '"/room/hayat" : "http://127.0.0.1:8100");\nfoo();\n')
        chat_js = ('  const ROOM = LSGET("ah.room", null) || (location.protocol === "https:" ? '
                   'location.origin + "/room/hayat" : "http://127.0.0.1:8100");\n')
        cases = [
            ('rewrites app.js\'s shape', lambda: rewrite(app_js, base)[0].count(MARK) == 1),
            ('rewrites chat.js\'s shape', lambda: rewrite(chat_js, base)[0].count(MARK) == 1),
            ('leaves a script with no room line alone',
             lambda: rewrite('var x = 1;\n', base) == ('var x = 1;\n', '')),
            ('refuses a room line it cannot rewrite',
             lambda: _raises(lambda: rewrite('var ROOM = "http://127.0.0.1:8100";\n', base))),
            ('refuses a base that is not an address', lambda: _raises(lambda: rewrite(app_js, 'room/hayat'))),
            # THE PLANTED ERROR: a package where the rule ran on one file and not the other. If verify did
            # not catch this, the desktop would ship exactly the 1.5.74 defect again.
            ('verify catches a script left on the fallback',
             lambda: _raises(lambda: verify(chat_js, 'chat.js'))),
            ('verify passes on a rewritten script',
             lambda: verify(rewrite(chat_js, base)[0], 'chat.js') is True),
            ('a second pass is a no-op', lambda: rewrite(rewrite(app_js, base)[0], base)[0].count(MARK) == 1),
        ]
        bad = 0
        for name, fn in cases:
            try:
                ok = bool(fn())
            except Exception as e:  # noqa: BLE001 - a self-test case must fail loudly, not raise
                ok = False
                print('  raised: %s' % e)
            print(('PASS ' if ok else 'FAIL ') + name)
            bad += 0 if ok else 1
        print('SELF-TEST PASSED: %d cases' % len(cases) if not bad else 'SELF-TEST FAILED: %d case(s)' % bad)
        return 1 if bad else 0
    print('usage: room_base.py --self-test (or import rewrite/verify/apply_to_dir from a packager)',
          file=sys.stderr)
    return 2


def _raises(fn):
    try:
        fn()
    except RoomBaseNotFound as e:
        return bool(str(e))
    return False


if __name__ == '__main__':
    sys.exit(main())
