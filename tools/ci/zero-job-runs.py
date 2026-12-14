#!/usr/bin/env python3
"""Runs that GitHub created but never gave a job to.

A workflow file GitHub refuses to load does not fail like a workflow: it produces a run with ZERO jobs, a
duration of 0.0 seconds, and a name that is the FILE PATH instead of the workflow's name. In a list of runs
that reads exactly like a red gate, which is how a gate that never ran stays invisible for hours.

The cheap discriminator is name == path, which needs no extra API call. Only those candidates get a jobs
call to confirm the count, so a scan of four repositories costs four requests plus a handful.

Usage: zero-job-scan.py [hours]      default 24
Exit:  0 nothing found, 1 zero-job run(s) found, 2 could not read the API.
"""
import datetime, json, os, re, sys, urllib.error, urllib.request

# THE LIST IS THE COVERAGE, and it is enumerated, not remembered. On 2026-12-14 the org had 33 repositories
# visible to the CI token; 18 of them carry a .github/workflows directory and the other 15 cannot hold a refused
# workflow file at all. All 18 are listed here, because a repository that is not listed is not scanned and its
# refused workflow files are invisible - a refused file produces no job, so no job can report that it did not
# run. If a repository is added to the org, it has to be added here in the same breath; the count printed by
# this script is the number of repositories actually scanned and never a claim about the org.
REPOS = [
    # the four the watch was written for
    'aethon-desktop', 'eon', 'orion-web', 'site-datum',
    # the rest of the org that has a .github/workflows directory (enumerated 2026-12-14)
    '.github', 'almahdy', 'bench-alhayat', 'datum-legal', 'datumhq', 'forge', 'forge-web-artifact',
    'lucid-desktop-agent', 'lucid-island', 'majlis-desktop', 'orion-os', 'overdrive', 'prism', 'sentrix',
]
# Without a .github/workflows directory, and therefore not scanned: aethon-android-keys, ai-spend, astra,
# bench, cortex, datum-design-directions, invalid-name-, kelmo, lucid, lucid-release-key, mahdy-server,
# majlis, nur-builders, nur-web, redline-downloads.


def token():
    # A runner has GITHUB_TOKEN; an agent box has the store helper. Both are read, and neither is printed.
    if os.environ.get('GITHUB_TOKEN'):
        return os.environ['GITHUB_TOKEN']
    path = os.path.expanduser('~/.git-credentials')
    if os.path.exists(path):
        for line in open(path):
            m = re.match(r'https://([^:]+):([^@]+)@github\.com', line.strip())
            if m:
                return m.group(2)
    return os.environ.get('GITHUB_TOKEN')


def get(url, tok):
    req = urllib.request.Request(url, headers={
        'Authorization': 'Bearer ' + tok,
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'zero-job-scan',
    })
    return json.load(urllib.request.urlopen(req, timeout=20))


def main():
    hours = int(sys.argv[1]) if len(sys.argv) > 1 else 24
    tok = token()
    if not tok:
        print('COULD-NOT-RUN: no GitHub token found', file=sys.stderr)
        return 2
    cutoff = datetime.datetime.utcnow() - datetime.timedelta(hours=hours)
    scanned, candidates, errors = 0, [], 0
    for repo in REPOS:
        # Paginate: a busy morning puts more than a hundred runs inside a day, and a one-page scan would
        # quietly miss the oldest of them - the same "a window that does not cover what it claims" defect
        # this script exists to catch.
        for page in (1, 2, 3, 4, 5, 6):
            try:
                runs = get('https://api.github.com/repos/aethongroup/%s/actions/runs?per_page=100&page=%d' % (repo, page), tok)
            except urllib.error.HTTPError as e:
                print('could not read %s runs page %d: HTTP %s' % (repo, page, e.code), file=sys.stderr)
                errors += 1
                break
            batch = runs.get('workflow_runs', [])
            if not batch:
                break
            oldest = None
            for r in batch:
                created = datetime.datetime.strptime(r['created_at'], '%Y-%m-%dT%H:%M:%SZ')
                oldest = created if oldest is None else min(oldest, created)
                if created < cutoff:
                    continue
                scanned += 1
                if r['name'] == r['path']:
                    candidates.append((repo, r['id'], r['name'], r['path'], r['head_sha'][:7], r['created_at']))
            if oldest is not None and oldest < cutoff:
                break
    found = []
    for repo, rid, name, path, sha, created in candidates:
        try:
            n = len(get('https://api.github.com/repos/aethongroup/%s/actions/runs/%d/jobs' % (repo, rid), tok).get('jobs', []))
        except urllib.error.HTTPError:
            errors += 1
            continue
        if n == 0:
            found.append((repo, rid, name, path, sha, created))
    print('scanned %d run(s) from the last %dh across %s; %d named by file path'
          % (scanned, hours, ', '.join(REPOS), len(candidates)))
    if not found:
        print('no zero-job runs: every workflow that ran, loaded')
        return 1 if errors else 0
    print('ZERO-JOB RUNS (%d) - a workflow file GitHub refused, not a failing gate:' % len(found))
    for repo, rid, name, path, sha, created in sorted(found, key=lambda x: x[5]):
        print('  %s  run %s  %s  %s  %s' % (repo, rid, created, sha, path))
        print('     https://github.com/aethongroup/%s/actions/runs/%d' % (repo, rid))
    return 1


if __name__ == '__main__':
    sys.exit(main())
