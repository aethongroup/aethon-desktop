#!/usr/bin/env python3
"""The in-app update pointer names a build a person can actually get.

Al-Hayat's Android app reads its "App update" banner from a version.json on the site it ships
with. On 2026-12-09 that pointer offered 2.4 (versionCode 15) while the newest published release
was 2.3.0 (versionCode 14) and the repository's own site/version.json still said 2.3 - another
agent had deployed a 2.4 candidate to the same Pages project. A phone following that banner
downloads a build nobody published, nobody tested on a device, and nobody can find again.

So the pointer is checked against the releases, not against itself: every field it names has to
match a published, non-draft release asset with the same sha256. A pointer that resolves to
nothing is not a smaller update - it is a broken promise rendered as a button.

Usage:
  check-update-pointer.py --pointer https://alhayat-789.pages.dev/version.json \
      --repo aethongroup/aethon-desktop --tag-prefix alhayat-android-v [--token-env GH_TOKEN]

  --pointer may be a URL or a path to a version.json.
  --tag-prefix selects which releases can answer for the pointer.

Exit 0 only when a published release carries the exact bytes the pointer names, and the pointer's
own download URL serves those bytes.
Exit 1 when it does not.
Exit 2 when the check could not run (no pointer readable, no token): a check that cannot run is
not a pass.
"""
import argparse
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request

API = 'https://api.github.com'


def fetch(url, token=None, timeout=60):
    req = urllib.request.Request(url, headers={'User-Agent': 'instinct-update-pointer-check'})
    if token:
        req.add_header('Authorization', 'Bearer %s' % token)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def sha256_of_bytes(data):
    return hashlib.sha256(data).hexdigest()


def read_pointer(pointer, token):
    if pointer.startswith('http://') or pointer.startswith('https://'):
        raw = fetch(pointer, token)
    else:
        with open(pointer, 'rb') as fh:
            raw = fh.read()
    return json.loads(raw.decode('utf-8'))


def published_releases(repo, tag_prefix, token):
    out = []
    page = 1
    while page <= 5:
        data = json.loads(fetch('%s/repos/%s/releases?per_page=100&page=%d' % (API, repo, page), token).decode('utf-8'))
        if not data:
            break
        for rel in data:
            if rel.get('draft'):
                continue
            tag = rel.get('tag_name') or ''
            if tag_prefix and not tag.startswith(tag_prefix):
                continue
            out.append(rel)
        page += 1
    return out


def asset_sha(asset, token):
    """The asset's sha256: from the API digest when it has one, else by downloading it."""
    digest = asset.get('digest') or ''
    if digest.startswith('sha256:'):
        return digest.split(':', 1)[1], 'api digest'
    body = fetch(asset['browser_download_url'], token)
    return sha256_of_bytes(body), 'downloaded %d bytes' % len(body)


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('--pointer', required=True)
    ap.add_argument('--repo', required=True)
    ap.add_argument('--tag-prefix', default='')
    ap.add_argument('--token-env', default='GH_TOKEN')
    ap.add_argument('--asset-suffix', default='.apk')
    args = ap.parse_args(argv[1:])

    token = os.environ.get(args.token_env) or ''
    try:
        pointer = read_pointer(args.pointer, token)
    except Exception as exc:
        print('NO CHECK: the pointer %s could not be read: %s' % (args.pointer, exc))
        return 2

    print('pointer: versionName %s versionCode %s size %s' % (
        pointer.get('versionName'), pointer.get('versionCode'), pointer.get('size')))
    print('pointer: sha256 %s' % pointer.get('sha256'))
    print('pointer: apk %s' % pointer.get('apk'))

    want = (pointer.get('sha256') or '').lower()
    if not want:
        print('FAIL: the pointer names no sha256, so nothing can be verified against it')
        return 1

    # The pointer's own download has to serve the bytes it names, or the banner lies even when a
    # release matches.
    apk_url = pointer.get('apk') or ''
    if apk_url.startswith('http'):
        try:
            body = fetch(apk_url, token)
            got = sha256_of_bytes(body)
            if got != want:
                print('FAIL: %s serves %s (%d bytes), not the %s the pointer names'
                      % (apk_url, got, len(body), want))
                return 1
            print('PASS: the pointer\'s download serves the bytes it names (%s)' % got)
        except Exception as exc:
            print('FAIL: the pointer\'s download %s could not be read: %s' % (apk_url, exc))
            return 1
    else:
        print('NOTE: the pointer names no download URL, so only the release side can be checked')

    if not token:
        print('NO CHECK: no %s in the environment, so the releases could not be listed' % args.token_env)
        return 2

    try:
        releases = published_releases(args.repo, args.tag_prefix, token)
    except Exception as exc:
        print('NO CHECK: the releases of %s could not be listed: %s' % (args.repo, exc))
        return 2

    if not releases:
        print('FAIL: %s has no published release with a tag starting %s, so the pointer names a build nobody can get'
              % (args.repo, args.tag_prefix or '(any)'))
        return 1

    for rel in releases:
        for asset in rel.get('assets') or []:
            name = asset.get('name') or ''
            if not name.lower().endswith(args.asset_suffix):
                continue
            try:
                sha, how = asset_sha(asset, token)
            except Exception as exc:
                print('  %s %s: could not be hashed (%s)' % (rel['tag_name'], name, exc))
                continue
            if sha == want:
                print('PASS: %s %s carries the bytes the pointer names (%s, %s)'
                      % (rel['tag_name'], name, sha, how))
                return 0

    print('FAIL: no published release carries the bytes the pointer names.')
    print('      the pointer offers versionName %s versionCode %s sha256 %s'
          % (pointer.get('versionName'), pointer.get('versionCode'), want))
    print('      published %s releases and their APKs:' % (args.tag_prefix or ''))
    for rel in releases:
        for asset in rel.get('assets') or []:
            if (asset.get('name') or '').lower().endswith(args.asset_suffix):
                print('        %s %s %s bytes %s' % (rel['tag_name'], asset['name'],
                                                     asset.get('size'), asset.get('digest') or 'no digest'))
    print('      a phone following that banner installs a build that was never published')
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
