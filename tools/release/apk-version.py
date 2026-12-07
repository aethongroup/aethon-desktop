#!/usr/bin/env python3
"""The version a shipped APK carries, read out of its binary manifest.

A download route can serve a build from days ago while the repo has moved on:
EON's published APK declared 19 permissions while its tree declared six, and the
served file was the old app. The version inside the served APK is the fact; what
was last built is not.

Usage: apk-version.py <apk> [...]
"""
import importlib.util
import os
import sys
import zipfile

_here = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('perm_audit', os.path.join(_here, 'perm-audit.py'))
perm_audit = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(perm_audit)


def version(apk):
    with zipfile.ZipFile(apk) as z:
        data = z.read('AndroidManifest.xml')
    for name, attrs in perm_audit.axml(data):
        if name == 'manifest':
            return attrs.get('package'), attrs.get('versionCode'), attrs.get('versionName')
    return None, None, None


def main(paths):
    for apk in paths:
        pkg, code, name = version(apk)
        print('%-28s %-26s versionCode %-8s versionName %s'
              % (os.path.basename(apk), pkg or '?', code or '?', name or '?'))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
