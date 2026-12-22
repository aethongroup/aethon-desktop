#!/usr/bin/env python3
"""A feed lag is only a number when the generation that named the version succeeded.

    feed-lag.py --product forge --version 1.0.57 --tag forge-desktop-v1.0.57

Prints one row in the shape feed-lag.log uses, or refuses with COULD-NOT-MEASURE.

WHY THIS EXISTS. On 2026-12-22 two lags were recorded by hand while the generator was failing - FORGE 1.0.57
(46 min) and Room 1.5.75 (134-164 min). Both numbers were real arithmetic and both were the wrong quantity:
they measured how long a broken queue took, not how long the feed takes. A number in a log outlives the
sentence around it, so the arithmetic has to refuse rather than explain.

The rule, and it is the whole script: a lag is printed only when the generation that named the version came
from a downloads-page.yml run that COMPLETED SUCCESS, and no run between the release and that generation was
cancelled or failed. Anything else is COULD-NOT-MEASURE, with the runs named.
"""
import argparse
import datetime as dt
import json
import os
import subprocess
import sys

WORKFLOW = 'downloads-page.yml'
FEED = 'https://datum-dl.pages.dev/version/%s/windows'


def gh(path):
    tok = os.environ.get('GITHUB_TOKEN') or os.environ.get('RELEASE_TOKEN')
    if not tok:
        print('COULD-NOT-MEASURE: no token in the environment, so the generator runs cannot be read')
        sys.exit(3)
    out = subprocess.run(['curl', '-sS', '-H', 'Authorization: Bearer ' + tok,
                          '-H', 'Accept: application/vnd.github+json',
                          'https://api.github.com/repos/aethongroup/aethon-desktop' + path],
                         capture_output=True, text=True)
    if out.returncode != 0:
        print('COULD-NOT-MEASURE: the GitHub API could not be read (%s)' % out.stderr.strip())
        sys.exit(3)
    try:
        return json.loads(out.stdout)
    except ValueError:
        print('COULD-NOT-MEASURE: the GitHub API answered something that is not JSON')
        sys.exit(3)


def parse(ts):
    return dt.datetime.strptime(ts, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=dt.timezone.utc)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--product', required=True)
    ap.add_argument('--version', required=True)
    ap.add_argument('--tag', required=True)
    ap.add_argument('--feed-url')
    a = ap.parse_args()

    feed_url = a.feed_url or FEED % a.product
    feed = subprocess.run(['curl', '-sS', '--max-time', '20', feed_url], capture_output=True, text=True)
    if feed.returncode != 0 or not feed.stdout.strip():
        print('COULD-NOT-MEASURE: the feed did not answer (%s)' % feed.stderr.strip())
        return 3
    try:
        row = json.loads(feed.stdout)
    except ValueError:
        print('COULD-NOT-MEASURE: the feed answered something that is not JSON')
        return 3
    if str(row.get('version')) != a.version:
        print('COULD-NOT-MEASURE: the feed answers %s, not %s, so there is no lag to measure yet'
              % (row.get('version'), a.version))
        return 3
    generated = row.get('generated')
    if not generated:
        print('COULD-NOT-MEASURE: the feed row carries no generation stamp, so no run can be tied to it')
        return 3
    rel = gh('/releases/tags/' + a.tag)
    if rel.get('draft') or not rel.get('published_at'):
        print('COULD-NOT-MEASURE: release %s is not published' % a.tag)
        return 3
    published = parse(rel['published_at'])
    named_at = dt.datetime.strptime(generated, '%Y-%m-%dT%H:%M:%S.%fZ').replace(tzinfo=dt.timezone.utc)

    runs = []
    page = 1
    while page <= 3:
        got = gh('/actions/workflows/%s/runs?per_page=100&page=%d' % (WORKFLOW, page))
        batch = got.get('workflow_runs') or []
        runs += batch
        if not batch:
            break
        oldest = parse(batch[-1]['created_at'])
        if oldest < published - dt.timedelta(hours=6):
            break
        page += 1
    window = [r for r in runs
              if published - dt.timedelta(minutes=30) <= parse(r['created_at']) <= named_at + dt.timedelta(minutes=30)]
    window.sort(key=lambda r: r['created_at'])

    bad = [r for r in window if r['conclusion'] in ('cancelled', 'failure', 'timed_out', 'startup_failure')]
    good = [r for r in window if r['conclusion'] == 'success']
    lag = round((named_at - published).total_seconds() / 60.0, 1)

    def line(r):
        return '%s %s created %s ended %s' % (r['id'], r['conclusion'], r['created_at'], r['updated_at'])

    if bad:
        print('COULD-NOT-MEASURE: %d run(s) of %s between the release and the generation did not complete '
              'success, so any number here would measure the queue and not the feed. Runs: %s'
              % (len(bad), WORKFLOW, '; '.join(line(r) for r in bad)))
        return 3
    if not good:
        print('COULD-NOT-MEASURE: no successful %s run in the window that ends at the generation, so the '
              'generation cannot be tied to one' % WORKFLOW)
        return 3
    naming = good[-1]
    print('%s | %s %s | %s | %s named in the generation stamped %s | %s | GENERATOR: %s run %s succeeded, '
          'ending %s; no run in the window was cancelled or failed'
          % (dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), a.product, a.version,
             rel['published_at'], a.version, generated, lag, WORKFLOW, naming['id'], naming['updated_at']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
