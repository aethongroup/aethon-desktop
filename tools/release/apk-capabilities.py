#!/usr/bin/env python3
"""Assert what an installed Android package says it is, and what it says it can do.

The package carries assets/build-identity.json, written by the build at build time. This reads that file out of the
APK and holds it against the bytes that are actually in the APK:

  * the payload sha256 and payloadBytes in the record equal the sha256 and size of assets/app.html inside the package
  * versionName and versionCode equal the page's own stamp (alhayat-web-<major>.<minor>.<patch>)
  * the capability list is present and internally consistent, and every capability it declares holds in the payload

Why: on 2026-12-16 a gate grepped the payload for '#k=' and then for 'm-cancel-link' and failed a correct build both
times, because neither word was in the artifact. A build that declares what it can do can be checked; a build that is
grepped for words can only be checked against whoever wrote the grep.

A package that predates the capability list is neither passed nor failed on that count: its identity fields are still
asserted, and the contract is reported absent with the reason. Pass --require-capabilities once every build emits one.
"""
import argparse
import hashlib
import json
import re
import sys
import zipfile

IDENT = 'assets/build-identity.json'
PAGE = 'assets/app.html'


def read(apk):
    with zipfile.ZipFile(apk) as z:
        names = z.namelist()
        if IDENT not in names:
            sys.exit('FAIL: %s carries no %s, so the package cannot say what it is' % (apk, IDENT))
        ident = json.loads(z.read(IDENT).decode('utf-8'))
        if PAGE not in names:
            sys.exit('FAIL: %s carries no %s, so there is no payload to hold the record against' % (apk, PAGE))
        page = z.read(PAGE)
    return ident, page


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--apk', required=True)
    ap.add_argument('--require-capabilities', action='store_true')
    args = ap.parse_args(argv)

    ident, page = read(args.apk)
    text = page.decode('utf-8', 'replace')
    bad = []

    print('identity: %s' % json.dumps({k: ident.get(k) for k in
          ('product', 'versionName', 'versionCode', 'pageStamp', 'commit', 'runId', 'builtAt')}, sort_keys=True))

    want = ident.get('payload')
    got = hashlib.sha256(page).hexdigest()
    if want != got:
        bad.append('the record says the payload is sha256 %s and the package holds %s' % (want, got))
    else:
        print('PASS: payload sha256 %s matches the record' % got)
    if ident.get('payloadBytes') != len(page):
        bad.append('the record says the payload is %s bytes and the package holds %d' % (ident.get('payloadBytes'), len(page)))
    else:
        print('PASS: payload is %d bytes, as recorded' % len(page))

    m = re.search(r'alhayat-web-(\d+)\.(\d+)\.(\d+)', text)
    if m:
        name = '%s.%s.%s' % m.groups()
        code = int(m.group(1)) * 10000 + int(m.group(2)) * 100 + int(m.group(3))
        if ident.get('versionName') != name:
            bad.append('the record says versionName %r and the page says %r' % (ident.get('versionName'), name))
        if ident.get('versionCode') != code:
            bad.append('the record says versionCode %r and the page says %r' % (ident.get('versionCode'), code))
        if ident.get('versionName') == name and ident.get('versionCode') == code:
            print('PASS: version %s (%d) is the page\'s own stamp' % (name, code))

    caps = ident.get('capabilities')
    if not caps:
        line = ('CAPABILITIES ABSENT: this build predates the capability list. The identity fields above were still '
                'asserted; nothing is claimed about what this package can do.')
        if args.require_capabilities:
            bad.append('the capability list is absent and this gate now requires it: %s' % line)
        else:
            print(line)
    else:
        seen = set()
        for c in caps:
            cid = c.get('id')
            if not cid or not c.get('says'):
                bad.append('a capability has no id or no sentence: %r' % (c,))
                continue
            if cid in seen:
                bad.append('the capability %r is declared twice' % cid)
            seen.add(cid)
            absent, present = c.get('absent') or [], c.get('present') or []
            if not absent and not present:
                bad.append('the capability %r asserts nothing, so it cannot be checked' % cid)
            for n in absent:
                if n in text:
                    bad.append('the package declares %r (%s) and the payload carries %r' % (cid, c.get('says'), n))
            for n in present:
                if n not in text:
                    bad.append('the package declares %r (%s) and the payload does not carry %r' % (cid, c.get('says'), n))
        if not bad:
            print('PASS: %d declared capabilities hold in the payload: %s'
                  % (len(caps), ', '.join(sorted(seen))))
        else:
            print('the package declares %d capabilities: %s' % (len(caps), ', '.join(sorted(x for x in seen if x))))

    if bad:
        for line in bad:
            print('FAIL: ' + line)
        return 1
    print('PASS: the package is what its record says it is')
    return 0


if __name__ == '__main__':
    sys.exit(main())
