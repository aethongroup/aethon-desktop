#!/usr/bin/env python3
"""page-vs-site.py - is the page this cut fetched the page the site names now?

One question, one implementation. It is called by every desktop leg (linux, windows, mac) from
desktop-release.yml, because it used to be three copies of the step and only the linux copy asked:
windows and mac passed by never asking, and the copy that asked compared a content id with a semver,
so for a product whose shell identity is the page's 12-hex <meta name="build"> it could never pass
(ORION 0.6.9, runs 51615332309 and 51616407684, linux leg, exit 1 on a site that was healthy).

The identity is compared like with like, chosen by the product's shell kind:
  content-id  the page's <meta name="build"> against version.json's build or buildDigest
  anything else (a display stamp)  version.json's webVersion or version must appear inside the page's
              build string - the rule the linux copy carried before this file existed

usage: page-vs-site.py --page work/renderer/index.html --site https://example.pages.dev --kind content-id
       page-vs-site.py --page p.html --site '' --kind content-id          # a product with no site
       page-vs-site.py --page p.html --site https://x --version-json v.json  # the fixture's path

Exit: 0 the page is the page the site names, or the product has no site to compare against;
      1 the page is not that page, or it carries no build id;
      3 nothing could be measured, and the sentence says which read failed.
"""
import argparse
import json
import re
import sys
import urllib.request

META = re.compile(r'<meta name="build" content="([^"]*)"')


def site_document(site, version_json):
    if version_json:
        with open(version_json, encoding='utf-8') as fh:
            return json.load(fh)
    request = urllib.request.Request(
        site.rstrip('/') + '/version.json',
        headers={'cache-control': 'no-cache'},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--page', required=True)
    parser.add_argument('--site', default='')
    parser.add_argument('--kind', default='')
    parser.add_argument('--version-json', default='')
    args = parser.parse_args()

    try:
        with open(args.page, encoding='utf-8', errors='replace') as fh:
            page = fh.read(400000)
    except OSError as exc:
        print(f'COULD-NOT-RUN: {args.page} could not be read ({exc}), so the page this cut fetched was not measured (exit 3).')
        return 3

    found = META.search(page)
    build = found.group(1) if found else ''
    if not build:
        print('FAIL: the fetched page carries no <meta name="build"> - this is not an unreachable site, '
              'it is a page this build cannot identify, so the package could not say which shell it '
              'carries. The page begins:')
        print(page[:400])
        return 1

    if not args.site:
        print('page: this product names no site - its origin is the committed tree recorded in source.txt - '
              'so there is no live page to compare this cut against')
        return 0

    try:
        document = site_document(args.site, args.version_json)
    except Exception as exc:  # noqa: BLE001 - every failure here is one sentence: nothing was measured
        print(f'COULD-NOT-RUN: {args.site}/version.json could not be read ({exc}), so whether the page this '
              'cut fetched is the page the site names now was not measured (exit 3).')
        return 3

    kind = (args.kind or '').strip()
    if kind == 'content-id':
        named = document.get('build') or document.get('buildDigest') or ''
        label = 'build'
        if not named:
            print(f'COULD-NOT-RUN: {args.site}/version.json names no build and no buildDigest, so the page '
                  'this cut fetched cannot be compared with it as a content id (exit 3).')
            return 3
        same = build == named or build == (document.get('buildDigest') or '')
    else:
        named = document.get('webVersion') or document.get('version') or ''
        label = 'version'
        if not named:
            print(f'COULD-NOT-RUN: {args.site}/version.json names no version, so the page this cut fetched '
                  'cannot be compared with it (exit 3).')
            return 3
        same = named in build

    if same:
        print(f'page: the site names {named} ({label}) and the page this cut fetched is {build}')
        return 0

    print(f'FAIL: this cut fetched the page {build} and the site names {named} ({label}) now. A package '
          'carrying the older page shows what the deployment has already replaced; cut again once the '
          'deploy has landed, rather than publishing this one.')
    return 1


if __name__ == '__main__':
    sys.exit(main())
