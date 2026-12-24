#!/usr/bin/env python3
"""Refuse a page whose own version is not the version this package is being cut at.

The defect this ends, measured 2026-12-24 on the published ORION-Android-0.6.9-release.apk:
its assets/build-identity.json said 0.6.9 and its assets/www/version.json said 0.5.77, so one
package carried two numbers and the page inside it described a build three stamps older than
the program around it. Nothing was wrong with either file on its own - the fetch copies the
live site, and the site's number is the site's - but a package that cannot say which page it
holds is the same defect as an APK that cannot name its own build.

The rule: a cut at version X may only package a page that says X. If the site has not caught
up, the cut stops and says so, rather than shipping a package whose insides disagree.

Exit codes follow the fleet's convention: 0 pass, 1 a finding about the package, 3 could-not-run
(no readable version.json, so nothing was compared).
"""
import json
import os
import sys


def read_page_version(www):
    path = os.path.join(www, 'version.json')
    if not os.path.isfile(path):
        return None, 'version.json is not in the fetched page (%s)' % path
    try:
        with open(path, encoding='utf-8') as f:
            doc = json.load(f) or {}
    except Exception as exc:
        return None, 'version.json could not be read (%s)' % exc
    v = doc.get('version')
    if not isinstance(v, str) or not v.strip():
        return None, 'version.json carries no version (%s)' % path
    return v.strip(), None


def main(argv):
    if '--selftest' in argv:
        return selftest()
    if len(argv) != 3:
        print('usage: page-version.py <www-dir> <version-being-cut> | --selftest')
        return 3
    www, want = argv[1], argv[2]
    got, why = read_page_version(www)
    if got is None:
        print('COULD-NOT-RUN: %s, so whether the page is the version being cut was not measured (exit 3).' % why)
        return 3
    if got != want:
        print('FAIL: this cut is %s and the page it fetched says %s. A package whose page names a '
              'different version than the program around it is a package that cannot say which build '
              'it holds. Ship the site at %s first, then cut.' % (want, got, want))
        return 1
    print('PASS: the page this cut fetched says %s, which is the version being cut.' % got)
    return 0


def selftest():
    """Each rule gets a fixture that makes it fail, in both directions."""
    import tempfile
    bad = 0

    def case(name, page, want, expect):
        nonlocal bad
        with tempfile.TemporaryDirectory() as tmp:
            if page is not None:
                with open(os.path.join(tmp, 'version.json'), 'w', encoding='utf-8') as f:
                    json.dump({'version': page}, f)
            import io
            import contextlib
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = main(['page-version.py', tmp, want])
            ok = rc == expect
            # The case voice, not the verdict's: a real run's log is grepped for FAIL, and these fixtures
            # printed FAIL three times inside one run on 2026-12-24 (51479941115) and read as findings.
            print('case %s  %s: page %r, cut %r -> exit %d (expected %d)'
                  % ('ok  ' if ok else 'BROKEN', name, page, want, rc, expect))
            if not ok:
                bad += 1

    case('the page is the version being cut', '0.6.9', '0.6.9', 0)
    case('the page is one version behind', '0.6.8', '0.6.9', 1)
    case('the page is ahead of the cut', '0.7.0', '0.6.9', 1)
    case('there is no page version to compare', None, '0.6.9', 3)

    if bad:
        print('FAIL: %d case(s) did not behave as the rule says' % bad)
        return 1
    print('PASS: 4 cases, each rule fails in the direction it exists to catch')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
