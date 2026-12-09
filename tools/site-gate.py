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

An empty --health, --auth or --stale is a claim, not a skip: it says this project was probed and has
no such thing, and the gate then proves the absence rather than turning the check off. Absence is
proven by a 404 from the site (its own 404 page), never by a timeout or a connection error, and a 200
at that path fails the run because it makes the claim false. --stamp-meta normalises the value of
<meta name="build" content="..."> to the literal BUILD on both sides before hashing, for a document
whose deploy rewrites that line after the manifest is taken. Substitute the value; never drop the
line, or the comparison is against a different file. --document '' is the one empty value that is a
skip and not a claim: a project that builds its published tree inside the run has no committed file to
compare, so there is no absence to prove, only nothing to compare.
"""
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

# Everything a project can differ on is an argument, with this project's values as the defaults, so
# the gate drops into another site without editing: --site, --health, --auth, --canonical, --stale,
# --handler, --document. Set --health '' for a site with no backend, and the health check is skipped
# rather than passing quietly on a site that has one.
SITE = 'https://aethon-eon.pages.dev'
HEALTH = '/api/health'
AUTH = '/auth/'
AUTH_PROBE = '/auth/'
HEALTH_PROBE = '/api/health'
STAMP_META = False
# How long the document comparison keeps trying, and how long it waits between tries. The edge in front of
# a freshly deployed site can answer with the previous document for a few seconds; the retry exists for
# that, and the self-test turns it down to one attempt so its planted mismatches stay fast.
DOC_RETRIES = int(os.environ.get('SITE_GATE_DOC_RETRIES', '6'))
DOC_DELAY = float(os.environ.get('SITE_GATE_DOC_DELAY', '8'))
CANON = 'datumhq.pages.dev/datum-oauth.v1.js'
STALE = '/datum-oauth.v1.js'
HANDLER = '/api/auth/oauth/datum/token'
DOCUMENT = os.path.join('web', 'public', 'index.html')


def options(argv):
    global SITE, HEALTH, AUTH, CANON, STALE, HANDLER, DOCUMENT, AUTH_PROBE, STAMP_META, HEALTH_PROBE
    flags = {'--site': 'SITE', '--health': 'HEALTH', '--auth': 'AUTH', '--canonical': 'CANON',
             '--stale': 'STALE', '--handler': 'HANDLER', '--document': 'DOCUMENT',
             '--auth-probe': 'AUTH_PROBE', '--health-probe': 'HEALTH_PROBE'}
    switches = {'--stamp-meta': 'STAMP_META'}
    i = 0
    while i < len(argv):
        flag = argv[i]
        if flag in switches:
            globals()[switches[flag]] = True
            i += 1
            continue
        if flag not in flags:
            print('unknown option %s' % flag)
            return False
        if i + 1 >= len(argv):
            print('%s needs a value' % flag)
            return False
        globals()[flags[flag]] = argv[i + 1]
        i += 2
    return True


def get(path):
    req = urllib.request.Request(SITE + path, headers={'User-Agent': 'eon-site-gate',
                                                       'Cache-Control': 'no-cache'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, r.read()


def check_health(body):
    """True when the body is a structured answer from a deployed backend, whatever its status code."""
    text = body.decode('utf-8', 'replace')
    if text.lstrip().startswith('<'):
        print('health: %d bytes of HTML came back, which is not a data answer: %r'
              % (len(body), text.lstrip()[:80]))
        return False
    try:
        doc = json.loads(text)
    except ValueError:
        print('health: answered %d bytes that are not JSON: %s' % (len(body), text[:120]))
        return False
    print('health: %s' % text.strip()[:160])
    return isinstance(doc, (dict, list))


def read_any(target):
    """(status, body) for any answer, 4xx and 5xx included; raises only when nothing answered."""
    try:
        return get(target)
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read()


CONTROL = None


def control_page():
    """The site's own 404 page, read once per run from a path that never existed.

    The path is random and cannot be produced by a rewrite rule, and its answer is asserted before any
    claim uses it: a control that answers 200 means this site has no 404 page, and then absence cannot
    be proven at all - which is a failed claim, not a passed one.
    """
    global CONTROL
    if CONTROL is None:
        path = '/site-gate-absent-%d' % int(time.time() * 1000)
        try:
            status, body = read_any(path)
            CONTROL = (path, status, body, '')
        except Exception as exc:
            CONTROL = (path, 0, b'', 'did not answer at all (%s)' % exc)
    return CONTROL


def without_path(body, path, query):
    """The body with the requested path substituted for a literal, on both sides of a comparison.

    A 404 page that echoes the path back - "Page /auth/ not found" against "Page /site-gate-absent-17
    not found" - is the same page and different bytes. Substitute the path, the way --stamp-meta
    substitutes the build value; never compare raw bytes and never drop the line.
    """
    out = body
    for text in (path + query, path):
        out = out.replace(text.encode(), b'PATH')
    return out


def probe_absent(path, claim):
    """Prove that a path the project claims not to have really is not there.

    A 404 is not the proof on its own: a route can exist and answer its own 404 page, and that reads
    as absent to a check that only looks at the status. The proof is that the answer is the site's own
    404 page - the same page, path substituted, that a path which never existed answers in this same
    run. A timeout, a connection error or a 5xx is not proof either: those say the question could not
    be asked. A 200 makes the claim false, so it fails.
    """
    cpath, cstatus, cbody, cerr = control_page()
    if cerr:
        print('%s: %s, so this site gives no 404 page to recognise an absent path by, and having no %s '
              'is unproven' % (cpath, cerr, claim))
        return False
    if cstatus != 404 or not cbody:
        print('%s: a path that never existed answered %d with %d bytes, so this site has no 404 page to '
              'recognise an absent path by, and having no %s is unproven'
              % (cpath, cstatus, len(cbody), claim))
        return False
    query = '?cb=gate-%d' % int(time.time() * 1000)
    try:
        status, body = read_any(path + query)
    except Exception as exc:
        print('%s: did not answer (%s), which is not proof there is no %s' % (path, exc, claim))
        return False
    if status != 404:
        print('%s: answered %d with %d bytes, so the claim that there is no %s is false'
              % (path, status, len(body), claim))
        return False
    if without_path(body, path, query) != without_path(cbody, cpath, ''):
        print('%s: answers a 404 of its own (%d bytes) and not the site 404 page (%d bytes), so this '
              'route exists and returns an error - that is not an absent path'
              % (path, len(body), len(cbody)))
        return False
    print('%s: 404 with the site 404 page (%d bytes, the same page a path that never existed answers), '
          'so there is no %s (as claimed)' % (path, len(body), claim))
    return True


# A project stamps its deploy into the page, and the tree cannot carry that value: LUCID writes
# name="lucid-build" and eleven ?v= query strings at deploy time, so a raw comparison against the
# committed file can never be green there and the document check gets switched off - which is a check
# nobody has. The stamp's value and each ?v= value are substituted, never dropped: dropping the meta
# line or the query string would compare two different files and call the difference a match.
META_STAMP = re.compile(rb'(<meta\s+name="(?:[\w-]*-)?build"\s+content=")[^"]*(")', re.I)
META_STAMP_REVERSED = re.compile(rb'(<meta\s+content=")[^"]*("\s+name="(?:[\w-]*-)?build")', re.I)
ASSET_VERSION = re.compile(rb"(\?v=)[^\"'\s&>]+")


def document_hash(body):
    """sha256 of a document, with build stamps and ?v= values normalised when --stamp-meta is set."""
    if STAMP_META:
        body = META_STAMP.sub(lambda m: m.group(1) + b'BUILD' + m.group(2), body)
        body = META_STAMP_REVERSED.sub(lambda m: m.group(1) + b'BUILD' + m.group(2), body)
        body = ASSET_VERSION.sub(rb'\1V', body)
    return hashlib.sha256(body).hexdigest(), len(body)


def main():
    bad = []
    if not HEALTH:
        # --health '' is the project asserting it has no Functions, so the gate proves the absence
        # instead of skipping it: probe the conventional path and require that nothing answers as
        # data. The app page, an HTML 404 or an HTML error is absence; JSON is a backend whatever its
        # status code, and it makes the claim false. A probe that cannot run is a failed claim.
        try:
            _s, body = get(HEALTH_PROBE + '?cb=%d' % int(time.time()))
            if check_health(body):
                bad.append((HEALTH_PROBE, 'is claimed to have no backend, and it answered as data'))
            else:
                print('%s: answered %d bytes that are not data, so there is no backend there (as claimed)'
                      % (HEALTH_PROBE, len(body)))
        except urllib.error.HTTPError as exc:
            try:
                body = exc.read()
                is_data = check_health(body)
            except Exception:
                body, is_data = b'', False
            if is_data:
                bad.append((HEALTH_PROBE, 'is claimed to have no backend, and it answered %s as data'
                            % exc.code))
            else:
                print('%s: answered %s with %d bytes that are not data, so there is no backend there '
                      '(as claimed)' % (HEALTH_PROBE, exc.code, len(body)))
        except Exception as exc:
            bad.append((HEALTH_PROBE, 'could not be probed (%s), so having no backend is unproven' % exc))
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

    if AUTH:
        try:
            _s, body = get(AUTH)
            if CANON not in body.decode('utf-8', 'replace'):
                bad.append((AUTH, 'does not load the canonical handler (%s)' % CANON))
        except Exception as exc:
            bad.append((AUTH, 'did not answer: %s' % exc))
    else:
        # An empty --auth is the project asserting it has no sign-in page. Prove it at the probe path
        # rather than skipping: "there is nothing here" has to be checked like anything else.
        if not probe_absent(AUTH_PROBE, 'sign-in page'):
            bad.append((AUTH_PROBE, 'is claimed to have no sign-in page, and the claim does not hold'))

    if not STALE:
        # No stale path is known for this project, which is not the same as there being nothing to
        # check: the handler's own filename must still be absent, or the project serves its own copy.
        stale_probe = '/' + CANON.rstrip('/').split('/')[-1]
        if not probe_absent(stale_probe, 'local copy of the handler'):
            bad.append((stale_probe, 'is claimed to serve no copy of the handler, and the claim does not hold'))
    else:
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

    page = DOCUMENT
    if not DOCUMENT:
        # Some projects build the published tree inside the run (PRISM does), so there is no committed
        # file to compare. Say so rather than passing quietly.
        print('document: not compared, because this run was told there is no committed tree to compare')
    else:
        want, _want_len = document_hash(open(page, 'rb').read())
        # Which file is being compared, and whether the tree carries a build stamp: a project that
        # stamps index.html at deploy time legitimately differs from the tree in the repo, and a red
        # should say so instead of leaving someone guessing whether the site or the tree was wrong.
        try:
            head = open(page, 'r', encoding='utf-8', errors='replace').read(4000)
        except Exception:
            head = ''
        _m = re.search(r'name="(lucid-build|build)"\s+content="([^"]*)"', head)
        if _m and STAMP_META:
            print('document check: comparing / against %s, whose %s is %r, with the value normalised to '
                  'BUILD on both sides' % (page, _m.group(1), _m.group(2)))
        elif _m:
            print('document check: comparing / against %s, whose %s is %r - a project that stamps its '
                  'build id at deploy time differs here by design, and the mismatch is that stamp, not '
                  'the site; pass --stamp-meta to normalise it' % (page, _m.group(1), _m.group(2)))
        else:
            print('document check: comparing / against %s, which carries no build stamp, so a mismatch '
                  'here means the served document really is a different file' % page)
        # The document is read straight after the deploy that changed it, and the edge in front of the
        # site is entitled to answer with the previous one for a few seconds. That produced a red on a
        # deploy that was correct: the same bytes were served a minute later. So the comparison retries
        # inside a short window and, if it never matches, names what it last read instead of only that
        # it did not match.
        _last = None
        _ok = False
        for _attempt in range(max(1, DOC_RETRIES)):
            try:
                _s, body = get('/?cb=%d' % int(time.time() * 1000 + _attempt))
                got, got_len = document_hash(body)
            except Exception as exc:
                _last = 'did not answer: %s' % exc
                time.sleep(min(DOC_DELAY, 5) if DOC_DELAY else 0)
                continue
            if got == want:
                print('document: served bytes match %s (%s, %d bytes%s)%s'
                      % (page, want[:16], got_len, ', stamp value normalised' if STAMP_META else '',
                         '' if _attempt == 0 else ', on attempt %d' % (_attempt + 1)))
                _ok = True
                break
            _last = ('is served with a different sha256 than %s - read %d bytes, hash %s, wanted %s'
                     % (page, got_len, got[:16], want[:16]))
            if DOC_DELAY:
                time.sleep(DOC_DELAY)
        if not _ok:
            bad.append(('/index.html', _last))

    if bad:
        print('FAIL: %d check(s) do not hold:' % len(bad))
        print('      If a route answered with the app page instead of data, the deploy published static')
        print('      files only: a Pages deploy uploads what is in the directory, and without functions/')
        print('      beside it the Functions are gone from that deployment. Publish the tree that')
        print('      carries both halves - the site and its functions/ - not the site alone.')
        print('      If a claim of absence came back unproven, the site answered no 404 page for a path')
        print('      that never existed: a rewrite that answers 200 for anything, or no 404 page at all.')
        print('      Absence cannot be proven on that site, so the fix is there - give it a 404 page -')
        print('      or pass the real path. The gate will not turn an unproven claim into a pass.')
        for path, why in bad:
            print('  %-24s %s' % (path, why))
        return 1
    print('PASS: %s, %s, %s, and the served document is %s'
          % ('%s answers as data' % HEALTH if HEALTH else 'health: none claimed and none found',
             '%s loads the canonical handler' % AUTH if AUTH
             else 'no sign-in page, as claimed (%s 404)' % AUTH_PROBE,
             '%s does not serve the handler' % STALE if STALE
             else 'no local handler, as claimed (/%s 404)' % CANON.rstrip('/').split('/')[-1],
             page if DOCUMENT else 'not compared (no committed tree)'))
    return 0


if __name__ == '__main__':
    if not options(sys.argv[1:]):
        sys.exit(2)
    sys.exit(main())
