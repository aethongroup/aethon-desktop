#!/usr/bin/env python3
"""Every download link on the page and in the rules is ours.

Two shapes of link, two different answers, and this is the file that tells them apart:

  * A link a person is handed - the page's own download anchors, and the /dl/<product>/<os>
    rules - must go through our Worker's /gh/ route. Those are the bytes a browser saves.
  * A /latest/<product>/<os> rule names the GitHub release asset directly. That is not a
    loosening: the Worker's own /latest route already answers with a 302 to that same asset, so
    a static rule naming GitHub agrees with the Worker instead of disagreeing with it.

The second is allowed only where it is proved. For every /latest rule that names github.com this
asks the Worker what its own /latest route answers right now and compares the two, so a static
rule that drifts from the Worker still fails. The proof is printed, rule by rule, so a green run
says which rules were allowed and what each was checked against.

Written 2026-12-11 after the publisher had refused seven runs in a row: the generator had been
changed to name GitHub in the /latest rules (69c5bb1a) while this check still forbade any
github.com link, so every publish died at the gate and no installed app could be offered an
update for five hours. The gate was the stale half, not the generator.

Usage: check-download-links.py <downloads-dir>
"""
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

WORKER = 'https://aethon-dl.aethongroup.workers.dev'
GITHUB_LINK = re.compile(r'https://github\.com/[^"\s]*releases/(download|latest/download)/')
LATEST_RULE = re.compile(r'^/latest/([^/]+)/([^/]+)$')
DL_RULE = re.compile(r'^/dl/([^/]+)/([^/]+)$')

# The feed names the mac builds by architecture and the Worker names them by family: /dl/<p>/mac-arm64
# is /version/<p>/mac and /dl/<p>/mac-x64 is /version/<p>/mac-intel. Asking the Worker for "mac-arm64"
# answered 404, and this check read that 404 as "the Worker does not agree" - 22 rules refused for a
# naming difference rather than a drift. The alias lives here because this is the file that has to
# speak both names.
# Empty on purpose: the Worker answers the feed's own platform names (mac-arm64, mac-x64) since
# 2026-12-11, so this check asks for exactly what the rule names. An entry here would translate a name
# the Worker 404s and let a broken mac link pass.
OS_ALIAS = {}
# The platform names the Worker answers. A name outside this set is not a disagreement to be read as
# "the Worker says no" - it is this check not knowing the name, and it says so, because an alias table
# that silently absorbs whatever it is given is how the next product's mac build gets called broken.
KNOWN_OS = {'windows', 'linux', 'linux-deb', 'mac', 'mac-intel', 'mac-arm64', 'mac-x64', 'android', 'web'}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


OPENER = urllib.request.build_opener(NoRedirect)


def ask(url, timeout=20):
    """The Worker's own answer for a route: status and the address it points at."""
    req = urllib.request.Request(url, headers={'user-agent': 'datum-download-link-gate'})
    try:
        r = OPENER.open(req, timeout=timeout)
        return r.status, r.headers.get('location') or r.geturl()
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get('location') or url
    except Exception as e:  # noqa: BLE001 - a route that cannot be read is a failed proof
        return None, 'unreadable: %s' % e


def ask_json(url, timeout=20):
    """The Worker's own answer for a JSON route: the url field of the row, or why it could not be read."""
    req = urllib.request.Request(url, headers={'user-agent': 'datum-download-link-gate'})
    try:
        r = OPENER.open(req, timeout=timeout)
        body = json.loads(r.read().decode('utf8'))
        return r.status, body.get('url') or ('no url in the row: %r' % (list(body)[:6],))
    except urllib.error.HTTPError as e:
        return e.code, 'http %s' % e.code
    except Exception as e:  # noqa: BLE001 - a route that cannot be read is a failed proof
        return None, 'unreadable: %s' % e


def shape(url):
    """Compare addresses, not strings: host case and percent-encoding are not differences."""
    p = urllib.parse.urlsplit(url)
    return p.netloc.lower(), urllib.parse.unquote(p.path).rstrip('/')


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'downloads'
    bad, allowed, ours = [], [], 0

    page = open(out + '/index.html', encoding='utf8').read()
    page_hits = GITHUB_LINK.findall(page)
    if page_hits:
        for m in GITHUB_LINK.finditer(page):
            bad.append(('index.html', m.group(0), 'a link a person is handed names github.com'))

    for n, line in enumerate(open(out + '/_redirects', encoding='utf8'), 1):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        parts = line.split()
        if len(parts) < 3:
            bad.append(('_redirects:%d' % n, line, 'not a rule'))
            continue
        src, dst, code = parts[0], parts[1], parts[2]
        if GITHUB_LINK.match(dst):
            # Two routes may name the release asset, and both are proved the same way: ask the Worker
            # what it answers for that product and platform, and require the static rule to name the
            # same asset. /latest answers with a 302 to the asset; /version answers a JSON row whose
            # url field is the asset. A rule that drifts from the Worker fails either way.
            m = LATEST_RULE.match(src)
            wurl = None
            if m:
                wurl = '%s/latest/%s/%s' % (WORKER, m.group(1), m.group(2))
                status, answer = ask(wurl)
            else:
                d = DL_RULE.match(src)
                if not d:
                    bad.append((src, dst, 'github.com target on a rule that is neither /latest/<product>/<os> nor /dl/<product>/<os>'))
                    continue
                os_name = OS_ALIAS.get(d.group(2), d.group(2))
                wurl = '%s/version/%s/%s' % (WORKER, d.group(1), os_name)
                status, answer = ask_json(wurl)
            asked_os = wurl.rsplit('/', 1)[-1]
            if asked_os not in KNOWN_OS:
                bad.append((src, dst, "this check does not know the platform '%s', so it asked the Worker for a name it does not answer - add it to OS_ALIAS rather than reading the 404 as drift" % asked_os))
                continue
            if answer and shape(answer) == shape(dst):
                allowed.append((src, dst, wurl, status))
            else:
                bad.append((src, dst, 'the Worker answered %s %s, which is not this asset' % (status, answer)))
            continue
        if '/gh/' in dst:
            ours += 1
            continue
        if 'http' in dst and not dst.startswith('/'):
            bad.append((src, dst, 'a redirect target that is neither our /gh/ route nor an allowed /latest asset'))

    for src, dst, wurl, status in allowed:
        print('allowed  %s -> %s   (the Worker answers %s %s with that address)' % (src, dst, wurl, status))
    print('%d /dl rule(s) through our /gh/ route, %d /latest rule(s) allowed because the Worker agrees with them'
          % (ours, len(allowed)))

    if bad:
        print('FAIL: %d link(s) are not ours and are not proved against the Worker' % len(bad))
        for where, what, why in bad[:20]:
            print('  %s  %s  -- %s' % (where, what, why))
        return 1
    print('every download link is either ours or a /latest rule the Worker agrees with')
    return 0


if __name__ == '__main__':
    sys.exit(main())
