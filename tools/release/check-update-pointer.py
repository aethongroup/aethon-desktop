#!/usr/bin/env python3
"""The in-app update pointer names a build a person can actually get.

Al-Hayat's Android app reads its "App update" banner from a version.json on the site it ships
with. On 2026-12-09 that pointer offered 2.4 (versionCode 15) while the newest published release
was 2.3.0 (versionCode 14) and the repository's own site/version.json still said 2.3 - another
agent had deployed a 2.4 candidate to the same Pages project. A phone following that banner
downloads a build nobody published, nobody tested on a device, and nobody can find again.

So the pointer is checked against the releases, not against itself: the versionName, versionCode
and sha256 it names have to match a published, non-draft release asset, and the pointer's own
download URL has to serve those same bytes. A pointer that resolves to nothing is not a smaller
update - it is a broken promise rendered as a button.

Exit codes, because a check that cannot run must never read as a pass:
  0  a published release carries exactly the bytes the pointer names, and the URL serves them
  1  the pointer and the releases disagree (a real defect, established from both sides)
  2  the check could not be made: no pointer, unreadable pointer, unreachable URL, no token,
     no releases to compare against

Usage:
  check-update-pointer.py --pointer https://alhayat-789.pages.dev/version.json \
      --repo aethongroup/aethon-desktop --tag-prefix alhayat-android-v
"""
import argparse
import hashlib
import json
import re
from urllib.parse import quote
import os
import sys
import urllib.request

API = 'https://api.github.com'


def fetch(url, token=None, timeout=60):
    req = urllib.request.Request(url, headers={'User-Agent': 'instinct-update-pointer-check'})
    if token:
        req.add_header('Authorization', 'Bearer %s' % token)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def fetch_with_link(url, token=None, timeout=60):
    """The body and the Link header, because the header is the only place a paginated list says how long it is.
    Without it a reader has to guess a ceiling, and a guessed ceiling is a silent truncation waiting for the
    history to grow past it."""
    req = urllib.request.Request(url, headers={'User-Agent': 'instinct-update-pointer-check'})
    if token:
        req.add_header('Authorization', 'Bearer %s' % token)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(), (r.headers.get('Link') or '')


def sha256_of_bytes(data):
    return hashlib.sha256(data).hexdigest()


def read_pointer(pointer, token):
    if pointer.startswith('http://') or pointer.startswith('https://'):
        raw = fetch(pointer, token)
    else:
        with open(pointer, 'rb') as fh:
            raw = fh.read()
    return json.loads(raw.decode('utf-8'))


def release_by_tag(repo, tag, token):
    """THE RELEASE THE POINTER NAMES, ASKED FOR BY ITS OWN TAG.

    Measured 2026-12-24: the listing below stopped at five pages, and this repository publishes enough that
    alhayat-android-v2.7.14 (published 2026-12-18T22:03:48Z, carrying AlHayat-2.7.14.apk and its sidecar)
    was older than the window. The check then said the pointer named a build that does not exist, while the
    pointer's own URL answered 200 with the sha256 it names. A false red on a true promise is worse than no
    check: the next real one arrives into a channel that has learned to look away.

    So the tag is asked for directly. One request, no page, no count, and nothing a later release can push
    out of view."""
    url = '%s/repos/%s/releases/tags/%s' % (API, repo, quote(tag, safe=''))
    try:
        return json.loads(fetch(url, token).decode('utf-8'))
    except Exception:
        return None


def published_releases(repo, tag_prefix, token):
    out = []
    page = 1
    # THE PAGE COUNT IS THE API'S, NOT OURS. This loop used to stop at twenty pages of a hundred, which was
    # two thousand releases - enough on 2026-12-24, when the repository held 1,991, and not enough the next
    # time it cut. A ceiling that is merely large is the same defect as one that is small; it is silent
    # either way. The first response names the last page in its Link header and this reads exactly those,
    # refusing loudly if the header ever stops naming one and the history outruns the backstop.
    last_page = 0
    while page <= 500:
        url = '%s/repos/%s/releases?per_page=100&page=%d' % (API, repo, page)
        body, link = fetch_with_link(url, token)
        data = json.loads(body.decode('utf-8'))
        if page == 1 and link:
            m = re.search(r'[?&]page=(\d+)[^>]*>;\s*rel="last"', link)
            last_page = int(m.group(1)) if m else 0
        if not data:
            break
        for rel in data:
            if rel.get('draft'):
                continue
            tag = rel.get('tag_name') or ''
            if tag_prefix and not tag.startswith(tag_prefix):
                continue
            out.append(rel)
        if last_page and page >= last_page:
            break
        if page >= 500:
            raise SystemExit('COULD-NOT-RUN: five hundred pages of 100 releases and the list is still not '
                             'read to the end, so nothing is claimed about the releases this read did not see')
        page += 1
    return out


def asset_sha(asset, token):
    """The asset's sha256: from the API digest when it has one, else by downloading it."""
    digest = asset.get('digest') or ''
    if digest.startswith('sha256:'):
        return digest.split(':', 1)[1], 'api digest'
    body = fetch(asset['browser_download_url'], token)
    return sha256_of_bytes(body), 'downloaded %d bytes' % len(body)


def tag_version(tag, prefix):
    t = tag[len(prefix):] if prefix and tag.startswith(prefix) else tag
    return t.lstrip('vV')


def version_agrees(tag_ver, pointer_ver):
    """Agree when equal, allowing a trailing .0 on either side ('2.3' against '2.3.0')."""
    a = (tag_ver or '').strip().lower()
    b = (pointer_ver or '').strip().lower()
    if not a or not b:
        return False
    if a == b:
        return True
    for short, long_ in ((b, a), (a, b)):
        if long_.startswith(short + '.'):
            rest = [p for p in long_[len(short) + 1:].split('.') if p]
            return all(p == '0' for p in rest)
    return False




def _pointer_version(pointer):
    """The version the pointer names, for the sentence above. Never a second fetch: the body is parsed."""
    for key in ('versionName', 'version', 'tag', 'name'):
        v = pointer.get(key) if isinstance(pointer, dict) else None
        if isinstance(v, str) and v.strip():
            return '%s %s' % (key, v.strip())
    return 'a version it does not name'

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
    if not isinstance(pointer, dict):
        print('NO CHECK: the pointer %s is not a JSON object' % args.pointer)
        return 2

    p_ver = str(pointer.get('versionName') or '')
    p_code = str(pointer.get('versionCode') or '')
    p_sha = (pointer.get('sha256') or '').lower()
    p_size = str(pointer.get('size') or '')
    apk_url = pointer.get('apk') or ''
    print('pointer %s' % args.pointer)
    print('  versionName %r versionCode %r size %r' % (p_ver, p_code, p_size))
    print('  sha256      %s' % (p_sha or '(none)'))
    print('  apk         %s' % (apk_url or '(none)'))
    if not p_sha:
        print('FAIL: the pointer names no sha256, so no release could be matched to it')
        return 1
    if not p_ver or not p_code:
        print('FAIL: the pointer names no versionName or versionCode, so it does not say what build it offers')
        return 1

    if apk_url.startswith('http'):
        try:
            body = fetch(apk_url, token)
        except Exception as exc:
            print('NO CHECK: the pointer download %s could not be read: %s' % (apk_url, exc))
            return 2
        served = sha256_of_bytes(body)
        if served != p_sha:
            print('  its download serves %s (%d bytes)' % (served, len(body)))
            print('FAIL: the pointer names %s but its own URL serves %s' % (p_sha, served))
            return 1
        print('  its download serves the bytes it names (%d bytes)' % len(body))
    else:
        print('  no download URL in the pointer, so only the release side can be checked')

    if not token:
        print('NO CHECK: no %s in the environment, so the releases could not be listed' % args.token_env)
        return 2

    try:
        releases = published_releases(args.repo, args.tag_prefix, token)
    except Exception as exc:
        print('NO CHECK: the releases of %s could not be listed: %s' % (args.repo, exc))
        return 2
    if p_ver:
        for candidate in (args.tag_prefix + p_ver, args.tag_prefix + 'v' + p_ver):
            if not candidate or candidate == args.tag_prefix:
                continue
            rel = release_by_tag(args.repo, candidate, token)
            if rel and not rel.get('draft'):
                releases = [rel] + [r for r in releases if (r.get('tag_name') or '') != candidate]
                break
    if not releases:
        # THE POINTER NAMES A BUILD THAT DOES NOT EXIST, and the sentence has to say so. It used to read
        # "there is nothing to compare the pointer against", which describes the checker's problem and not
        # the product's: an app whose pointer says 2.7.14 while no release carries that version tells its
        # users an update is available and then has nothing to give them. Measured 2026-12-24 on
        # alhayat-789.pages.dev/version.json: versionName 2.7.14, versionCode 20714, and no
        # alhayat-android-v release at all. The verdict is the same exit (2, a red) because the colour was
        # already right; only the words were wrong.
        print('NO CHECK: the pointer names %s %s, and %s has no published release with a tag starting %r - '
              'so this pointer names a build that does not exist. An app reading it tells its users an '
              'update is available and there is nothing to download: publish the release that carries this '
              'version, or move the pointer back to the version that is published.'
              % (args.pointer, _pointer_version(pointer), args.repo, args.tag_prefix))
        return 2

    print('compared against %d published %s release(s) in %s:' % (len(releases), args.tag_prefix or '', args.repo))
    match = None
    for rel in releases:
        tag = rel.get('tag_name') or ''
        tv = tag_version(tag, args.tag_prefix)
        for asset in rel.get('assets') or []:
            name = asset.get('name') or ''
            if not name.lower().endswith(args.asset_suffix):
                continue
            try:
                sha, how = asset_sha(asset, token)
            except Exception as exc:
                print('  %-28s %-24s could not be hashed (%s)' % (tag, name, exc))
                continue
            sha_ok = sha == p_sha
            ver_ok = version_agrees(tv, p_ver)
            print('  %-28s %-24s version %-8s %s bytes  sha256 %s' % (tag, name, tv, asset.get('size'), sha))
            print('    pointer versionName %s vs tag %s -> %s ; pointer sha256 -> %s%s'
                  % (p_ver, tv, 'match' if ver_ok else 'DIFFERS', 'match' if sha_ok else 'DIFFERS',
                     '' if how != 'api digest' else ' (compared on the API digest)'))
            if sha_ok and ver_ok and match is None:
                match = (tag, name, sha)
            elif sha_ok and not ver_ok:
                print('    NOTE: the bytes match but the tag says version %s and the pointer says %s'
                      % (tv, p_ver))

    if match:
        print('PASS: %s %s is published and carries exactly the bytes the pointer names (%s)'
              % (match[0], match[1], match[2]))
        return 0

    print('FAIL: no published release carries the bytes the pointer names.')
    print('      the pointer offers versionName %s versionCode %s sha256 %s' % (p_ver, p_code, p_sha))
    print('      a phone following that banner installs a build nobody published')
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
