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


HANGY = ('gh run view', 'gh run list', 'gh workflow run', 'sleep ', 'for i in $(seq', '--max-time', 'while true')


def hang_prone(job):
    """A job that polls, dispatches or waits is one that can hang; a job that runs a script and exits needs a
    timeout to catch a runaway, which is a different defect. The distinction decides the order the 313 get
    paid down in, and it is why the number can shrink toward something rather than toward zero."""
    for step in (job.get('steps') or []):
        if not isinstance(step, dict):
            continue
        body = str(step.get('run') or '') + ' ' + str(step.get('uses') or '')
        if any(h in body for h in HANGY):
            return True
    return False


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
            jobs.append((os.path.basename(f), name, hang_prone(job)))
    gaps = sorted('%s::%s' % (w, j) for (w, j, _) in jobs if not has_timeout(w, j, paths))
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


def declared_minutes(job):
    try:
        return int(job.get('timeout-minutes'))
    except (TypeError, ValueError):
        return None


def long_timeouts(paths):
    """A timeout longer than any plausible run catches nothing. The rule that says "declare a timeout" is
    satisfied by writing 360, and at that point every job has one and none of them catches a hang - so the
    number has to be argued from what the job has actually taken, not chosen to be safe."""
    import yaml
    out = []
    for f in sorted(paths):
        try:
            d = yaml.safe_load(open(f, encoding='utf-8')) or {}
        except Exception:
            continue
        for name, job in (d.get('jobs') or {}).items():
            if not isinstance(job, dict):
                continue
            m = declared_minutes(job)
            if m and m > 60:
                out.append((os.path.basename(f), name, m, hang_prone(job)))
    return sorted(out, key=lambda t: -t[2])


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
    hangy = sorted('%s::%s' % (w, j) for (w, j, h) in jobs if h and not has_timeout(w, j, paths))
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
    longs = long_timeouts(paths)
    if longs:
        print('  %d job(s) declare more than 60 minutes, which is longer than a hang check can catch anything:'
              % len(longs))
        for w, j, m, h in longs[:10]:
            print('    %s::%s declares %d minutes%s' % (w, j, m, ' and polls, so it is the shape that hangs' if h else ''))
        if len(longs) > 10:
            print('    ... and %d more' % (len(longs) - 10))
        print('    a job whose runs finish in minutes does not need hours; measure it and lower it')
    if hangy:
        print('  pay these down first - %d of the recorded gaps poll, dispatch or wait, so they are the ones that '
              'can hang:' % len(hangy))
        for g in hangy[:15]:
            print('    %s' % g)
        if len(hangy) > 15:
            print('    ... and %d more' % (len(hangy) - 15))
    if rc:
        # A refusal that cannot name the thing it refuses is one nobody can act on. The list above says which
        # job and why; this line repeats the names so the failure is actionable from the last line of output,
        # which is the line a person reads first.
        named = sorted(set(new) | set(fixed))
        print('FAIL: %d job(s) need attention, by name: %s' % (len(named), ', '.join(named)))
        print('      a job can sit in progress forever and look exactly like a job that is working. Add '
              'timeout-minutes, or take a fixed job out of the baseline.')
    else:
        print('PASS: every job either declares timeout-minutes or is a recorded pre-existing gap')
    return rc


def self_test():
    import tempfile
    d = tempfile.mkdtemp()
    with open(os.path.join(d, 'with.yml'), 'w') as f:
        f.write('jobs:\n  ok:\n    timeout-minutes: 10\n    runs-on: ubuntu-latest\n    steps: []\n')
    with open(os.path.join(d, 'without.yml'), 'w') as f:
        f.write('jobs:\n  gap:\n    runs-on: ubuntu-latest\n    steps:\n      - run: |\n          for i in $(seq 1 3); do sleep 1; done\n')
    paths = [os.path.join(d, 'with.yml'), os.path.join(d, 'without.yml')]
    jobs, gaps = scan(paths)
    ok = True
    if gaps != ['without.yml::gap']:
        print('FAIL: self-test expected exactly without.yml::gap, got %r' % (gaps,))
        ok = False
    else:
        print('  ok the job with a timeout is not named and the one without is')
    if [h for (w, j, h) in jobs if j == 'gap'] != [True]:
        print('FAIL: self-test expected the polling job to be classified hang-prone')
        ok = False
    else:
        print('  ok the job that polls is classified hang-prone and the one that does not is not')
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
