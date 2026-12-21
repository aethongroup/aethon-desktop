#!/usr/bin/env python3
"""Resolve, for every product whose install we claim, the newest published installer per platform.

The sweep's job is to hand each existing proof the facts it needs, and the proofs refuse to guess: the mac
proof wants a tag, an asset and a sha256; the Linux leg wants two published packages and their versions; the
Windows leg wants an installer and its sha256. So the facts are resolved here, once, from the release list,
and every fact that cannot be resolved is a ROW with a reason rather than a product that quietly does not run.

Three statuses per row, and they are not the same:
  dispatch      the facts were resolved; the proof is called with them
  missing       the product declares this platform and the release list carries no such asset - a claim we
                make today that is false today, so it is a failure, not a could-not-measure
  unparsable    the asset exists and a fact the proof needs cannot be read from it (no version in the name,
                no digest) - nobody could look, so it is a could-not-measure and never a pass

Usage:
  gh api --paginate "repos/OWNER/REPO/releases?per_page=100" > /tmp/rels.json
  python3 tools/release/proof-sweep-plan.py --releases /tmp/rels.json --out "$GITHUB_OUTPUT" [--only LUCID] [--platform mac]
  python3 tools/release/proof-sweep-plan.py --self-test
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
FAMILIES = os.path.join(HERE, 'proof-sweep-families.json')
VERSION = re.compile(r'(\d+\.\d+\.\d+)')
# Debian package names are lowercase and may carry dots and pluses; the version between underscores is not part
# of it. Anything that does not look like that (PRISM-Linux-amd64-1.0.147.deb) gets no name, and the Linux leg
# asks dpkg which package it installed instead.
DEB_NAME = re.compile(r'^([a-z0-9][a-z0-9+.-]*)_[0-9][^_]*_[a-z0-9]+\.deb$')


def digest(asset):
    d = asset.get('digest') or ''
    return d.split(':', 1)[1] if d.startswith('sha256:') else ''


def published(raw):
    """Flatten a paginated release list (a list of pages) and drop drafts."""
    if raw and isinstance(raw[0], list):
        raw = [r for page in raw for r in page]
    return [r for r in raw if not r.get('draft')]


def newest_with(releases, prefix, ext):
    c = [r for r in releases if r['tag_name'].startswith(prefix)
         and any(a['name'].endswith(ext) for a in r['assets'])]
    c.sort(key=lambda r: r['created_at'], reverse=True)
    return c


def pick_asset(release, ext, prefer=None):
    assets = [a for a in release['assets'] if a['name'].endswith(ext)]
    if prefer:
        for a in assets:
            if prefer in a['name']:
                return a
    return assets[0] if assets else None


def row(key, product, platform, status, why='', **facts):
    r = {'key': key, 'product': product, 'platform': platform, 'status': status, 'why': why}
    r.update({k: str(v) for k, v in facts.items()})
    return r


def plan(releases, decl, only='', platform=''):
    rows = []
    products = [p for p in decl['products'] if not only or p['label'].lower() == only.lower()]
    known_prefixes = [p['tag_prefix'] for p in decl['products']]
    ignored = decl.get('ignore_tag_prefixes', [])
    for p in products:
        for plat in p['platforms']:
            if platform and plat != platform:
                continue
            key = '%s-%s' % (p['label'].replace(' ', '-'), plat)
            if plat == 'mac':
                c = newest_with(releases, p['tag_prefix'], '.dmg')
                if not c:
                    rows.append(row(key, p['label'], 'mac', 'missing', 'the product declares a macOS build and no published release carries a .dmg'))
                    continue
                rel = c[0]
                # x64 first: macos-15-intel starts, while arm64 macOS runners are capacity-constrained
                # (measured 2026-12-14 and written down in the proof). An arm64-only release still gets a row,
                # on the arm64 runner, and its queue is the price of proving it.
                a = pick_asset(rel, '.dmg', 'x64') or pick_asset(rel, '.dmg', 'x86_64') or pick_asset(rel, '.dmg', 'amd64')
                arch = 'x64'
                if a is None:
                    a = pick_asset(rel, '.dmg', 'arm64')
                    arch = 'arm64'
                if a is None:
                    a = pick_asset(rel, '.dmg')
                    arch = 'arm64' if 'arm64' in a['name'] else 'x64'
                m = VERSION.search(a['name'])
                if not m:
                    rows.append(row(key, p['label'], 'mac', 'unparsable', 'no version in the asset name %s, so the bundle has nothing to be held to' % a['name']))
                    continue
                if not digest(a):
                    rows.append(row(key, p['label'], 'mac', 'unparsable', 'the release publishes no sha256 digest for %s and this plan will not guess a hash' % a['name']))
                    continue
                rows.append(row(key, p['label'], 'mac', 'dispatch', '', tag=rel['tag_name'], asset=a['name'],
                                sha256=digest(a), version=m.group(1), arch=arch,
                                runner='macos-15-intel' if arch == 'x64' else 'macos-15', check='launch'))
            elif plat == 'linux':
                c = newest_with(releases, p['tag_prefix'], '.deb')
                if not c:
                    rows.append(row(key, p['label'], 'linux', 'missing', 'the product declares a Linux build and no published release carries a .deb'))
                    continue
                if len(c) < 2:
                    rows.append(row(key, p['label'], 'linux', 'unparsable', 'only one published .deb, so there is no older build to update from'))
                    continue
                to, frm = c[0], c[1]
                a_to, a_from = pick_asset(to, '.deb'), pick_asset(frm, '.deb')
                m_to = VERSION.search(a_to['name'])
                m_from = VERSION.search(a_from['name'])
                if not (m_to and m_from):
                    rows.append(row(key, p['label'], 'linux', 'unparsable', 'no version in the package name (%s / %s), so the row has nothing to hold the update to' % (a_from['name'], a_to['name'])))
                    continue
                if not (digest(a_from) and digest(a_to)):
                    rows.append(row(key, p['label'], 'linux', 'unparsable', 'the release publishes no sha256 digest for one of the two packages and this plan will not guess a hash'))
                    continue
                mname = DEB_NAME.match(a_from['name'])
                rows.append(row(key, p['label'], 'linux', 'dispatch', '',
                                from_url=a_from['browser_download_url'], from_sha256=digest(a_from),
                                from_version=m_from.group(1), to_version=m_to.group(1),
                                package=mname.group(1) if mname else '', binary=''))
            elif plat == 'windows':
                c = newest_with(releases, p['tag_prefix'], '.exe')
                if not c:
                    rows.append(row(key, p['label'], 'windows', 'missing', 'the product declares a Windows build and no published release carries an .exe'))
                    continue
                a = pick_asset(c[0], '.exe')
                if not digest(a):
                    rows.append(row(key, p['label'], 'windows', 'unparsable', 'the release publishes no sha256 digest for %s and this plan will not guess a hash' % a['name']))
                    continue
                rows.append(row(key, p['label'], 'windows', 'dispatch', '', asset_url=a['browser_download_url'],
                                asset_sha256=digest(a)))
    # An installer nobody declares is the hole this list exists to close: a new product's desktop builds would
    # otherwise publish unproven, and no row would ever say so.
    undeclared = {}
    for r in releases:
        for ext, plat in (('.dmg', 'mac'), ('.deb', 'linux'), ('.exe', 'windows')):
            if any(a['name'].endswith(ext) for a in r['assets']) \
                    and not any(r['tag_name'].startswith(p) for p in known_prefixes) \
                    and not any(r['tag_name'].startswith(i) for i in ignored):
                fam = re.split(r'-v[0-9]', r['tag_name'])[0]
                u = undeclared.setdefault((fam, plat), {'newest': r['tag_name'], 'ext': ext, 'count': 0})
                u['count'] += 1
                if r['created_at'] > u.get('at', ''):
                    u.update(newest=r['tag_name'], at=r['created_at'], ext=ext)
                break
    for (fam, plat), u in sorted(undeclared.items()):
        rows.append(row('undeclared-%s-%s' % (fam, plat), fam, plat, 'missing',
                        'this product publishes %d %s release(s), newest %s, and no product in tools/release/proof-sweep-families.json declares that tag prefix - so nobody proves its install' % (u['count'], u['ext'], u['newest'])))
    android = [d for d in decl.get('android', []) if not only or d['label'].lower() == only.lower()]
    if not platform or platform == 'android':
        for d in android:
            rows.append(row('%s-android' % d['label'].replace(' ', '-'), d['label'], 'android', 'dispatch', '',
                            **{k: v for k, v in d.items() if not k.startswith('_') and k != 'label'}))
    return rows


def split(rows, plat):
    return [r for r in rows if r['platform'] == plat and r['status'] == 'dispatch']


def main():
    args = sys.argv[1:]
    if '--self-test' in args:
        return selftest()
    def opt(name, default=''):
        return args[args.index(name) + 1] if name in args else default
    if '--render' in args:
        # Render the plan table from rows this run already resolved, so the workflow carries no inline script.
        rows = json.load(open(opt('--render')))
        with open(opt('--markdown'), 'w') as fh:
            fh.write('### Proof sweep - the rows this run resolved\n\n')
            fh.write('| product | platform | resolved as | why |\n| --- | --- | --- | --- |\n')
            for r in rows:
                fh.write('| %s | %s | %s | %s |\n' % (r['product'], r['platform'], r['status'], r['why'] or 'the proof is called with these facts'))
            fh.write('\n%d row(s) resolved\n' % len(rows))
        return 0
    decl = json.load(open(FAMILIES))
    rels = published(json.load(open(opt('--releases'))))
    rows = plan(rels, decl, opt('--only'), opt('--platform'))
    out = opt('--out')
    if out:
        with open(out, 'a') as fh:
            for plat in ('mac', 'linux', 'windows', 'android'):
                fh.write('%s=%s\n' % (plat, json.dumps(split(rows, plat))))
            fh.write('rows=%s\n' % json.dumps(rows))
    elif opt('--markdown'):
        with open(opt('--markdown'), 'w') as fh:
            fh.write('### Proof sweep - the rows this run resolved\n\n')
            fh.write('| product | platform | resolved as | why |\n| --- | --- | --- | --- |\n')
            for r in rows:
                fh.write('| %s | %s | %s | %s |\n' % (r['product'], r['platform'], r['status'], r['why'] or 'the proof is called with these facts'))
            fh.write('\n%d row(s) resolved\n' % len(rows))
    else:
        print(json.dumps(rows, indent=1))
    d = [r for r in rows if r['status'] == 'dispatch']
    print('%d row(s): %d dispatch, %d missing, %d unparsable' % (
        len(rows), len(d), len([r for r in rows if r['status'] == 'missing']),
        len([r for r in rows if r['status'] == 'unparsable'])))
    return 0


def selftest():
    def rel(tag, when, names):
        return {'tag_name': tag, 'created_at': when, 'draft': False,
                'assets': [{'name': n, 'browser_download_url': 'https://example.invalid/' + n,
                            'digest': 'sha256:' + ('a' * 64)} for n in names]}
    decl = {'products': [{'label': 'AAA', 'tag_prefix': 'aaa-', 'platforms': ['mac', 'linux', 'windows']},
                         {'label': 'BBB', 'tag_prefix': 'bbb-', 'platforms': ['mac']}],
            'android': []}
    rels = [
        rel('aaa-desktop-v1.2.3', '2026-12-01T00:00:00Z', ['AAA-1.2.3-x64.dmg', 'AAA-1.2.3-arm64.dmg', 'aaa_1.2.3_amd64.deb', 'AAA-Setup-1.2.3.exe']),
        rel('aaa-desktop-v1.2.4', '2026-12-02T00:00:00Z', ['AAA-1.2.4-x64.dmg', 'AAA-1.2.4-arm64.dmg', 'aaa_1.2.4_amd64.deb', 'AAA-Setup-1.2.4.exe']),
        rel('bbb-v9.9.9', '2026-12-03T00:00:00Z', ['BBB-unversioned.dmg']),
    ]
    rows = plan(rels, decl)
    by = {r['key']: r for r in rows}
    fails = []
    CASES = [0]
    def want(cond, msg):
        CASES[0] += 1
        print(('PASS self-test: ' if cond else 'SELF-TEST FAIL: ') + msg)
        if not cond:
            fails.append(msg)
    want(by['AAA-mac']['status'] == 'dispatch', 'a declared dmg with a version and a digest is dispatched')
    want(by['AAA-mac']['asset'] == 'AAA-1.2.4-x64.dmg', 'the newest release wins, and x64 is preferred (macos-15-intel starts)')
    want(by['AAA-mac']['version'] == '1.2.4' and by['AAA-mac']['tag'] == 'aaa-desktop-v1.2.4', 'tag and version are read from the release and the asset name')
    want(by['AAA-linux']['from_version'] == '1.2.3' and by['AAA-linux']['to_version'] == '1.2.4', 'the Linux pair is the newest two published packages')
    want(by['AAA-linux']['package'] == 'aaa', 'the dpkg name is read out of the package file name when it has one')
    want(by['AAA-windows']['asset_url'].endswith('AAA-Setup-1.2.4.exe'), 'the Windows row points at the newest installer')
    want(by['BBB-mac']['status'] == 'unparsable', 'an asset with no version in its name is could-not-measure, never a pass')
    want('no version' in by['BBB-mac']['why'], 'and it says why')
    rows2 = plan(rels + [rel('ccc-v1.0.0', '2026-12-04T00:00:00Z', ['CCC-1.0.0-x64.dmg'])], decl)
    undeclared = [r for r in rows2 if r['key'].startswith('undeclared-')]
    want(len(undeclared) == 1 and 'nobody proves it' in undeclared[0]['why'], 'an installer for a product nobody declared is a row, not a silence')
    rows3 = plan([r for r in rels if '1.2.4' not in r['tag_name']], decl)
    b3 = {r['key']: r for r in rows3}
    want(b3['AAA-linux']['status'] == 'unparsable' and 'no older build' in b3['AAA-linux']['why'], 'one published package is not a pair')
    rows4 = plan([rel('aaa-desktop-v1.2.4', '2026-12-02T00:00:00Z', ['AAA-1.2.4-x64.dmg'])], decl)
    b4 = {r['key']: r for r in rows4}
    want(b4['AAA-linux']['status'] == 'missing' and 'declares a Linux build' in b4['AAA-linux']['why'], 'a declared platform with no asset is a failure with a reason')
    noDigest = [rel('aaa-desktop-v1.2.4', '2026-12-02T00:00:00Z', ['AAA-1.2.4-x64.dmg', 'aaa_1.2.4_amd64.deb', 'aaa_1.2.3_amd64.deb', 'AAA-Setup-1.2.4.exe'])]
    for r in noDigest[0]['assets']:
        r['digest'] = None
    b5 = {r['key']: r for r in plan(noDigest, decl)}
    want(b5['AAA-mac']['status'] == 'unparsable' and 'no sha256' in b5['AAA-mac']['why'], 'a release with no digest is could-not-measure, because the proof refuses unverified bytes')
    if fails:
        print('SELF-TEST FAIL: %d case(s)' % len(fails))
        return 1
    # COUNTED, NOT TYPED: the suite grows, and a literal here is a number nobody recomputes.
    print('selftest passed: %d cases, none of them needing the network' % (CASES[0]))
    return 0


if __name__ == '__main__':
    sys.exit(main())
