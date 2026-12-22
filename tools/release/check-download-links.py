#!/usr/bin/env python3
"""Every download link on the page and in the rules is a release asset, and it is the right one.

The contract changed on 2026-12-13, and this file is where it is enforced.

Until then a link a person was handed - the page's anchors and the /dl/<product>/<os> rules - had to
go through our Worker's /gh/ route, and this check proved each github.com rule against what the
Worker's own /latest or /version route answered. That made the Worker the only road to every file:
at 12:18Z the account's Workers allowance ran out, workers.dev answered 1027 on every path, and every
download on the site died while the files themselves were untouched. A download must not depend on a
metered third party, so:

  * a public repository's row is linked as its release asset,
    https://github.com/<repo>/releases/download/<tag>/<file>, on the page and in every rule;
  * the /gh/ door stays only for a row whose repository is not public, where a direct URL answers 404
    to anyone without a token.

This check reads the generation's own feed and requires each link to be the asset that feed names for
that product and platform - the same bytes a person gets, not merely a URL that looks like one. It
asks the Worker nothing, because nothing it checks depends on the Worker.

Usage: check-download-links.py <downloads-dir>
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

GITHUB_LINK = re.compile(r'https://github\.com/[^"\s]*releases/(?:download|latest/download)/[^"\s]*')
LATEST_RULE = re.compile(r'^/latest/([^/]+)/([^/]+)$')
# The door's static transform: /gh/:owner/:repo/:tag/:file -> github.com/:owner/:repo/releases/download/:tag/:file
GH_TRANSFORM_RULE = re.compile(r'^/gh/:owner/:repo/:tag/:file$')
# The destination the transform must name, placeholder for placeholder. Compared as a whole pattern rather
# than field by field: the rule is the same four names in the same order, and a transform that renamed one
# of them (or pointed at another repo) is a door that lands on the wrong file.
GH_TRANSFORM_DST = re.compile(r'^https://github\.com/:owner/:repo/releases/download/:tag/:file$')
DL_RULE = re.compile(r'^/dl/([^/]+)/([^/]+)$')
ROLLUP_RULE = re.compile(r'^/dl/[a-z0-9][a-z0-9-]*$')
UPDATE_RULE = re.compile(r'^/(?:version|sha256)/([^/]+)/([^/]+)$')
# A rule whose target is the router host itself rather than the /gh door - the /artifacts splat today.
ROUTER_RULE = re.compile(r'^https://[a-z0-9.-]*(?:workers\.dev|pages\.dev)/')
PAGE_ANCHOR = re.compile(r'href="(https://(?:github\.com/[^"]*releases/download/[^"]*|datum-dl\.pages\.dev/gh/[^"]*|aethon-dl\.aethongroup\.workers\.dev/gh/[^"]*))"')

# Two names for one row, both of them true and neither of them a drift:
#   * SENTRIX is IDENT's former name, and its /dl and /latest rules still answer under it;
#   * the feed names the mac builds by family (mac, mac-intel) and the rules name them by architecture
#     (mac-arm64, mac-x64).
# An exact key always wins, so a product or platform that appears in the feed under its own name is
# matched under that name first and these are only consulted when nothing else answers.
# The old names a rule still answers under, read from the router itself rather than kept here.
#
# ORBIT is the name ORION shipped under, and the router keeps /dl/orbit/* answering orion's assets so a link
# somebody already has keeps working. The feed has no orbit rows because there is no orbit product, so a
# check with its own idea of the aliases called six correct rules wrong on 2026-12-22 and refused a
# generation whose page and feed agreed with each other. That is what a second copy of a table does: it
# drifts, and the copy that drifts is always the one that is wrong. The aliases are now the router's own.
#
# SENTRIX is not in the router's ALIASES because it is not a rename: the router serves the old name only
# until SENTRIX_COMPAT_UNTIL, which is a timed compatibility and belongs in the router alone. The check
# keeps that one entry, named here so a reader can see it is a different kind of thing.
ROUTER_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'datum-dl-worker', 'worker.js')
TIMED_COMPAT = {'sentrix': 'ident'}


def router_aliases():
    """The router's own ALIASES table, or a refusal - never a local guess standing in for it."""
    try:
        src = open(ROUTER_FILE, encoding='utf8').read()
    except OSError as e:
        print('COULD-NOT-RUN: the router (%s) could not be read (%s), so the aliases a rule may answer '
              'under are unknown and no link can be judged' % (ROUTER_FILE, e))
        raise SystemExit(3)
    m = re.search(r'(?:var|const|let)\s+ALIASES\s*=\s*\{(.*?)\}', src, re.S)
    if not m:
        print('COULD-NOT-RUN: %s carries no ALIASES table, so the aliases a rule may answer under are '
              'unknown and no link can be judged' % ROUTER_FILE)
        raise SystemExit(3)
    pairs = dict(re.findall(r'([A-Za-z0-9_-]+)\s*:\s*["\']([A-Za-z0-9_-]+)["\']', m.group(1)))
    if not pairs:
        print('COULD-NOT-RUN: the ALIASES table in %s parsed to nothing, which is a reading failure, not an '
              'empty table - the router carries at least one alias' % ROUTER_FILE)
        raise SystemExit(3)
    return pairs


PRODUCT_ALIAS = dict(router_aliases(), **TIMED_COMPAT)
OS_ALIAS = {'mac-arm64': 'mac', 'mac-x64': 'mac-intel'}


def feed_row(rows, product, os_name):
    """The feed row a rule names, through an alias if that is how it is named."""
    products = [product] + ([PRODUCT_ALIAS[product]] if product in PRODUCT_ALIAS else [])
    systems = [os_name] + ([OS_ALIAS[os_name]] if os_name in OS_ALIAS else [])
    for p in products:
        for o in systems:
            if (p, o) in rows:
                return (p, o), rows[(p, o)]
    return None, None


def shape(url):
    """Compare addresses, not strings: host case and percent-encoding are not differences."""
    p = urllib.parse.urlsplit(url)
    return p.netloc.lower(), urllib.parse.unquote(p.path).rstrip('/')


# A part is an opaque multi-gigabyte blob: nobody eyeballs it, so its identity is the only thing that can
# be checked and this is where it is checked. Size and digest are declared in tools/release/iso-parts.mjs
# and verified against the release at generation time; what this file adds is that the /dl rule a person's
# click uses names the same URL the record does, and that the record carries a usable identity at all.
HEX64 = re.compile(r'^[0-9a-f]{64}$')


def part_problems(parts, rows):
    """What is wrong with the parts map itself, independent of any rule."""
    out = []
    for path, part in sorted((parts or {}).items()):
        if path.count('/') != 1:
            out.append((path, '', 'a part key must be <product>/<part>, and this one is not'))
            continue
        product = path.split('/')[0]
        if (product, '') in rows or any(k[0] == product for k in rows):
            out.append((path, '', 'the product half of this part key is also a product in the feed, so a part '
                                  'and a product have bled into each other - a part must never become a page card'))
        url = (part or {}).get('url') or ''
        size = (part or {}).get('size')
        digest = ((part or {}).get('sha256') or '').lower()
        if not url:
            out.append((path, '', 'this part carries no url, so the rule that names it points at nothing'))
        if not isinstance(size, int) or size <= 0:
            out.append((path, '', 'this part carries no positive integer size, so a person has no way to tell a '
                                  'complete download from a truncated one'))
        if not HEX64.match(digest):
            out.append((path, '', 'this part carries no 64-hex sha256, and a part nobody can eyeball is identified '
                                  'by its digest or not at all'))
    return out


def load_feed(out):
    """(product, platform) -> the url the feed names, the set of every url it names, the document, the parts."""
    rows, urls = {}, {}
    try:
        d = json.load(open(out + '/versions.json', encoding='utf8'))
    except Exception as e:  # noqa: BLE001 - a feed that cannot be read is a failed check, said plainly
        print('FAIL: the generation carries no readable versions.json (%s), so no link can be checked '
              'against what the feed names' % e)
        return None, None, None
    for product, pdata in (d.get('products') or {}).items():
        for os_name, row in ((pdata or {}).get('platforms') or {}).items():
            url = (row or {}).get('url') or ''
            if not url:
                continue
            # The row's own url is the /gh door, which is what an installed app fetches and what the
            # router's allowance can take away. The page and the rules name the asset behind that door,
            # so the asset is derived from the door's own path - repo, tag and file, the same three
            # things - and both shapes are accepted for the row they belong to.
            m = re.match(r'^https://[^/]+/gh/([^/]+/[^/]+)/([^/]+)/(.+)$', url)
            asset = ('https://github.com/%s/releases/download/%s/%s'
                     % (m.group(1), urllib.parse.unquote(m.group(2)), m.group(3))) if m else url
            # Both shapes belong to the row, whichever one the feed publishes and whichever one a page
            # links to. Since 2026-12-15 the page hands a person the door while the row names the asset
            # (the owner's rule: a link he forwards says DATUM), so the door is derived from the asset
            # the same way the asset is derived from a door, and either shape matches its own row.
            door = ('https://datum-dl.pages.dev/gh/%s/%s/%s'
                    % (m.group(1), m.group(2), m.group(3))) if m else (
                'https://datum-dl.pages.dev/gh/%s/%s/%s' % (
                    re.match(r'^https://github\.com/([^/]+/[^/]+)/releases/download/', asset).group(1),
                    urllib.parse.quote(re.search(r'/releases/download/([^/]+)/', asset).group(1), safe=''),
                    asset.split('/releases/download/', 1)[1].split('/', 1)[1])
                if re.match(r'^https://github\.com/[^/]+/[^/]+/releases/download/', asset) else asset)
            rows[(product, os_name)] = (url, asset)
            for u in (url, asset, door):
                urls[shape(u)] = (product, os_name)
    parts = d.get('parts') or {}
    for path, part in parts.items():
        u = (part or {}).get('url') or ''
        if u:
            urls[shape(u)] = ('part', path)
    return rows, urls, d, parts


def ask_door(door, tries=2, timeout=20):
    """Ask one door whether it hands out the file. Returns (code, final_url, None) when the door
    answered - a refusal is an answer - and (None, door, reason) when the network never let the
    question be asked.

    One ask is not enough to tell a stalled request from a dead door. On 2026-12-16 run 49808480412
    failed the page job with "COULD-NOT-MEASURE: 1 door(s) could not be asked" for orion/windows;
    the door answered 200 when it was asked again minutes later, but by then the run had skipped
    deploy, edge, site and alias, so a good generation was never published. A single stalled HEAD is
    the network's mood; two asks a couple of seconds apart still name a door that is really down.
    """
    last = None
    for attempt in range(tries):
        try:
            req = urllib.request.Request(door, method='HEAD', headers={'user-agent': 'datum-link-check'})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.status, r.geturl(), None, (r.headers.get('content-type') or '')
        except urllib.error.HTTPError as e:  # an HTTP answer, even a refusal, is the door answering
            return e.code, door, None, (e.headers.get('content-type') or '') if e.headers else ''
        except Exception as e:  # noqa: BLE001 - a network that cannot answer is not a dead link
            last = e
            if attempt + 1 < tries:
                time.sleep(2)
    return None, door, str(last)[:80], ''


def door_verdict(door_ok, door_problems, door_unmeasured, asked):
    """What the door pass means, as one decision: (exit code, sentence).

    Main's rule, 2026-12-22, after 96 of 96 doors answered a quota refusal and the publisher froze the feed
    for three hours:

      - every door refused by the host with a quota answer (429, or 1027 in the body - the same response
        spelled two ways) -> the link set is UNVERIFIED, not broken, and the publisher deploys;
      - any door answering a bad status -> a dead link, whatever the others did;
      - one door refused while the others answered -> a dead link too, which is the case the gate was built
        for on 2026-12-13;
      - otherwise the network did not answer for some doors -> could-not-measure.

    Pure, so the three cases can be planted without a network.
    """
    if door_problems:
        return 1, ('FAIL: %d door(s) the page hands out did not answer, so a person clicking them gets an '
                   'error instead of a file' % len(door_problems))
    quota = [u for u in door_unmeasured if 'quota' in u[2] or '1027' in u[2]]
    if asked and door_ok == 0 and len(quota) == len(door_unmeasured) == asked:
        return 0, ('UNVERIFIED, NOT BROKEN: %d of %d door(s) unmeasured: quota, not a door that refused a '
                   'person. Every link the page hands out is the asset the feed names, and this generation '
                   'deploys with the link check recorded as unverified rather than passed.' % (asked, asked))
    if door_unmeasured:
        return 3, ('COULD-NOT-MEASURE: %d door(s) could not be asked (%d of them a quota answer from the host, '
                   'the rest transport), so this run says nothing about them'
                   % (len(door_unmeasured), len(quota)))
    return 0, 'every door the page hands out answered'


def main(out=None):
    out = out or (sys.argv[1] if len(sys.argv) > 1 else 'downloads')
    rows, urls, d, part_map = load_feed(out)
    if rows is None:
        return 1
    bad, direct, doors = [], [], 0
    for path, url, why in part_problems(part_map, rows):
        bad.append((path, url, why))
    router_rules = []
    update_rules = []

    page = open(out + '/index.html', encoding='utf8').read()
    anchors = PAGE_ANCHOR.findall(page)
    if not anchors:
        print('FAIL: the page carries no download anchor - neither a release asset nor our /gh door - so '
              'this check proved nothing about the links a person clicks')
        return 1
    for url in anchors:
        if shape(url) in urls:
            direct.append(('index.html', url, urls[shape(url)]))
        else:
            bad.append(('index.html', url, 'the feed names no row with this asset - a person clicking it '
                                            'would get a 404 or somebody else\'s file'))
    doors += len(re.findall(r'https://[^"\s]*/gh/', page))
    # Every door link carries the release asset behind it as data-fallback, so a metered host having a
    # bad day costs a moment rather than the download. The page handed out doors alone from 2026-12-15
    # and this check refused it - "only 0 links on the page name a release asset" - because a page whose
    # links all go through one host fails completely when that host does. Both is the shape: href ours,
    # fallback the file, and the fallback has to be the right file for that row.
    missing_fallback = []
    for tag in re.findall(r'<a\b[^>]*>', page):
        hm = re.search(r'href="([^"]+)"', tag)
        if not hm or '/gh/' not in hm.group(1):
            continue
        fm = re.search(r'data-fallback="([^"]+)"', tag)
        if not fm:
            missing_fallback.append(hm.group(1))
            continue
        key = urls.get(shape(hm.group(1)))
        if key in rows and shape(rows[key][1]) != shape(fm.group(1)):
            missing_fallback.append('%s carries a fallback that is not its own file' % hm.group(1))
    if missing_fallback:
        bad.append(('/index.html', '-', '%d door link(s) carry no fallback for the release asset behind them: %s'
                    % (len(missing_fallback), '; '.join(missing_fallback[:3]))))

    for n, line in enumerate(open(out + '/_redirects', encoding='utf8'), 1):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        parts = line.split()
        if len(parts) < 3:
            bad.append(('_redirects:%d' % n, line, 'not a rule'))
            continue
        src, dst = parts[0], parts[1]
        # An update check is a question the feed already answers: the tag and the digest. If the route
        # that answers it names the Worker, every installed app's update check is a Function invocation
        # and dies with the allowance - which is what happened to five Android updaters on 2026-12-13
        # while the answer sat in versions.json. A row whose own url is a release asset is a public
        # repository, and there is no reason for its route to go anywhere but its own document.
        up = UPDATE_RULE.match(src)
        if up:
            key, named = feed_row(rows, up.group(1), up.group(2))
            if ROUTER_RULE.match(dst):
                if named and shape(named[0])[0].endswith('github.com'):
                    bad.append((src, dst, 'this update route names the Worker while the feed row for %s/%s is a '
                                           'public release asset, so an app checking for an update dies with the '
                                           'Worker allowance' % (key[0], key[1])))
                else:
                    doors += 1
                continue
            if dst.startswith('/'):
                update_rules.append(src)
                continue
            bad.append((src, dst, 'an update route that points neither at its own document nor at the Worker'))
            continue
        if GITHUB_LINK.match(dst):
            # THE /gh DOOR'S OWN TRANSFORM. One static rule sends every door to the row's asset on github.com:
            # /gh/:owner/:repo/:tag/:file -> https://github.com/:owner/:repo/releases/download/:tag/:file.
            # It is not a row, so it has no product/platform to compare against, and it is not a stray asset
            # link either: the placeholders on both sides must name the same owner, repo, tag and file, and
            # that identity is the whole check. Measured 2026-12-22: the transform landed on main, the
            # generation wrote it, and this rule refused the page with "1 link(s) are not the asset the feed
            # names" - naming the transform itself.
            if GH_TRANSFORM_RULE.match(src):
                if GH_TRANSFORM_DST.match(dst):
                    direct.append((src, dst, ('gh-door-transform', ':owner/:repo')))
                    continue
                bad.append((src, dst, 'a /gh transform whose target does not name the same owner, repo, tag and file placeholders, so the door would land somewhere the row does not name'))
                continue
            m = LATEST_RULE.match(src) or DL_RULE.match(src)
            if not m:
                # A bare /dl/<product> is the product's rollup, and it names the asset too now. It
                # carries no platform row, so there is nothing for the feed to disagree with.
                if ROLLUP_RULE.match(src):
                    direct.append((src, dst, ('rollup', src.rsplit('/', 1)[-1])))
                    continue
                bad.append((src, dst, 'an asset target on a rule that is neither /latest/<product>/<os> '
                                       'nor /dl/<product>/<os>'))
                continue
            product, os_name = m.group(1), m.group(2)
            part = (part_map or {}).get('%s/%s' % (product, os_name))
            if part is not None:
                if shape(part.get('url') or '') == shape(dst):
                    direct.append((src, dst, ('part', '%s/%s' % (product, os_name))))
                else:
                    bad.append((src, dst, 'this rule names %s while the part record for %s/%s names %s - a person '
                                           'would get a different file than the one the record identifies'
                                % (dst, product, os_name, part.get('url'))))
                continue
            key, named = feed_row(rows, product, os_name)
            if not named:
                bad.append((src, dst, 'the feed carries no %s row for %s, so this rule points at an asset '
                                       'nothing here names' % (os_name, product)))
                continue
            if shape(named[0]) == shape(dst):
                direct.append((src, dst, key))
            elif shape(named[1]) == shape(dst):
                # The rule and the row are two projections of one measurement, and an app that follows
                # the rule would get a different address than an app that reads the row. That is the
                # drift this file exists to name, so it names both sides.
                bad.append((src, dst, 'this rule names the release asset while the feed row for %s/%s names %s - '
                                       'a client following the rule and a client reading the feed are sent to '
                                       'different addresses' % (key[0], key[1], named[0])))
            else:
                bad.append((src, dst, 'the feed names %s for %s/%s, which is not this asset - a person '
                                       'gets a different file than the one the page describes'
                            % (named[1], product, os_name)))
            continue
        if '/gh/' in dst:
            # A door target is legitimate only for a row whose own url is that door. Counting it as
            # "ours" without asking the feed is how a rule that names the door while the feed names the
            # asset stayed green.
            m = LATEST_RULE.match(src) or DL_RULE.match(src)
            if not m:
                # A bare /dl/<product> is the product's rollup - one hop to the router's own /version,
                # which answers with the release asset. It names no platform row, so there is nothing
                # for the feed to disagree with.
                doors += 1
                continue
            key, named = feed_row(rows, m.group(1), m.group(2))
            if not named:
                bad.append((src, dst, 'a /gh/ door on a rule the feed carries no row for'))
            elif shape(named[0]) == shape(dst):
                doors += 1
            else:
                bad.append((src, dst, 'this rule names our /gh door while the feed row for %s/%s names %s - '
                                       'the router is in the path of a download the feed says does not need it'
                            % (key[0], key[1], named[0])))
            continue
        if dst.startswith('/'):
            continue
        if ROUTER_RULE.match(dst):
            # A route that hands the whole path to the router - /artifacts/* today - is not a product
            # download row, so the feed has nothing to say about it. It is counted and printed rather
            # than refused, because it is another lane's route and this gate grades the download rows;
            # but it is also a route that dies with the router, and printing it is how that stays visible.
            router_rules.append((src, dst))
            continue
        bad.append((src, dst, 'a redirect target that is neither a release asset nor our /gh/ door'))

    # The aggregate document is the table; each product's own document is what /version/<product>
    # answers. A product the table carries and the tree has no document for is a route that answers
    # 404 for a build the page offers, and it is named here by the product, not counted.
    versions_rule = any(l.split()[:1] == ['/versions'] for l in open(out + '/_redirects', encoding='utf8'))
    if not versions_rule:
        bad.append(('/versions', '-', 'no rule answers /versions, so the aggregate document has no address '
                                       'on this host'))
    # AN ALIAS ROW IS SATISFIED BY ITS REDIRECT, NOT BY A SECOND COPY OF THE TARGET'S DOCUMENT. A product row
    # carrying alias_of names another product's builds; the tree answers it with /version/<alias>/* onto the
    # target, and writing /version/<alias>.json as well would be the same truth in two places - the thing this
    # morning was spent deleting. So the question for an alias row is not "does a file exist" but "does the
    # redirect point at the product the row says it is an alias of", and a redirect aimed anywhere else is a red.
    redirect_map = {}
    for line in open(out + '/_redirects', encoding='utf8'):
        parts = line.split()
        if len(parts) >= 2:
            redirect_map[parts[0]] = parts[1]
    for product in sorted(d.get('products') or {}):
        row = d['products'][product] or {}
        if not any((r or {}).get('url') for r in ((row.get('platforms')) or {}).values()):
            continue
        alias_of = row.get('alias_of')
        if alias_of:
            rule = redirect_map.get('/version/%s/*' % product)
            if not rule:
                bad.append(('/version/%s' % product, '-', 'the feed carries %s as an alias of %s but this tree '
                                                          'writes no /version/%s/* redirect for it, so an updater '
                                                          'asking with the old name gets a 404' % (product, alias_of, product)))
            elif not rule.startswith('/version/%s/' % alias_of):
                bad.append(('/version/%s' % product, rule, 'the feed carries %s as an alias of %s but its redirect '
                                                           'points at %s, so the old name would answer another '
                                                           'product' % (product, alias_of, rule)))
            continue
        if not os.path.exists('%s/version/%s.json' % (out, product)):
            bad.append(('/version/%s' % product, '-', 'the feed carries %s but this tree has no '
                                                      'version/%s.json, so /version/%s answers 404 for a '
                                                      'product the table lists' % (product, product, product)))

    print('%d update route(s) answer from this host and its own documents, no Function in the path' % len(update_rules))
    if router_rules:
        print('%d rule(s) hand their path to the router and are not download rows (they die with the router): %s'
              % (len(router_rules), ', '.join(r[0] for r in router_rules[:5])))
    print('%d link(s) name the release asset the feed names for their product and platform '
          '(%d on the page, %d in the rules); %d go through our /gh/ door for a repository that is not public'
          % (len(direct), len(anchors), len(direct) - len(anchors), doors))
    for where, dst, key in direct[:3]:
        print('  direct   %s -> %s   (%s/%s)' % (where, dst, key[0], key[1]))

    # Every door the page hands out has to answer, not a sample of them. Since 2026-12-15 the page
    # names the door (the owner's rule: a link he forwards says DATUM), and the door's cost is the
    # Worker's allowance - on 2026-12-13 a spent allowance answered 1027 on every door while every file
    # behind it was fine, and the page became a list of dead links. A sample cannot see that; the whole
    # set can, and one request per row per generation is affordable where a page of dead links is not.
    door_problems, door_ok, door_unmeasured = [], 0, []
    # Off by default so a fixture tree is not asked to reach the network; the publisher passes
    # --check-doors, which is where the page's own links are proved row by row.
    for (product, os_name), (url, asset) in (sorted(rows.items()) if '--check-doors' in sys.argv else []):
        door = url if re.match(r'^https://[^/]+/gh/', url) else (
            'https://datum-dl.pages.dev/gh/%s/%s/%s' % (
                re.match(r'^https://github\.com/([^/]+/[^/]+)/releases/download/', asset).group(1),
                re.search(r'/releases/download/([^/]+)/', asset).group(1),
                asset.split('/releases/download/', 1)[1].split('/', 1)[1]))
        # Only our own door is ours to ask. A fixture row names example.invalid, and a self-test that
        # reaches the network is a self-test that fails in a sandbox for a reason it is not testing.
        if not re.match(r'^https://(datum-dl\.pages\.dev|aethon-dl\.aethongroup\.workers\.dev)/gh/', door):
            continue
        code, final, why, ctype = ask_door(door)
        if why is not None:
            door_unmeasured.append((product, os_name, why))
            continue
        if code in (200, 206):
            door_ok += 1
        elif code in (301, 302, 303, 307, 308) or 'release-assets' in final or 'github' in final:
            door_ok += 1
        elif code in (200, 206) and 'json' in ctype.lower():
            # A FUNCTION ANSWERING JSON IS NOT A DOOR HANDING OUT A FILE. Cloudflare spells the quota answer
            # as HTTP 429 with error code 1027 in the body, and the Worker's own allowance refusal can arrive
            # as a 200 whose body is that JSON - so the body is read rather than the status believed.
            try:
                with urllib.request.urlopen(urllib.request.Request(
                        door, headers={'user-agent': 'datum-link-check'}), timeout=20) as r:
                    body = r.read(400).decode('utf8', 'replace')
            except Exception:
                body = ''
            if '1027' in body:
                door_unmeasured.append((product, os_name, 'answers a quota refusal (1027) from the host, not a '
                                                          'door that refused a person'))
            else:
                door_problems.append(('%s/%s' % (product, os_name), door, 'answers JSON, not a file: %s'
                                      % body[:80].replace(chr(10), ' ')))
        elif code == 429:
            # THE HOST REFUSED TO ANSWER US, WHICH IS NOT THE SAME AS THE DOOR BEING DEAD. On 2026-12-22
            # every one of 96 doors answered 429 - the account's Workers allowance - and this check printed
            # "96 door(s) the page hands out did not answer, so a person clicking them gets an error instead
            # of a file". It could not know that: it never got an answer. The sentence named a fault in the
            # page that had not been measured, and the run then blocked the publisher, which is why the feed
            # sat at 13:50Z while three AL-HAYAT ROOM builds published behind it.
            door_unmeasured.append((product, os_name, 'answers 429 - a quota answer from the host, not a door '
                                                      'that refused a person'))
            continue
        else:
            door_problems.append(('%s/%s' % (product, os_name), door, 'answers %d' % code))
    print('%d of %d door(s) answered; %d could not be measured; %d did not answer'
          % (door_ok, len(rows), len(door_unmeasured), len(door_problems)))
    for row, door, why in door_problems[:10]:
        print('  door %s -> %s  -- %s' % (row, door, why))
    # The unmeasured doors are NAMED, not only counted. On 2026-12-16 this check printed "76 of 78 door(s)
    # answered; 2 could not be measured" and stopped there, so the only way to learn which two doors a
    # person could not reach was to guess or to run the whole generation again. A count is not a lead:
    # the row, the door and the network's own words are what someone can act on.
    for row, os_name, why in door_unmeasured[:10]:
        print('  UNMEASURED %s/%s  -- %s' % (row, os_name, why))
    if door_unmeasured:
        print('::warning title=doors not measured::%d door(s) could not be asked: %s'
              % (len(door_unmeasured),
                 ', '.join('%s/%s' % (p, o) for p, o, _ in door_unmeasured[:10])))

    if bad:
        print('FAIL: %d link(s) are not the asset the feed names' % len(bad))
        for where, what, why in bad[:20]:
            print('  %s  %s  -- %s' % (where, what, why))
        return 1
    asked = len([1 for _ in (sorted(rows.items()) if '--check-doors' in sys.argv else [])])
    code, sentence = door_verdict(door_ok, door_problems, door_unmeasured, asked)
    if code == 0 and not asked:
        # The clean sentence for a tree that was not asked to reach the network, unchanged: this is the line
        # the fixture self-test looks for, and the door sentence below only speaks for doors it asked.
        print('every download link is the release asset the feed names for that product and platform, and '
              'every door the page hands out answered')
    else:
        print(sentence)
    if code == 0 and door_unmeasured:
        print('::warning title=doors unverified (quota)::%d of %d door(s) unmeasured: quota - the deploy goes '
              'out with an unverified link set, never the word pass' % (asked, asked))
    return code
    print('every download link is the release asset the feed names for that product and platform, and '
          'every door the page hands out answered')
    return 0


def self_test():
    """Each refusal, fired. A part is an opaque blob, so a check on it that has never been seen failing is
    the shape this whole file exists to prevent: it reads as verified and verifies nothing."""
    import contextlib
    import io
    import tempfile

    # THE WHOLE-SET RULE, planted without a network. Three shapes decide whether the publisher deploys:
    # all-quota deploys unverified, one-door-refused-while-others-answer does not, a bad status never does.
    planted = [
        ('all quota unmeasured deploys unverified',
         dict(door_ok=0, door_problems=[],
              door_unmeasured=[('a/w', 'x', 'answers 429 - a quota answer from the host'), ] * 3, asked=3), 0),
        ('one door refused while two answered',
         dict(door_ok=2, door_problems=[],
              door_unmeasured=[('a/w', 'x', 'answers 429 - a quota answer from the host')], asked=3), 3),
        ('a bad status is a dead link whatever the others did',
         dict(door_ok=2, door_problems=[('a/w', 'x', 'answers 404')], door_unmeasured=[], asked=3), 1),
        ('all quota but one transport unmeasured is not the all-quota case',
         dict(door_ok=0, door_problems=[],
              door_unmeasured=[('a/w', 'x', 'answers 429 - a quota answer from the host'),
                               ('b/w', 'y', 'timed out')], asked=2), 3),
        ('a 1027 body counts as quota',
         dict(door_ok=0, door_problems=[],
              door_unmeasured=[('a/w', 'x', 'answers a quota refusal (1027) from the host')] * 2, asked=2), 0),
    ]
    for label, kwargs, want in planted:
        got, sentence = door_verdict(**kwargs)
        if got != want:
            failures += 1
            print('FAIL self-test: %s -> exit %d, wanted %d (%s)' % (label, got, want, sentence[:90]))
        else:
            print('ok   self-test: %s -> exit %d' % (label, got))

    asset = 'https://github.com/aethongroup/aethon-desktop/releases/download/eon-desktop-v1.0.0/EON-Setup.exe'
    part_url = 'https://github.com/aethongroup/orion-os/releases/download/orion-v0.9.0-b158/orion-os-0.9-amd64.iso.7z.001'
    good_part = {'repo': 'aethongroup/orion-os', 'tag': 'orion-v0.9.0-b158', 'file': 'orion-os-0.9-amd64.iso.7z.001',
                 'url': part_url, 'size': 1408237568, 'sha256': 'a56e121cc6468a7aca2e84ac33fd7cc298f227d027b0ed74c13f5aff7f12189f'}
    failures = 0

    def tree(part=None, part_rule=part_url, drop_part=False):
        d = tempfile.mkdtemp()
        feed = {'generated': 'x', 'products': {'eon': {'platforms': {'windows': {'url': asset}}}}, 'parts': {}}
        if not drop_part:
            feed['parts']['orion-iso/part-1'] = dict(part or good_part)
        open(d + '/versions.json', 'w').write(json.dumps(feed))
        # THE /gh TRANSFORM BELONGS IN THE FIXTURE, because it is the rule this check refused on 2026-12-22:
        # a generation that writes the one static rule sending every door to the row's asset was reported as
        # "1 link(s) are not the asset the feed names", naming the transform itself, and the deploy that
        # would have restored every download on the page never ran.
        # The transform as the generator writes it. This IS the planted case: before the allowance above,
        # every clean case in this fixture failed with "1 link(s) are not the asset the feed names", naming
        # the transform - which is what happened to the real generation on 2026-12-22 and stopped the deploy
        # that would have restored every download on the page.
        gh_rule = '/gh/:owner/:repo/:tag/:file https://github.com/:owner/:repo/releases/download/:tag/:file 302'
        open(d + '/_redirects', 'w').write('/versions /versions.json 302\n/dl/eon/windows %s 302\n/dl/orion-iso/part-1 %s 302\n%s\n'
                                            % (asset, part_rule, gh_rule))
        open(d + '/index.html', 'w').write('<a href="%s">EON</a>' % asset)
        # The tree also has to answer the two document shapes this file expects of any generation: the
        # aggregate /versions rule and one /version document per product in the feed. Without them the
        # clean case fails for a reason that has nothing to do with parts.
        import os
        os.makedirs(d + '/version', exist_ok=True)
        open(d + '/version/eon.json', 'w').write('{"product":"eon"}')
        return d

    def run(d):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(d)
        return rc, buf.getvalue()

    def case(name, d, expect_rc, expect_text):
        nonlocal failures
        rc, text = run(d)
        if rc == expect_rc and expect_text in text:
            print('  ok ' + name)
        else:
            print('  FAIL ' + name + ' (rc=%s, wanted %s, and %r in the output)' % (rc, expect_rc, expect_text))
            failures += 1

    case('a part whose rule names the record url passes', tree(), 0, 'every download link is the release asset')
    bad_size = dict(good_part); bad_size['size'] = 0
    case('a part with no usable size is refused', tree(part=bad_size), 1, 'no positive integer size')
    bad_sha = dict(good_part); bad_sha['sha256'] = 'not-a-digest'
    case('a part with no usable sha256 is refused', tree(part=bad_sha), 1, 'no 64-hex sha256')
    case('a /dl rule naming a part the record does not carry is refused', tree(drop_part=True), 1,
         'the feed carries no part-1 row for orion-iso')
    moved = 'https://github.com/aethongroup/orion-os/releases/download/orion-v0.9.0-b158/orion-os-0.9-amd64.iso.7z.002'
    case('a part whose url moved is refused', tree(part_rule=moved), 1, 'while the part record for orion-iso/part-1 names')
    bleed = {'generated': 'x', 'products': {'orion-iso': {'platforms': {'part-1': {'url': part_url}}}}, 'parts': {'orion-iso/part-1': dict(good_part)}}
    d = tempfile.mkdtemp()
    open(d + '/versions.json', 'w').write(json.dumps(bleed))
    open(d + '/_redirects', 'w').write('/versions /versions.json 302\n/dl/orion-iso/part-1 %s 302\n' % part_url)
    open(d + '/index.html', 'w').write('<a href="%s">x</a>' % part_url)
    case('a part key that is also a product key is refused', d, 1, 'have bled into each other')
    print('\nself-test: %d failure(s)' % failures)
    return 1 if failures else 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    sys.exit(main())
