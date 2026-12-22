#!/usr/bin/env python3
"""Does the version the site advertises still own the build it serves?

WHY THIS EXISTS. On 2026-12-22 the site served 1.0.154 at build vcfbb1ee while the only payload cut at 1.0.154
(prism-payload-v2717) carries v76e9376 - so the desktop installers and the Android APK at 1.0.154 wrapped one
build and the page a person opens served another, under one number. Nothing caught it: the package cut compares
the payload with the site AT CUT TIME and they agreed then; the site deploy moved the bytes afterwards and left
the label where the payload cut had put it. The same shape is recorded in prism/desk-src/VERSION-LABEL.md for
1.0.143 on 19 December, and this is the check that would have named it in one line.

WHAT IT COMPARES. The payload releases are the only record of which build belongs to which version: each
carries prism-payload-manifest.json with its version and the web build it packed. tools/release/
prism-payload-versions.json is that map, backfilled from all 101 payload releases. Given the site's own
version.json (version and build), the question is exact:

  the served build is the build the payload for that version carries   IN STEP
  the served build belongs to no payload, or to another version's       LABEL DRIFT - the number is spent
  anything unreadable                                                   COULD-NOT-RUN (3)

A build may legitimately appear under two versions - 1.0.152 and 1.0.153 both carry vc7d738d - because a label
can move without new bytes. The reverse, one version over two builds, is the fault, and it is what this refuses.

Usage:
  prism-label-drift.py [--map FILE] [--version-json FILE|URL] [--selftest]
"""
import argparse
import json
import sys
import urllib.request

DEFAULT_MAP = 'tools/release/prism-payload-versions.json'


def load_version_json(where):
    if where.startswith('http://') or where.startswith('https://'):
        req = urllib.request.Request(where, headers={'User-Agent': 'curl/8.5.0'})
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    return json.load(open(where, encoding='utf-8'))


def verdict(served_version, served_build, mapping):
    """mapping: version -> {build: payload_tag}."""
    if not served_version or not served_build:
        return 'couldnotrun', 'the site named no version or no build'
    builds = mapping.get(served_version) or {}
    if not builds:
        return 'couldnotrun', 'no payload release carries version %s, so there is nothing to compare it with' % served_version
    if served_build in builds:
        return 'instep', 'the site serves %s at %s, the build %s carries' % (served_version, served_build, builds[served_build])
    others = sorted(v for v, b in mapping.items() if served_build in b)
    if others:
        return 'drift', ('the site serves %s at %s, which is the build of %s - so %s names two builds'
                         % (served_version, served_build, ', '.join(others), served_version))
    return 'drift', ('the site serves %s at %s, and no payload release carries that build at all - %s belongs to '
                     'the payload %s' % (served_version, served_build, served_version, ', '.join(builds.values())))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--map', default=DEFAULT_MAP)
    ap.add_argument('--version-json', default='https://prism-axd.pages.dev/version.json')
    ap.add_argument('--selftest', action='store_true')
    args = ap.parse_args()

    mapping = {'1.0.154': {'v76e9376': 'prism-payload-v2717'},
               '1.0.153': {'vc7d738d': 'prism-payload-v2716'},
               '1.0.152': {'vc7d738d': 'prism-payload-v2715'}}

    if args.selftest:
        fails = 0
        cases = [
            ('instep', ('1.0.154', 'v76e9376'), 'the site serves the build its payload carries'),
            ('drift', ('1.0.154', 'vcfbb1ee'), 'the site serves a build no payload carries under this version'),
            ('drift', ('1.0.153', 'v76e9376'), 'the site serves a build that belongs to another version'),
            ('couldnotrun', ('1.0.999', 'vabc1234'), 'a version no payload carries is not a pass'),
            ('couldnotrun', ('', ''), 'a site naming nothing is not a pass'),
        ]
        for want, (v, b), label in cases:
            got, why = verdict(v, b, mapping)
            if got == want:
                print('ok   %-11s %s' % (want, label))
            else:
                fails += 1
                print('FAIL wanted %s got %s: %s (%s)' % (want, got, label, why))
        # The real 2026-12-22 reading, as a planted case: this is the fault that got through.
        got, why = verdict('1.0.154', 'vcfbb1ee', {'1.0.154': {'v76e9376': 'prism-payload-v2717'}})
        if got == 'drift' and 'vcfbb1ee' in why:
            print('ok   drift       the 2026-12-22 reading, 1.0.154 served at vcfbb1ee over payload v76e9376')
        else:
            fails += 1
            print('FAIL the 2026-12-22 reading did not come back as drift: %s %s' % (got, why))
        if fails:
            print('selftest: %d case(s) failed' % fails)
            return 1
        print('selftest: 6 cases - in step, two kinds of drift, two unmeasurable, and the reading that got through')
        return 0

    try:
        mapping = json.load(open(args.map, encoding='utf-8'))
    except Exception as exc:
        print('COULD-NOT-RUN: %s could not be read: %s' % (args.map, exc))
        return 3
    # The map stores payload tag -> {version, web_build}; turn it into version -> {build: tag}.
    if any(isinstance(v, dict) and v.get('web_build') for v in mapping.values()):
        byver = {}
        for tag, rec in mapping.items():
            if rec.get('version') and rec.get('web_build'):
                byver.setdefault(rec['version'], {})[rec['web_build']] = tag
        mapping = byver
    try:
        doc = load_version_json(args.version_json)
    except Exception as exc:
        print('COULD-NOT-RUN: %s could not be read: %s' % (args.version_json, exc))
        return 3
    got, why = verdict(doc.get('version'), doc.get('build'), mapping)
    if got == 'instep':
        print('IN STEP: ' + why)
        return 0
    if got == 'drift':
        print('LABEL DRIFT: ' + why)
        print('  The number is spent: packages cut under it carry one build and the page another. Move the label,')
        print('  deploy the site at the new one, and cut the packages from the payload that carries it.')
        return 1
    print('COULD-NOT-RUN: ' + why)
    return 3


if __name__ == '__main__':
    sys.exit(main())
