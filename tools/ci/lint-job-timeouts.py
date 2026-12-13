#!/usr/bin/env python3
"""Every job must declare timeout-minutes.

A job with no timeout can sit in progress forever, and a run in progress looks exactly like a run working.
On 2026-12-13 that cost two hours and a stale feed: `feed-on-release` and `Download page and update feeds`
each hung on a dispatch step and nothing alerted, because neither run had failed - they were "in progress".

The rule is a gate, not a sweep: a job with no timeout-minutes is red and named. The 314 jobs that were
already without one when the rule was written are recorded in tools/ci/job-timeouts-baseline.json, so the
rule can only shrink: a new job without a timeout is red on the push that adds it, and a baseline entry that
has since gained a timeout is red until it is removed from the baseline. That is the same shape as the served
i18n debt record, for the same reason - a rule that reds on a hundred pre-existing cases gets switched off.

Usage:
  python3 tools/ci/lint-job-timeouts.py                # gate
  python3 tools/ci/lint-job-timeouts.py --self-test     # prove it can pass and fail
  python3 tools/ci/lint-job-timeouts.py --write-baseline
"""
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASELINE = os.path.join(ROOT, 'tools/ci/job-timeouts-baseline.json')


def scan(paths):
    """Returns (jobs, gaps) where gaps is a sorted list of "workflow::job" without timeout-minutes."""
    import yaml
    jobs = []
    for f in sorted(paths):
        try:
            d = yaml.safe_load(open(f, encoding='utf-8'))
        except Exception as e:
            print('FAIL: %s does not parse, so its jobs cannot be checked (%s)' % (os.path.basename(f), e))
            sys.exit(1)
        if not isinstance(d, dict) or not isinstance(d.get('jobs'), dict):
            continue
        for name, job in d['jobs'].items():
            if not isinstance(job, dict):
                continue
            jobs.append((os.path.basename(f), name))
    gaps = sorted('%s::%s' % (w, j) for (w, j) in jobs if not has_timeout(w, j, paths))
    return jobs, gaps


def has_timeout(workflow, job, paths):
    import yaml
    for f in paths:
        if os.path.basename(f) != workflow:
            continue
        d = yaml.safe_load(open(f, encoding='utf-8')) or {}
        j = (d.get('jobs') or {}).get(job) or {}
        return 'timeout-minutes' in j
    return False


def main():
    paths = glob.glob(os.path.join(ROOT, '.github/workflows/*.yml'))
    jobs, gaps = scan(paths)
    if '--write-baseline' in sys.argv:
        json.dump({'note': 'Jobs that had no timeout-minutes when this rule was written, on 2026-12-13. '
                           'This list may only shrink: fix a job, remove its line here.',
                   'count': len(gaps), 'jobs': gaps}, open(BASELINE, 'w'), indent=1)
        print('wrote baseline: %d job(s) without timeout-minutes, of %d job(s) in %d workflow(s)'
              % (len(gaps), len(jobs), len(glob.glob(os.path.join(ROOT, '.github/workflows/*.yml')))))
        return 0
    known = set()
    if os.path.exists(BASELINE):
        known = set(json.load(open(BASELINE)).get('jobs') or [])
    new = [g for g in gaps if g not in known]
    fixed = sorted(known - set(gaps))
    print('job timeouts: %d job(s) in %d workflow(s), %d without timeout-minutes, %d of those recorded'
          % (len(jobs), len(glob.glob(os.path.join(ROOT, '.github/workflows/*.yml'))), len(gaps),
             len(set(gaps) & known)))
    rc = 0
    for g in new:
        print('  NEW      %s has no timeout-minutes' % g)
        rc = 1
    for g in fixed:
        print('  FIXED    %s now has one - remove it from the baseline' % g)
        rc = 1
    if rc:
        print('FAIL: a job can sit in progress forever and look exactly like a job that is working. '
              'Add timeout-minutes, or record a pre-existing gap in the baseline.')
    else:
        print('PASS: every job either declares timeout-minutes or is a recorded pre-existing gap')
    return rc


def self_test():
    import tempfile
    d = tempfile.mkdtemp()
    with open(os.path.join(d, 'with.yml'), 'w') as f:
        f.write('jobs:\n  ok:\n    timeout-minutes: 10\n    runs-on: ubuntu-latest\n    steps: []\n')
    with open(os.path.join(d, 'without.yml'), 'w') as f:
        f.write('jobs:\n  gap:\n    runs-on: ubuntu-latest\n    steps: []\n')
    paths = [os.path.join(d, 'with.yml'), os.path.join(d, 'without.yml')]
    jobs, gaps = scan(paths)
    ok = True
    if gaps != ['without.yml::gap']:
        print('FAIL: self-test expected exactly without.yml::gap, got %r' % (gaps,))
        ok = False
    else:
        print('  ok the job with a timeout is not named and the one without is')
    if len(jobs) != 2:
        print('FAIL: self-test expected 2 jobs, got %d' % len(jobs))
        ok = False
    else:
        print('  ok both jobs were read, so a clean file is not clean because nothing was parsed')
    if not ok:
        sys.exit(1)
    print('self-test: the rule names the job that has no timeout, and passes the one that does')
    return 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    sys.exit(main())
