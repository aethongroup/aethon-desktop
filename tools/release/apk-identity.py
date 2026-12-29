#!/usr/bin/env python3
"""apk-identity.py - does the built package say it is THIS product, signed with THIS product's key?

Read from the artifact, never from the tree: the tree can say com.datum.maktab while the package that comes
out says something else, and a package signed with another product's key is not merely wrong - Android
installs an update over an app only when the signature matches, so it becomes an update of THAT product on a
phone carrying both.

Two questions, both answered from the bytes:
  package   aapt2 dump badging names the package, and it must equal --expect-package;
  signer    apksigner verify --print-certs names the signing certificate's SHA-256 digest, and it must not be
            any fingerprint in --refuse-signer (repeatable) or in the file given by --refuse-file.

Refusing a foreign signer by FINGERPRINT rather than by alias is the point: an alias is a string in a build
file, and the string is what was wrong in the first place. Measured 2026-12-28: maktab-android-src signed with
the Al-Hayat room's key and alias in a module whose applicationId is com.datum.maktab.

USAGE
  python3 tools/release/apk-identity.py --apk app.apk --expect-package com.datum.maktab \
      --refuse-file tools/release/foreign-signers.json
  python3 tools/release/apk-identity.py --self-test

EXIT: 0 the package and signer are this product's, 1 a disagreement (named), 3 COULD-NOT-RUN (aapt2 or
apksigner missing, or the package unreadable - an inability to look is never a pass).
"""
import argparse
import glob
import json
import os
import re
import subprocess
import sys


def find_tool(name, env='ANDROID_HOME'):
    for e in (env, 'ANDROID_SDK_ROOT'):
        root = os.environ.get(e)
        if root:
            hits = sorted(glob.glob(os.path.join(root, 'build-tools', '*', name)))
            if hits:
                return hits[-1]
    for p in os.environ.get('PATH', '').split(os.pathsep):
        c = os.path.join(p, name)
        if os.path.exists(c):
            return c
    return ''


def parse_package(badging):
    m = re.search(r"^package: name='([^']+)'", badging, re.M)
    return m.group(1) if m else ''


def parse_signers(certs):
    """Every SHA-256 certificate digest apksigner printed, lowercased and colon-free."""
    out = []
    for m in re.finditer(r'certificate SHA-256 digest:\s*([0-9a-fA-F:]+)', certs):
        out.append(m.group(1).replace(':', '').lower())
    return out


FIXTURES = {
    'badging-names-the-package': ("package: name='com.datum.maktab' versionCode='10000' versionName='1.0.0'\n",
                                  'com.datum.maktab'),
    'certs-two-digests': ("Signer #1 certificate SHA-256 digest: aa:bb:cc\n"
                          "Signer #2 certificate SHA-256 digest: 11:22:33\n",
                          ['aabbcc', '112233']),
}


def self_test():
    bad = 0
    got = parse_package(FIXTURES['badging-names-the-package'][0])
    if got != FIXTURES['badging-names-the-package'][1]:
        print('FAIL package parse: %r' % got)
        bad += 1
    else:
        print('ok   badging names the package')
    got = parse_signers(FIXTURES['certs-two-digests'][0])
    if got != FIXTURES['certs-two-digests'][1]:
        print('FAIL signer parse: %r' % got)
        bad += 1
    else:
        print('ok   every signer digest is read, lowercased and colon-free')
    # The refusal itself: a fingerprint in the refuse list must be found by comparison, not by eye.
    foreign = {'aabbcc': 'alhayat-room'}
    hit = [f for f in got if f in foreign]
    if hit != ['aabbcc']:
        print('FAIL refusal: %r' % hit)
        bad += 1
    else:
        print('ok   a foreign fingerprint is matched against the refuse list')
    if bad:
        print('self-test: FAILED on %d case(s)' % bad)
        return 1
    print('self-test: all cases behaved - the package name and every signer digest parse, and a foreign '
          'fingerprint is matched rather than eyeballed')
    return 0


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('--apk')
    ap.add_argument('--expect-package')
    ap.add_argument('--refuse-signer', action='append', default=[])
    ap.add_argument('--refuse-file')
    # BOTH SPELLINGS, BECAUSE THE FLEET CALLS ONE OF THEM. Measured 2026-12-29: this script answered
    # --self-test while .github/workflows/hygiene-checks.yml:990 called --selftest, so the step failed with
    # "unrecognized arguments: --selftest" and the self-test it was supposed to run never ran - a job red for
    # a spelling, sitting in a pile of anonymous reds. Forty-odd workflows in this tree call --selftest and
    # that is the convention; a script that answers only the other spelling is the one out of step. Anything
    # else is still refused by argparse, which is what should refuse an argument nobody defined.
    ap.add_argument('--self-test', '--selftest', dest='self_test', action='store_true')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    if not a.apk or not a.expect_package:
        ap.error('--apk and --expect-package are required')
    if not os.path.exists(a.apk):
        print('COULD-NOT-RUN: %s does not exist' % a.apk)
        return 3
    aapt2 = find_tool('aapt2')
    apksigner = find_tool('apksigner')
    if not aapt2 or not apksigner:
        print('COULD-NOT-RUN: %s was not found (aapt2 %s, apksigner %s), so nothing is claimed about this '
              'package' % ('aapt2' if not aapt2 else 'apksigner', bool(aapt2), bool(apksigner)))
        return 3
    badging = subprocess.run([aapt2, 'dump', 'badging', a.apk], capture_output=True, text=True)
    if badging.returncode != 0:
        print('COULD-NOT-RUN: aapt2 could not read %s: %s' % (a.apk, (badging.stdout + badging.stderr).strip()[:200]))
        return 3
    package = parse_package(badging.stdout)
    certs = subprocess.run([apksigner, 'verify', '--print-certs', a.apk], capture_output=True, text=True)
    signers = parse_signers(certs.stdout + certs.stderr)

    print('package: %s' % package)
    print('signers: %s' % (', '.join(signers) or 'none read'))

    foreign = {}
    if a.refuse_file:
        try:
            foreign = json.load(open(a.refuse_file, encoding='utf-8'))
        except Exception as e:
            print('COULD-NOT-RUN: the refuse list %s could not be read (%s)' % (a.refuse_file, e))
            return 3
    for fp in a.refuse_signer:
        foreign[fp.replace(':', '').lower()] = 'named on the command line'

    bad = 0
    if package != a.expect_package:
        print('FAIL: the package says %r and this product is %r' % (package, a.expect_package))
        bad += 1
    if not signers:
        print('COULD-NOT-RUN: no signer certificate could be read out of %s, so whether it is signed with a '
              'foreign key was not measured' % a.apk)
        return 3
    for fp in signers:
        if fp in foreign:
            print('FAIL: the signer %s is %s - this package would install as an update of that product'
                  % (fp, foreign[fp]))
            bad += 1
    if bad:
        return 1
    print('identity: this is %s, and no signer matches a foreign fingerprint' % package)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
