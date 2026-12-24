#!/usr/bin/env python3
"""Contract 21: the package the gate measures is the package it installed.

Why this exists. On the Al-Hayat device gate, run 51476409040, the gate installed the baseline first, read the
package name the baseline added (com.datum.alhayat, the classroom app), and then measured that package - while
the APK it had just installed was com.alhayat.room. The namespace is com.datum.alhayat, so the two look like the
same app in a manifest and are two different packages on the device. adb installed the room app alongside the
classroom app, the gate kept reading the old one, and the row printed the truth about the wrong app: "FAIL: the
installed build is versionCode 20714, not the 10667 this pass was asked for" - 20714 being the classroom app's.
The room app's "installs over the previous build" had therefore never been measured at all, on any version.

That is why this is a rule and not a fix: a row that is honest about the wrong subject reads exactly like a
measurement of the right one. The assertion is made before anything is measured, and it is checkable without a
device - the applicationId is read from the artifact's own manifest (aapt2 dump badging) and compared with the
package the gate is about to measure, and with the list of packages the device actually carries.

Three answers: 0 the measured package is the artifact's own, 1 it is not (both named), 3 something could not be
read - which is not "they agree".
"""
import re
import sys

APPLICATION_ID = re.compile(r"^package: name='([^']+)'")


def read(path):
    try:
        with open(path, encoding='utf-8', errors='replace') as fh:
            return fh.read()
    except OSError as exc:
        print('COULD-NOT-RUN: %s could not be read (%s), so the package identity was not checked' % (path, exc))
        return None


def check(badging_path, measured, installed_path=None):
    badging = read(badging_path)
    if badging is None:
        return 3
    m = APPLICATION_ID.search(badging)
    if not m:
        print('FAIL: the artifact\'s badging names no applicationId, so nothing says which package was '
              'installed and no measurement below this line can be attributed to it')
        return 1
    installed_id = m.group(1)
    if measured != installed_id:
        print('FAIL: the artifact installs %s, but this run measures %s - every row below is about a package '
              'the artifact did not install' % (installed_id, measured))
        return 1
    if installed_path:
        listing = read(installed_path)
        if listing is None:
            return 3
        if not re.search(r'^package:%s\s*$' % re.escape(measured), listing, re.M):
            print('FAIL: the artifact installs %s, and the device does not carry it - so what is on the device '
                  'under this name is not what was installed' % measured)
            return 1
    print('the measured package %s is the applicationId the artifact installs' % measured)
    return 0


if __name__ == '__main__':
    if len(sys.argv) not in (3, 4):
        print('COULD-NOT-RUN: usage: package-identity.py <badging.txt> <measured package> [installed-packages.txt]')
        sys.exit(3)
    sys.exit(check(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) == 4 else None))
