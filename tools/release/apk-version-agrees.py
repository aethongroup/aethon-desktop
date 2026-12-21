#!/usr/bin/env python3
"""The version inside the APK's own web tree must be the version the release is cut as.

Why. On 12 December an artifact was built at versionName 1.10.20 from payload lucide-payload-v893, which is
a 1.10.19 payload. The APK was fine, the build id was the site's, and the release would have said 1.10.20 -
while the app's own packaged tree said 1.10.19. That is the version-in-five-places defect the user's rule
exists for: the number he reads in the app, the number on the release and the number the feed serves have to
be one number. Nobody looking at the release would have seen it, because the release reads the versionName.

The check is next to the versionCode refusal for the same reason: a build should refuse a combination that
cannot be right, rather than have a person notice it afterwards.

usage: apk-version-agrees.py --apk FILE --version 1.10.20
       apk-version-agrees.py --selftest
exit:  0 the packaged version is the version being cut / 1 they disagree / 3 nothing could be read
"""
import argparse
import json
import subprocess
import sys
import tempfile
import zipfile
import os

PATHS = (
    'assets/public/version.json',
    'assets/www/version.json',
    'www/version.json',
)


def packaged_version(apk):
    """The version inside the APK's web tree, or None when it cannot be read."""
    try:
        with zipfile.ZipFile(apk) as z:
            names = set(z.namelist())
            for p in PATHS:
                if p in names:
                    try:
                        d = json.loads(z.read(p).decode('utf-8', 'replace'))
                    except Exception:
                        continue
                    v = (d or {}).get('version') if isinstance(d, dict) else None
                    if v:
                        return str(v), p
    except Exception:
        return None, None
    return None, None


def judge(apk, want, prefix=''):
    """prefix is 'SELFTEST: ' for a fixture.

    Measured 2026-12-21: the self-test's planted failure printed 'FAIL: this APK is cut as
    1.10.20 and its own web tree says 1.10.19' into the same log as the real verdict, and a
    reader took it for the run's finding on a 1.10.100 APK - three different numbers in one
    log, and the wrong one was believed. A fixture that cannot be told from a verdict is a
    verdict nobody can trust, so every line a fixture prints says so."""
    have, where = packaged_version(apk)
    if not have:
        print(prefix + 'COULD NOT MEASURE: the APK carries no readable version.json, so the version it packages was not read')
        return 3
    if have != want:
        print(prefix + 'FAIL: this APK is cut as %s and its own web tree says %s (%s).' % (want, have, where))
        print(prefix + '      The app would show %s while the release and the feed say %s - one product, two numbers.' % (have, want))
        print(prefix + '      A build must come from a payload packed at the version it is cut as. Pack one and build that.')
        return 1
    print(prefix + 'PASS: the APK is cut as %s and its own web tree says %s (%s)' % (want, have, where))
    return 0


def make_apk(path, version, with_tree=True):
    with zipfile.ZipFile(path, 'w') as z:
        if with_tree:
            z.writestr(PATHS[0], json.dumps({'product': 'lucid', 'version': version, 'build': 'vabc1234'}))
        z.writestr('AndroidManifest.xml', b'\x00')


def selftest():
    fail = 0
    d = tempfile.mkdtemp()
    try:
        # 1. the defect itself: an APK cut as 1.10.20 whose tree says 1.10.19
        a = os.path.join(d, 'mismatch.apk')
        make_apk(a, '1.10.19')
        rc = judge(a, '1.10.20', 'SELFTEST: ')
        if rc != 1:
            print('SELFTEST FAIL: a mismatched APK exited %d, wanted 1' % rc)
            fail = 1
        # 2. a matching pair passes
        b = os.path.join(d, 'match.apk')
        make_apk(b, '1.10.20')
        rc = judge(b, '1.10.20', 'SELFTEST: ')
        if rc != 0:
            print('SELFTEST FAIL: a matching APK exited %d, wanted 0' % rc)
            fail = 1
        # 3. no tree at all is could-not-measure, not a pass and not a failure
        c = os.path.join(d, 'empty.apk')
        make_apk(c, '1.10.20', with_tree=False)
        rc = judge(c, '1.10.20', 'SELFTEST: ')
        if rc != 3:
            print('SELFTEST FAIL: an APK with no version.json exited %d, wanted 3' % rc)
            fail = 1
        # 4. a file that is not a zip at all is also could-not-measure
        e = os.path.join(d, 'notazip.apk')
        with open(e, 'wb') as fh:
            fh.write(b'not a zip')
        rc = judge(e, '1.10.20', 'SELFTEST: ')
        if rc != 3:
            print('SELFTEST FAIL: a file that is not a zip exited %d, wanted 3' % rc)
            fail = 1
    finally:
        import shutil
        shutil.rmtree(d, ignore_errors=True)
    if fail == 0:
        print('SELFTEST PASS: a mismatch is refused, a match passes, and an unreadable APK is could-not-measure')
    return fail


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--apk')
    ap.add_argument('--version')
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()
    if a.selftest:
        return selftest()
    if not a.apk or not a.version:
        print('FAIL: nothing was compared: --apk and --version are both required')
        return 1
    return judge(a.apk, a.version)


if __name__ == '__main__':
    sys.exit(main())
