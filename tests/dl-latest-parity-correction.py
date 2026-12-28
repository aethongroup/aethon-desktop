#!/usr/bin/env python3
"""Prove the /latest correction offline, before it is allowed to touch a live table.

The correction is the one thing in this lane that rewrites a rule the edge answers before the Worker
runs, so its evidence cannot be a production deploy that happened to go green. This drives
`dl-latest-parity.py` with the network replaced by fixtures: a feed that names one build, a /version
that names a newer one, and a table whose rule names the older one. What has to be true:

  * the rule for the disagreeing route is rewritten to the build /version names, and every other line
    in the table is left exactly as it was;
  * the route is recorded for the caller to deploy and prove;
  * a disagreeing row the table has no rule for is a failure, not a silent skip - a route nobody can
    retarget is a route a person still gets the old build from;
  * a /version that cannot be read is NOT MEASURED, not a disagreement, and never a rewrite;
  * a row whose tags carry no version to order (a content hash) is the served document's, not the
    router's: it still fails the run, it says which lane owns it, and it rewrites nothing.

Exit 0 when all of that holds, 1 when it does not.
"""
import importlib.util
import io
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = importlib.util.spec_from_file_location('parity', os.path.join(HERE, '..', 'tools', 'release', 'dl-latest-parity.py'))
parity = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(parity)

WORKER = 'https://worker.example'
PAGES = 'https://pages.example'
FEED = 'https://pages.example/versions.json'
OLD_TAG, OLD_FILE = 'ferry-va456465', 'FERRY-va456465-linux-x86_64.AppImage'
NEW_TAG, NEW_FILE = 'ferry-v0.1.1', 'FERRY-0.1.1-x86_64.AppImage'

TABLE = (
    '# generated\n'
    '/version/* https://worker.example/version/:splat 302\n'
    '/latest/* https://worker.example/latest/:splat 302\n'
    '/latest/ferry/linux https://github.com/o/r/releases/download/' + OLD_TAG + '/' + OLD_FILE + ' 302\n'
    '/latest/eon/linux https://github.com/o/r/releases/download/eon-v1/EON.AppImage 302\n'
)


def feed(products):
    return {'products': {p: {'platforms': {o: {'tag': t, 'file': f}}} for (p, o, t, f) in products}}


def drive(products, latest, version, table=TABLE):
    """Run one measurement against fixtures. Returns (rc, table_on_disk, corrected_routes, out)."""
    parity.fetch_json = lambda url, timeout=30: (
        feed(products) if url == FEED else version(url)
    )
    parity.fetch_location = lambda url, timeout=30: latest(url)
    d = tempfile.mkdtemp()
    rules = os.path.join(d, '_redirects')
    open(rules, 'w').write(table)
    corrected = os.path.join(d, 'corrected.txt')
    out = io.StringIO()
    rc = parity.measure(FEED, WORKER, PAGES, 1, 0, 1, 0, out, rules, corrected, None)
    routes = open(corrected).read().split() if os.path.exists(corrected) else []
    return rc, open(rules).read(), routes, out.getvalue()


def main():
    problems = []

    def latest_behind(url):
        if url.endswith('/latest/ferry/linux'):
            return 302, 'https://github.com/o/r/releases/download/%s/%s' % (OLD_TAG, OLD_FILE), None
        return 302, 'https://github.com/o/r/releases/download/eon-v1/EON.AppImage', None

    def version_new(url):
        if url.endswith('/version/ferry/linux'):
            return {'tag': NEW_TAG, 'file': NEW_FILE}
        return {'tag': 'eon-v1', 'file': 'EON.AppImage'}

    rc, table, routes, out = drive([('ferry', 'linux', OLD_TAG, OLD_FILE), ('eon', 'linux', 'eon-v1', 'EON.AppImage')], latest_behind, version_new)
    if rc != 0:
        problems.append('a table that could be corrected did not exit 0 (exit %s)\n%s' % (rc, out))
    if routes != ['ferry/linux']:
        problems.append('the corrected route was not recorded: %r' % (routes,))
    want = '/latest/ferry/linux https://github.com/o/r/releases/download/%s/%s 302' % (NEW_TAG, NEW_FILE)
    if want not in table:
        problems.append('the rule was not retargeted to the build /version names:\n' + table)
    if '/latest/* https://worker.example/latest/:splat 302' not in table:
        problems.append('the /latest splat was lost while correcting a row:\n' + table)
    if '/latest/eon/linux https://github.com/o/r/releases/download/eon-v1/EON.AppImage 302' not in table:
        problems.append('a row that agreed was rewritten:\n' + table)
    if table.count('\n') != TABLE.count('\n'):
        problems.append('the correction changed the number of lines in the table')

    # A disagreeing row with no rule of its own: nobody can retarget it, so the run must fail.
    no_rule = TABLE.replace('/latest/ferry/linux https://github.com/o/r/releases/download/%s/%s 302\n' % (OLD_TAG, OLD_FILE), '')
    rc, table2, routes2, out2 = drive([('ferry', 'linux', OLD_TAG, OLD_FILE), ('eon', 'linux', 'eon-v1', 'EON.AppImage')], latest_behind, version_new, no_rule)
    if rc != 1:
        problems.append('a disagreeing row with no rule to correct exited %s, not 1\n%s' % (rc, out2))
    if 'has no rule for this route to correct' not in out2:
        problems.append('the failure did not say the table has no rule for the route:\n' + out2)
    if routes2:
        problems.append('a route with no rule was recorded as corrected: %r' % (routes2,))

    # /version unreadable: not a disagreement, not a rewrite.
    def version_unreadable(url):
        raise RuntimeError('the releases API answered 403')

    rc, table3, routes3, out3 = drive([('ferry', 'linux', OLD_TAG, OLD_FILE)], latest_behind, version_unreadable)
    if rc != 3:
        problems.append('an unreadable /version exited %s, not 3\n%s' % (rc, out3))
    if table3 != TABLE:
        problems.append('an unreadable /version rewrote the table:\n' + table3)
    if routes3:
        problems.append('an unreadable /version was recorded as corrected: %r' % (routes3,))

    # A HASH-TAGGED ROW IS THE SERVED DOCUMENT'S, AND IT STILL FAILS THE RUN. Measured 2026-12-28 13:10
    # EET: ident/web answered ident-web-v8b4d220509cc-sf881c667c9f7 (a published release) while /version
    # and the feed both named ident-web-v4eeabd5e8d5f-s4ee37d37edc5, and the sweep reported it as the
    # router's to fix. There is no order between two content hashes, so nothing here can say which side
    # is behind - but a rule pulled down to the document's build is the rollback this sweep exists to
    # avoid, so the row must exit non-zero, name the site lane, and leave the table alone.
    HASH_TAG, HASH_FILE = 'ident-web-v8b4d220509cc-sf881c667c9f7', 'ident-v8b4d220509cc-web.zip'
    PIN_TAG, PIN_FILE = 'ident-web-v4eeabd5e8d5f-s4ee37d37edc5', 'ident-v4eeabd5e8d5f-web.zip'
    hash_table = TABLE + '/latest/ident/web https://github.com/o/r/releases/download/%s/%s 302\n' % (PIN_TAG, PIN_FILE)

    def latest_hash(url):
        if url.endswith('/latest/ident/web'):
            return 302, 'https://github.com/o/r/releases/download/%s/%s' % (HASH_TAG, HASH_FILE), None
        return 302, 'https://github.com/o/r/releases/download/eon-v1/EON.AppImage', None

    def version_pinned(url):
        if url.endswith('/version/ident/web'):
            return {'tag': PIN_TAG, 'file': PIN_FILE}
        return {'tag': 'eon-v1', 'file': 'EON.AppImage'}

    rc, table4, routes4, out4 = drive([('ident', 'web', PIN_TAG, PIN_FILE), ('eon', 'linux', 'eon-v1', 'EON.AppImage')],
                                      latest_hash, version_pinned, hash_table)
    if rc != 4:
        problems.append('a hash-tagged row where /latest answered a different build exited %s, not 4\n%s' % (rc, out4))
    if table4 != hash_table:
        problems.append('a hash-tagged row rewrote the table:\n' + table4)
    if routes4:
        problems.append('a hash-tagged row was recorded as corrected: %r' % (routes4,))
    if 'SITE-OWNED' not in out4 or 'the site lane' not in out4:
        problems.append('a hash-tagged row did not name the site lane as the owner of the disagreement:\n' + out4)
    # The dotted version is unchanged: an OLDER /latest is still the router's, and the same change must not
    # have excused it. That is the no-rule case above (exit 1); here it is a rule that exists and must be
    # retargeted, which is the first case - so this holds the two buckets apart on the same fixture shape.
    def latest_older(url):
        if url.endswith('/latest/ferry/linux'):
            return 302, 'https://github.com/o/r/releases/download/ferry-v0.0.9/FERRY-0.0.9-linux-x86_64.AppImage', None
        return 302, 'https://github.com/o/r/releases/download/eon-v1/EON.AppImage', None

    rc, table5, routes5, out5 = drive([('ferry', 'linux', NEW_TAG, NEW_FILE), ('eon', 'linux', 'eon-v1', 'EON.AppImage')],
                                      latest_older, version_new)
    if rc != 0 or routes5 != ['ferry/linux']:
        problems.append('an OLDER dotted /latest was not kept in the router\'s bucket and retargeted (exit %s, routes %r)\n%s' % (rc, routes5, out5))
    if 'SITE-OWNED' in out5:
        problems.append('an OLDER dotted /latest was reported as the site lane\'s:\n' + out5)

    if problems:
        for p in problems:
            print('FAIL: ' + p)
        return 1
    print('ok  a disagreeing row is retargeted to the build /version names, its shape kept, its neighbours untouched, and the route recorded for the caller to prove')
    print('ok  a disagreeing row with no rule to correct fails the run and says so')
    print('ok  an unreadable /version is NOT MEASURED (exit 3) and rewrites nothing')
    print('ok  a hash-tagged row where /latest answers differently exits 4, names the site lane and rewrites nothing')
    print('ok  an OLDER dotted /latest is still the router\'s, is retargeted, and is not excused into the site lane')
    return 0


if __name__ == '__main__':
    sys.exit(main())
