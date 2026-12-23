#!/usr/bin/env python3
"""Every android family the feed publishes has a row in apk-behind-sites.tsv.

apk-behind-fleet.sh can only check the families its file names. A family that publishes an APK and is not in
that file is not "fine" - it is not looked at, and nothing in the output says so. The TSV header has said this
since it was written ("a product that is not in this file is a product nobody is watching, and the fleet reads
that as NOT MEASURED"); this is the check that makes the sentence true on every run instead of when someone
reads the header.

Measured 2026-12-14, before this existed: the feed published android for 14 families and the TSV carried 11
rows. cortex-full/android, ferry/android and orion/android had no row at all, so no packaged-stamp comparison
ever read them.

Exit: 0 every family has a row, 1 a family is missing a row (named), 3 the feed could not be read.
"""
import argparse
import json
import sys
import urllib.error
import time
import urllib.request

FEED = 'https://datum-dl.pages.dev/versions.json'
TSV = 'tools/release/apk-behind-sites.tsv'


def families_in_tsv(path):
    """The family column, first column, comments and blank lines skipped - the same rule the fleet script uses."""
    fams = set()
    with open(path, encoding='utf-8') as fh:
        for line in fh:
            if not line.strip() or line.lstrip().startswith('#'):
                continue
            fams.add(line.split('\t')[0].strip())
    return fams


def android_families(feed):
    """Every product the feed publishes with an android platform, as <product>-android."""
    out = set()
    for name, row in (feed.get('products') or {}).items():
        platforms = row.get('platforms') or {}
        if 'android' in platforms:
            out.add('%s-android' % name)
    return out


def read_feed(url):
    # A User-Agent is not optional: Cloudflare answers urllib's default one with 403, which would make this
    # check COULD-NOT-RUN on every run while curl and a browser read the same URL fine.
    # AND A CACHE-BUSTER, for the same reason every other feed reader here has one: the edge serves a
    # versions.json for minutes, and this check decides which families publish an APK from that body. A body
    # from an older generation would name a family set that is not the one being published now - the ninth
    # shape of the vintage defect, caught in the sweep main asked for on 2026-12-23 and closed before it fired.
    if '?' not in url:
        url = '%s?cb=%d' % (url, int(time.time()))
    req = urllib.request.Request(url, headers={'User-Agent': 'apk-behind-coverage/1.0 (+aethon-desktop CI)',
                                               'Cache-Control': 'no-cache'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def check(feed, tsv_path):
    have = families_in_tsv(tsv_path)
    want = android_families(feed)
    missing = sorted(want - have)
    extra = sorted(f for f in have - want if not f.startswith(('redline-', 'stash-')))
    return want, have, missing, extra


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--feed', default=FEED, help='feed URL, or a file path for a fixture')
    ap.add_argument('--sites', default=TSV)
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()

    if a.self_test:
        return self_test(a.sites)

    try:
        feed = json.load(open(a.feed)) if a.feed.startswith('/') else read_feed(a.feed)
    except (urllib.error.URLError, OSError, ValueError) as e:
        print('COULD-NOT-RUN: the feed at %s could not be read (%s), so which families publish an APK is unknown' % (a.feed, e))
        return 3

    want, have, missing, extra = check(feed, a.sites)
    print('the feed publishes android for %d family(ies); %s names %d' % (len(want), a.sites, len(have)))
    if missing:
        print('FAIL: %d android family(ies) the feed publishes have no row in %s, so nothing checks whether' % (len(missing), a.sites))
        print('      their published APK packages the web their site serves:')
        for f in missing:
            print('        %s' % f)
        print('      Add a row with the family, its site (a dash and the reason if it serves no build) and its owner.')
        return 1
    if extra:
        print('note: %d row(s) name a family the feed no longer publishes android for: %s' % (len(extra), ' '.join(extra)))
        print('      Not a failure - a family can stop shipping - but the row is now a check on nothing.')
    print('PASS: every android family the feed publishes has a row')
    return 0


def self_test(tsv):
    """The cases, and each refusal is proved by a run where it is not allowed to fire."""
    import os
    import tempfile
    tmp = tempfile.mkdtemp()
    cases = []

    def feed(path, products):
        with open(path, 'w') as fh:
            json.dump({'products': {p: {'platforms': {'android': {'version': '1'}}} for p in products}}, fh)
        return path

    def tsvfile(path, fams):
        with open(path, 'w') as fh:
            fh.write('# comment\n\n')
            for f in fams:
                fh.write('%s\thttps://example.invalid\tLABEL\tLANE\n' % f)
        return path

    # 1. complete: every family has a row
    f1 = feed(os.path.join(tmp, 'f1.json'), ['nur', 'cortex'])
    t1 = tsvfile(os.path.join(tmp, 't1.tsv'), ['nur-android', 'cortex-android'])
    cases.append(('complete is a pass', f1, t1, 0, 'PASS'))

    # 2. a family with no row fails and is named
    f2 = feed(os.path.join(tmp, 'f2.json'), ['nur', 'cortex', 'ferry'])
    cases.append(('a family with no row fails', f2, t1, 1, 'ferry-android'))

    # 3. a product with no android platform is not a family
    f3 = feed(os.path.join(tmp, 'f3.json'), ['nur'])
    with open(f3) as fh:
        d = json.load(fh)
    d['products']['nur']['platforms'] = {'windows': {'version': '1'}}
    with open(f3, 'w') as fh:
        json.dump(d, fh)
    # a product with no android platform is not a family: nothing is missing, and the rows for families that
    # are no longer published are a note, not a failure
    cases.append(('a product with no android platform is not a family', f3, t1, 0, 'PASS'))

    # 4. an unreadable feed is COULD-NOT-RUN, never a pass
    cases.append(('an unreadable feed cannot run', os.path.join(tmp, 'nope.json'), t1, 3, 'COULD-NOT-RUN'))

    ok = 0
    for name, f, t, want_rc, want_text in cases:
        import io
        from contextlib import redirect_stdout
        buf = io.StringIO()
        try:
            with redirect_stdout(buf):
                try:
                    feed_data = json.load(open(f))
                except (OSError, ValueError):
                    feed_data = None
                if feed_data is None:
                    print('COULD-NOT-RUN: the feed at %s could not be read, so which families publish an APK is unknown' % f)
                    rc = 3
                else:
                    _want, _have, missing, _extra = check(feed_data, t)
                    if missing:
                        print('FAIL: %d android family(ies) the feed publishes have no row:' % len(missing))
                        for m in missing:
                            print('        %s' % m)
                        rc = 1
                    else:
                        print('PASS: every android family the feed publishes has a row')
                        rc = 0
        except Exception as e:  # noqa: BLE001 - a case that throws is a failed case, not a crash
            print('case threw: %s' % e)
            rc = 99
        out = buf.getvalue()
        if rc == want_rc and want_text in out:
            ok += 1
            print('self-test ok: %s' % name)
        else:
            print('self-test FAIL: %s (wanted exit %s and %r, got exit %s)' % (name, want_rc, want_text, rc))
            print('   %s' % out.replace('\n', '\n   ').strip())
    print('self-test: %d/%d' % (ok, len(cases)))
    return 0 if ok == len(cases) else 1


if __name__ == '__main__':
    sys.exit(main())
