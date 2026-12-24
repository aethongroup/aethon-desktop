#!/usr/bin/env python3
"""Contract 18: the run names the artifact it installed, and the name has to be true.

Why this exists. A gate that says "CORTEX's permissions work" without saying which build it installed is a
sentence about no particular artifact, and two runs a week apart read the same. The four facts are the file
name, its sha256, the versionCode and the versionName - the last two read off the device after install, so
they say what is actually running rather than what was downloaded.

The check: the versionName the device reports must be the version in the artifact's own file name, and the
versionCode must be a positive integer the device answered. A mismatch is FAIL and names which field
disagreed; a missing APK or an unreadable dumpsys is COULD-NOT-RUN (3), because neither is evidence about
what the device is running.
"""
import hashlib
import os
import re
import sys

NAME_VERSION = re.compile(r'-(\d+\.\d+\.\d+(?:[-.][0-9A-Za-z]+)?)-')
VERSION_CODE = re.compile(r'versionCode=(\d+)')
VERSION_NAME = re.compile(r'versionName=(\S+)')


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def verdict(apk, dumpsys):
    name = os.path.basename(apk)
    try:
        digest = sha256(apk)
    except OSError as exc:
        print('COULD-NOT-RUN: the APK %s could not be read for its sha256 (%s)' % (apk, exc))
        return 3
    try:
        with open(dumpsys, encoding='utf-8', errors='replace') as fh:
            text = fh.read()
    except OSError as exc:
        print('COULD-NOT-RUN: the device\'s dumpsys of the package could not be read (%s), so the version the '
              'device is running is unknown, not matching' % exc)
        return 3
    m = NAME_VERSION.search(name)
    if not m:
        print('FAIL: the artifact name %s does not carry a version, so the run cannot say which build it '
              'installed' % name)
        return 1
    wanted = m.group(1)
    code = VERSION_CODE.search(text)
    got = VERSION_NAME.search(text)
    if not code:
        print('FAIL: the device did not answer a versionCode for the installed package')
        return 1
    if not got:
        print('FAIL: the device did not answer a versionName for the installed package')
        return 1
    print('  artifact: %s' % name)
    print('  sha256:   %s' % digest)
    print('  versionCode: %s (read off the device)' % code.group(1))
    print('  versionName: %s (read off the device)' % got.group(1))
    if got.group(1) != wanted:
        print('FAIL: the artifact is named %s but the device reports versionName %s, so the run installed '
              'something other than the build it names' % (wanted, got.group(1)))
        return 1
    if int(code.group(1)) <= 0:
        print('FAIL: the device answered versionCode %s, which is not a build number' % code.group(1))
        return 1
    print('the four facts agree: %s, %s, versionCode %s, versionName %s'
          % (name, digest[:12], code.group(1), got.group(1)))
    return 0


if __name__ == '__main__':
    if len(sys.argv) != 3:
        print('COULD-NOT-RUN: usage: artifact-verdict.py <apk path> <dumpsys package text>')
        sys.exit(3)
    sys.exit(verdict(sys.argv[1], sys.argv[2]))
