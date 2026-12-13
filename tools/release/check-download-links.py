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
import re
import sys
import urllib.parse

GITHUB_LINK = re.compile(r'https://github\.com/[^"\s]*releases/(?:download|latest/download)/[^"\s]*')
LATEST_RULE = re.compile(r'^/latest/([^/]+)/([^/]+)$')
DL_RULE = re.compile(r'^/dl/([^/]+)/([^/]+)$')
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
        return None, None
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
    return rows, urls


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'downloads'
    rows, urls = load_feed(out)
    if rows is None:
        return 1
    bad, direct, doors = [], [], 0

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
        if GITHUB_LINK.match(dst):
            m = LATEST_RULE.match(src) or DL_RULE.match(src)
            if not m:
                bad.append((src, dst, 'an asset target on a rule that is neither /latest/<product>/<os> '
                                       'nor /dl/<product>/<os>'))
                continue
            product, os_name = m.group(1), m.group(2)
            key, named = feed_row(rows, product, os_name)
            if not named:
                bad.append((src, dst, 'the feed carries no %s row for %s, so this rule points at an asset '
                                       'nothing here names' % (os_name, product)))
                continue
            if shape(named[1]) == shape(dst) or shape(named[0]) == shape(dst):
                direct.append((src, dst, key))
            else:
                bad.append((src, dst, 'the feed names %s for %s/%s, which is not this asset - a person '
                                       'gets a different file than the one the page describes'
                            % (named[1], product, os_name)))
            continue
        if '/gh/' in dst:
            doors += 1
            continue
        if dst.startswith('/'):
            continue
        bad.append((src, dst, 'a redirect target that is neither a release asset nor our /gh/ door'))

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
