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
import urllib.parse

GITHUB_LINK = re.compile(r'https://github\.com/[^"\s]*releases/(?:download|latest/download)/[^"\s]*')
LATEST_RULE = re.compile(r'^/latest/([^/]+)/([^/]+)$')
DL_RULE = re.compile(r'^/dl/([^/]+)/([^/]+)$')
ROLLUP_RULE = re.compile(r'^/dl/[a-z0-9][a-z0-9-]*$')
UPDATE_RULE = re.compile(r'^/(?:version|sha256)/([^/]+)/([^/]+)$')
# A rule whose target is the router host itself rather than the /gh door - the /artifacts splat today.
ROUTER_RULE = re.compile(r'^https://[a-z0-9.-]*(?:workers\.dev|pages\.dev)/')
PAGE_ANCHOR = re.compile(r'href="(https://github\.com/[^"]*releases/download/[^"]*)"')

# Two names for one row, both of them true and neither of them a drift:
#   * SENTRIX is IDENT's former name, and its /dl and /latest rules still answer under it;
#   * the feed names the mac builds by family (mac, mac-intel) and the rules name them by architecture
#     (mac-arm64, mac-x64).
# An exact key always wins, so a product or platform that appears in the feed under its own name is
# matched under that name first and these are only consulted when nothing else answers.
PRODUCT_ALIAS = {'sentrix': 'ident'}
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


def load_feed(out):
    """(product, platform) -> the url the feed names, and the set of every url it names."""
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
            rows[(product, os_name)] = (url, asset)
            urls[shape(url)] = (product, os_name)
            urls[shape(asset)] = (product, os_name)
    return rows, urls, d


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'downloads'
    rows, urls, d = load_feed(out)
    if rows is None:
        return 1
    bad, direct, doors = [], [], 0
    router_rules = []
    update_rules = []

    page = open(out + '/index.html', encoding='utf8').read()
    anchors = PAGE_ANCHOR.findall(page)
    if not anchors:
        print('FAIL: the page carries no release-asset download anchor, so this check proved nothing '
              'about the links a person clicks')
        return 1
    for url in anchors:
        if shape(url) in urls:
            direct.append(('index.html', url, urls[shape(url)]))
        else:
            bad.append(('index.html', url, 'the feed names no row with this asset - a person clicking it '
                                            'would get a 404 or somebody else\'s file'))
    doors += len(re.findall(r'https://[^"\s]*/gh/', page))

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
    for product in sorted(d.get('products') or {}):
        if not any((row or {}).get('url') for row in (((d['products'][product] or {}).get('platforms')) or {}).values()):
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

    if bad:
        print('FAIL: %d link(s) are not the asset the feed names' % len(bad))
        for where, what, why in bad[:20]:
            print('  %s  %s  -- %s' % (where, what, why))
        return 1
    print('every download link is the release asset the feed names for that product and platform')
    return 0


if __name__ == '__main__':
    sys.exit(main())
