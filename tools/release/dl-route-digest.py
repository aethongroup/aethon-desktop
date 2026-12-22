#!/usr/bin/env python3
"""Compare the /latest table the release feed resolves with the table the Worker is serving.

The router's static /latest rules are only as fresh as the last deploy that wrote them, and a
release does not deploy by itself. On 2026-12-11 the router deploy ran 19 times between 15:43Z and
22:14Z without succeeding once, so every release published in that window was served by the build
before it for hours, and nothing said so. A dispatch per release is a hope: it can be cancelled by
a newer arrival in the concurrency queue, and it fails when the deploy fails.

This is the loop that makes it not matter. It computes the table the release feed resolves, asks
the Worker what it actually answers for every route in it, and compares the two as digests. When
they differ, the workflow deploys. When they agree, the run is green and says both digests, so a
green line is evidence rather than silence.

What it compares, exactly:
  feed     every /latest/<product>/<os> rule the generator writes for the Worker's own table, cut
           from the release feed by the same resolver the deploy uses. Not /version: that is the
           resolver's live answer, and comparing the Worker with it would compare two live answers
           with each other instead of with the releases.
  serving  the Location the Worker answers for each of those routes, asked without following it.

Exit 0 when the two tables agree, 1 when they differ, 3 when neither could be measured. A read that
did not answer is never an answer: if no route answers, this stops and says so rather than reporting
agreement or disagreement it does not have.
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request

UA = {'User-Agent': 'curl/8.5.0', 'Accept': '*/*'}
WORKER = 'https://aethon-dl.aethongroup.workers.dev'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def location(url, timeout=25):
    """(status, Location, error) for a URL, never following it."""
    opener = urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(url, headers=UA, method='HEAD')
    try:
        with opener.open(req, timeout=timeout) as r:
            return r.status, r.headers.get('Location'), None
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get('Location'), None
    except Exception as e:
        return None, None, str(e)[:120]


def feed_table(scratch):
    """The /latest rules the generator writes for the Worker's own table, route -> target."""
    out = os.path.join(scratch, 'feed')
    assets = os.path.join(scratch, 'public')
    here = os.path.dirname(os.path.abspath(__file__))
    gen = os.path.join(here, 'derive-downloads.mjs')
    # This generation is a throwaway: it exists to read the /latest table the generator writes, and
    # nothing it produces is ever served. --publishes-nothing is that declaration by name. It used to pass
    # a bare --allow-dropped-fields, which the generator has refused since 2026-12-22 (exit 2, "a bare flag
    # cannot say what it lost"), and the same refusal redded downloads-page and four other workflows the
    # same night. A probe that publishes nothing does not have to license a field drop at all.
    cmd = ['node', gen, '--out', out, '--assets', assets, '--publishes-nothing']
    proc = subprocess.run(cmd, capture_output=True, text=True)
    rules = os.path.join(assets, '_redirects')
    if proc.returncode != 0 or not os.path.exists(rules):
        why = (proc.stderr or proc.stdout or '').strip().splitlines()
        return None, 'the generator did not write a table (exit %d): %s' % (proc.returncode, why[-1] if why else 'no output')
    table = {}
    with open(rules, encoding='utf-8') as fh:
        for line in fh:
            parts = line.split()
            if len(parts) >= 3 and parts[0].startswith('/latest/') and parts[2] == '302':
                table[parts[0]] = parts[1]
    if not table:
        return None, 'the generator wrote no /latest rule, so there is no table to compare'
    return table, None


def digest(pairs):
    body = '\n'.join('%s %s' % (k, pairs[k]) for k in sorted(pairs)) + '\n'
    return hashlib.sha256(body.encode()).hexdigest()[:12]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--github-output', default='', help='file to write differs=true|false to')
    ap.add_argument('--show', type=int, default=6, help='how many differing rows to print')
    args = ap.parse_args()

    with tempfile.TemporaryDirectory() as scratch:
        feed, why = feed_table(scratch)
    if feed is None:
        print('COULD-NOT-RUN: %s' % why)
        return 3

    serving = {}
    unreadable = []
    for route in sorted(feed):
        status, loc, err = location(WORKER + route)
        if err or status not in (301, 302, 307, 308) or not loc:
            unreadable.append('%s (answered %s%s)' % (route, status, ', ' + err if err else ''))
            continue
        serving[route] = loc

    print('feed digest:    %s  (%d route(s) the release feed resolves)' % (digest(feed), len(feed)))
    if serving:
        print('serving digest: %s  (%d route(s) the Worker answers)' % (digest(serving), len(serving)))
    if unreadable:
        print('could not read: %d route(s), the first %d:' % (len(unreadable), min(3, len(unreadable))))
        for u in unreadable[:3]:
            print('  ' + u)
    if not serving:
        print('COULD-NOT-RUN: the Worker answered none of the %d routes, so neither agreement nor disagreement was measured' % len(feed))
        return 3

    differing = [r for r in sorted(feed) if r in serving and feed[r] != serving[r]]
    missing = [r for r in sorted(feed) if r not in serving]
    differs = bool(differing or missing or unreadable)
    print('differing:      %d route(s)%s' % (len(differing) + len(missing), '' if not differs else ' - the Worker is not serving what the feed resolves'))
    for r in (differing + missing)[:args.show]:
        print('  %s' % r)
        print('    feed resolves: %s' % feed[r])
        print('    Worker serves: %s' % serving.get(r, '(nothing readable)'))

    if args.github_output:
        with open(args.github_output, 'a', encoding='utf-8') as fh:
            fh.write('differs=%s\n' % ('true' if differs else 'false'))
    return 1 if differs else 0


if __name__ == '__main__':
    sys.exit(main())
