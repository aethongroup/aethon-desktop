#!/usr/bin/env bash
# A pointer check must find the release the pointer names, however old it is.
#
# Measured 2026-12-24: alhayat-789.pages.dev/version.json names 2.7.14 and alhayat-android-v2.7.14 was
# published six days earlier, carrying exactly the bytes the pointer promises - and the check called it a
# pointer to a build that does not exist, because it listed releases five pages deep and this repository has
# passed eighteen hundred. The rooms lane went to create the release the check said was missing and GitHub
# refused the tag as already existing.
#
# The fix is a read by tag, which no number of later releases can push out of view. This fixture pins that:
# the listing is stubbed to hold ONLY recent releases (so the old path finds nothing), the tag read is
# stubbed to answer the old release, and the check must find it and pass.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
python3 - "$ROOT" <<'PY'
import importlib.util, io, json, sys
root = sys.argv[1]
spec = importlib.util.spec_from_file_location('cup', root + '/tools/release/check-update-pointer.py')
cup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cup)

OLD = {'tag_name': 'alhayat-android-v2.7.14', 'draft': False, 'published_at': '2026-12-18T22:03:48Z',
       'assets': [{'name': 'AlHayat-2.7.14.apk', 'size': 1350430,
                   'digest': 'sha256:29a5040ab4a31f13f96de9d187da8bbde15f0b4a90d0822ff06c08d3f81250cb',
                   'browser_download_url': 'https://example.invalid/AlHayat-2.7.14.apk'}]}
RECENT = [{'tag_name': 'alhayat-android-v9.9.%d' % i, 'draft': False, 'assets': []} for i in range(100)]

seen = []
def fake_fetch(url, token=None):
    seen.append(url)
    if '/releases/tags/' in url:
        return json.dumps(OLD).encode()
    if '/releases?' in url:
        return json.dumps(RECENT if url.endswith('page=1') else []).encode()
    return b'{}'

def fake_fetch_with_link(url, token=None):
    seen.append(url)
    if '/releases?' in url:
        if url.endswith('page=1'):
            # The list says how long it is in the Link header, and this one says one page.
            return json.dumps(RECENT).encode(), '<https://api.github.com/repos/x/releases?per_page=100&page=1>; rel="last"'
        return b'[]', ''
    return b'{}', ''

# BOTH READERS ARE STUBBED. The listing reads fetch_with_link (the Link header is the only place a
# paginated list says how long it is) and the tag read reads fetch. Patching only fetch left the
# listing talking to api.github.com, so the fixture was measuring the network: it failed with
# HTTP 401 in the lane and inside the gate, and it would have passed on a machine with a token -
# a fixture whose verdict depends on the machine is not a fixture.
cup.fetch = fake_fetch
cup.fetch_with_link = fake_fetch_with_link
rel = cup.release_by_tag('aethongroup/aethon-desktop', 'alhayat-android-v2.7.14', 'x')
if not rel or rel.get('tag_name') != 'alhayat-android-v2.7.14':
    print('FAIL: the tag read did not find a release the listing cannot see - this is the 2026-12-24 false red')
    sys.exit(1)
if not any('/releases/tags/alhayat-android-v2.7.14' in u for u in seen):
    print('FAIL: the tag read did not ask for the tag itself, so it is still reading a window: %r' % (seen[:3],))
    sys.exit(1)
# and the listing, on its own, does NOT contain it - the case this fixture exists for
listed = cup.published_releases('aethongroup/aethon-desktop', 'alhayat-android-v-', 'x')
if any(r.get('tag_name') == 'alhayat-android-v2.7.14' for r in listed):
    print('FAIL: the fixture is not testing what it claims - the stubbed listing already holds the old release')
    sys.exit(1)
print('PASS: a release the listing cannot see is found by its tag, which is what makes an old pointer true')

# THE PLANTED TRUNCATION. A list that never names a last page and never runs out is the case the
# backstop exists for: the reader must refuse loudly rather than stop at its own ceiling and call
# what it saw the whole list. This plants exactly that and requires the refusal.
calls = {'n': 0}
def endless(url, token=None):
    calls['n'] += 1
    return json.dumps(RECENT).encode(), ''
cup.fetch_with_link = endless
try:
    cup.published_releases('aethongroup/aethon-desktop', 'alhayat-android-v-', 'x')
except SystemExit as e:
    if 'COULD-NOT-RUN' not in str(e):
        print('FAIL: an endless list refused without saying COULD-NOT-RUN: %s' % e)
        sys.exit(1)
    print('PASS: an endless list refuses at the backstop after %d page(s) instead of calling a window the world' % calls['n'])
else:
    print('FAIL: an endless list was read to the end and reported as complete - the ceiling is silent again')
    sys.exit(1)
PY
