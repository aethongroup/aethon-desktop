"""Read a product site back and refuse anything that is not the tree that was just published.

Written for EON, usable by any of the fleet's Pages projects: tools/SITE-GATE.md holds the per-project
table of site host, health path, canonical handler and stale path. Every one of those is an argument;
the defaults are EON's.

Four checks, each of which has failed for real at least once:
  1. /api/health answers as data. A static-only `wrangler pages deploy` silently drops web/functions and
     every /api route starts returning the app page with a 200 (that happened on 2026-12-09).
  2. /auth/ loads the canonical handler at datumhq.
  3. /datum-oauth.v1.js does not serve the old handler. Read with a cache-buster: the edge keeps
     answering a removed file from its own copy for up to s-maxage, so a no-buster read reports the
     cache rather than the deployment - which is why two people believed this file was gone when it was
     still answering.
  4. The served document is web/public/index.html, by sha256.
"""
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

# Everything a project can differ on is an argument, with this project's values as the defaults, so
# the gate drops into another site without editing: --site, --health, --auth, --canonical, --stale,
# --handler, --document. Set --health '' for a site with no backend, and the health check is skipped
# rather than passing quietly on a site that has one.
SITE = 'https://aethon-eon.pages.dev'
HEALTH = '/api/health'
AUTH = '/auth/'
CANON = 'datumhq.pages.dev/datum-oauth.v1.js'
STALE = '/datum-oauth.v1.js'
HANDLER = '/api/auth/oauth/datum/token'
DOCUMENT = os.path.join('web', 'public', 'index.html')


def options(argv):
    global SITE, HEALTH, AUTH, CANON, STALE, HANDLER, DOCUMENT
    flags = {'--site': 'SITE', '--health': 'HEALTH', '--auth': 'AUTH', '--canonical': 'CANON',
             '--stale': 'STALE', '--handler': 'HANDLER', '--document': 'DOCUMENT'}
    i = 0
    while i < len(argv):
        flag = argv[i]
        if flag not in flags:
            print('unknown option %s' % flag)
            return False
        if i + 1 >= len(argv):
            print('%s needs a value' % flag)
            return False
        globals()[flags[flag]] = argv[i + 1]
        i += 2
    return True


class Follow308(urllib.request.HTTPRedirectHandler):
    """urllib does not follow 308 on every Python it runs on, and a Pages directory answers with one
    (/auth.html -> /auth/), so a gate that cannot follow it reports a redirect as a failure."""

    def http_error_308(self, req, fp, code, msg, headers):
        loc = headers.get('location') or headers.get('uri')
        if not loc:
            return None
        return self.parent.open(urllib.request.Request(
            urllib.parse.urljoin(req.full_url, loc), headers=dict(req.headers)))


OPENER = urllib.request.build_opener(Follow308)


def get(path):
    req = urllib.request.Request(SITE + path, headers={'User-Agent': 'site-gate',
                                                       'Cache-Control': 'no-cache'})
    with OPENER.open(req, timeout=30) as r:
        return r.status, r.read()


def check_health(body):
    """True when the body is a structured answer from a deployed backend, whatever its status code."""
    text = body.decode('utf-8', 'replace')
    if text.lstrip().startswith('<'):
        print('health: answered with the app page (%d bytes of HTML), so no backend answered' % len(body))
        return False
    try:
        doc = json.loads(text)
    except ValueError:
        print('health: answered %d bytes that are not JSON: %s' % (len(body), text[:120]))
        return False
    print('health: %s' % text.strip()[:160])
    return isinstance(doc, (dict, list))


def main():
    bad = []
    if not HEALTH:
        # Only reachable when someone passed --health ''. The default requires a path on purpose: an
        # agent whose 404 confused it must not discover the empty string by trying it.
        print('health: skipped, because this run was told the project has no Functions')
    else:
        try:
            _s, body = get(HEALTH + '?cb=%d' % int(time.time()))
            if not check_health(body):
                bad.append((HEALTH, 'answered with the app page instead of data'))
        except urllib.error.HTTPError as exc:
            # An API that gates on auth answers 401 or 403 with JSON. That still proves a backend is
            # deployed, which is the question this check asks - so read the body before judging.
            if not check_health(exc.read()):
                bad.append((HEALTH, 'answered %s and not as data' % exc.code))
        except Exception as exc:
            bad.append((HEALTH, 'did not answer at all (%s)' % exc))

    try:
        _s, body = get(AUTH)
        if CANON not in body.decode('utf-8', 'replace'):
            bad.append((AUTH, 'does not load the canonical handler (%s)' % CANON))
    except Exception as exc:
        bad.append((AUTH, 'did not answer: %s' % exc))

    try:
        _s, body = get(STALE + '?cb=gate-%d' % int(time.time()))
        if HANDLER in body.decode('utf-8', 'replace'):
            bad.append((STALE, 'still serves the handler (%d bytes)' % len(body)))
        else:
            print('stale path: %d bytes, not the handler' % len(body))
    except urllib.error.HTTPError as exc:
        if exc.code != 404:
            bad.append((STALE, 'answered %s, not 404' % exc.code))
        else:
            print('stale path: 404')
    except Exception as exc:
        bad.append((STALE, 'could not be checked: %s' % exc))

<<<<<<< Updated upstream
    if not DOCUMENT:
        # Some projects build the published tree inside the run (PRISM does), so there is no committed
        # file to compare. Say so rather than passing quietly.
        print('document: not compared, because this run was told there is no committed tree to compare')
    else:
        page = DOCUMENT
        want = hashlib.sha256(open(page, 'rb').read()).hexdigest()
        try:
            _s, body = get('/?cb=%d' % int(time.time()))
            if hashlib.sha256(body).hexdigest() != want:
                bad.append(('/index.html', 'is served with a different sha256 than %s' % page))
            else:
                print('document: served bytes match %s (%s)' % (page, want[:16]))
        except Exception as exc:
            bad.append(('/index.html', 'did not answer: %s' % exc))
=======
    page = DOCUMENT
    want = hashlib.sha256(open(page, 'rb').read()).hexdigest()
    # Which file is being compared, and whether the tree carries a build stamp: a project that stamps
    # index.html at deploy time legitimately differs from the tree in the repo, and a red should say so
    # instead of leaving someone guessing whether the site or the tree was wrong.
    try:
        head = open(page, 'r', encoding='utf-8', errors='replace').read(4000)
    except Exception:
        head = ''
    import re as _re
    _m = _re.search(r'name="(lucid-build|build)"\s+content="([^"]*)"', head)
    if _m:
        print('document check: comparing / against %s, whose %s is %r - a project that stamps its build id '
              'at deploy time differs here by design, and the mismatch is that stamp, not the site'
              % (page, _m.group(1), _m.group(2)))
    else:
        print('document check: comparing / against %s, which carries no build stamp, so a mismatch here '
              'means the served document really is a different file' % page)
    try:
        _s, body = get('/?cb=%d' % int(time.time()))
        if hashlib.sha256(body).hexdigest() != want:
            bad.append(('/index.html', 'is served with a different sha256 than %s' % page))
        else:
            print('document: served bytes match %s (%s)' % (page, want[:16]))
    except Exception as exc:
        bad.append(('/index.html', 'did not answer: %s' % exc))
>>>>>>> Stashed changes

    if bad:
        print('FAIL: %d check(s) do not hold:' % len(bad))
        print('      If a route answered with the app page instead of data, the deploy published static')
        print('      files only: a Pages deploy uploads what is in the directory, and without functions/')
        print('      beside it the Functions are gone from that deployment. Publish the tree that')
        print('      carries both halves - the site and its functions/ - not the site alone.')
        for path, why in bad:
            print('  %-24s %s' % (path, why))
        return 1
    print('PASS: %s, %s loads the canonical handler, %s does not serve the handler, and %s' % (
        '%s answers as data' % HEALTH if HEALTH else 'health skipped', AUTH, STALE,
        'the served document is %s' % DOCUMENT if DOCUMENT else 'no document was compared'))
    return 0


if __name__ == '__main__':
    if not options(sys.argv[1:]):
        sys.exit(2)
    sys.exit(main())
