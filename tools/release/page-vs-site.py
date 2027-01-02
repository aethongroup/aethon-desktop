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
import os
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import product_identity as identity  # noqa: E402 - one place decides what a product's page is named by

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
    parser.add_argument('--stamp-expected', default='',
                        help='the stamp this cut pinned (the fetcher\'s PINNED_STAMP). When set, the page\'s '
                             'own <meta name="build"> is compared to it and version.json is not read at all: '
                             'on a host whose version.json belongs to another surface, that document cannot '
                             'say what page is served.')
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

    expected = (args.stamp_expected or '').strip()
    if expected:
        # THE PIN IS THE AUTHORITY HERE, NOT THE HOST'S version.json. A host can serve the page this cut
        # pinned and still answer version.json with another surface's document - alhayat-789.pages.dev
        # answers its Android updater's (versionCode, versionName, pageStamp, no version), so the old
        # comparison refused every leg of the 2.6.27 cut with "names no version". The two facts are
        # different and both matter: the pin proves the bytes are the ones that were tested, and this
        # proves the page still says what it said when it was tested. A page that has lost its own stamp
        # is refused above, by name, and is not the same thing as a page that never had one.
        if build == expected:
            print(f'page: the page this cut fetched is {build}, which is the stamp this cut pinned ({expected})')
            return 0
        print(f'FAIL: this cut pinned {expected} and fetched a page that says {build}. The page moved under '
              'the pin - either the pin is stale for the tree being cut, or the host is serving a page this '
              'cut did not test. Neither is a package to publish.')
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
        label, named = identity.content_id(document)
        named = named or ''
        if not named:
            print(f'COULD-NOT-RUN: {args.site}/version.json names no build and no buildDigest, so the page '
                  'this cut fetched cannot be compared with it as a content id (exit 3).')
            return 3
        same = build == named or build == (document.get('buildDigest') or '')
    else:
        # THE NAME OF THE PAGE, IN THE ORDER version.json CAN CARRY IT. webVersion is the field a product adds when
        # its page identity is a display stamp; NUR's document carries none and names its page in `stamp`
        # (nur-web-v324) beside the app's own `version` (1.0.24). Falling straight through to `version` compared the
        # app's number against the page's stamp, so the desktop legs of nur-desktop run 53279081228 failed three
        # times on a page that was exactly the one the site served: "this cut fetched the page nur-web-v324 and the
        # site names 1.0.24 (version) now". `stamp` is the page's own name and belongs before `version`, which is
        # the app's; comparing stamp against the page stamp is the comparison this check exists to make.
        label, named = identity.page_name(document)
        if not named:
            print(f'COULD-NOT-RUN: {args.site}/version.json names no version, so the page this cut fetched '
                  'cannot be compared with it (exit 3).')
            return 3
        same = named in build
        # A COMPARISON THAT CANNOT PASS IS NOT A FAILURE, IT IS AN UNMEASURED THING. When the document declares
        # neither webVersion nor stamp, the only name left is the app's own version, and for a product whose page is
        # identified by a stamp that comparison can never pass - it is a type mismatch dressed as a stale page.
        # Measured 2027-01-02: NUR's legs read "this cut fetched the page nur-web-v324 and the site names 1.0.24
        # (version) now" three times and the page was exactly the one the site served. A permanent red is the same
        # defect as a permanent green, because nobody reads either. Products whose page build really is their
        # version (maktab-library names dd2d8591bdaf in both) pass the comparison above and never reach this.
        # THE MODULE SAID WHICH FIELD NAMED THE PAGE. If the only name the document carries is the app's version,
        # the comparison cannot be trusted to mean "this page is not the served one" - a display-stamp product
        # whose document declares no page name is a document that must name its page. Asking the module rather
        # than repeating a list of fields here is what stops this check and the module drifting apart.
        if not same and label == 'version':
            print(f'COULD-NOT-RUN: this product is identified by its page stamp and {args.site}/version.json '
                  f'declares none (no webVersion, no stamp); the only name it carries is the app version {named}, '
                  f'which does not appear in the page build {build}, so whether this page is the one the site serves '
                  'was not measured (exit 3). The document must name its page.')
            return 3

    if same:
        print(f'page: the site names {named} ({label}) and the page this cut fetched is {build}')
        return 0

    print(f'FAIL: this cut fetched the page {build} and the site names {named} ({label}) now. A package '
          'carrying the older page shows what the deployment has already replaced; cut again once the '
          'deploy has landed, rather than publishing this one.')
    return 1


if __name__ == '__main__':
    sys.exit(main())
