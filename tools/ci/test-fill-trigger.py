#!/usr/bin/env python3
"""The borrowed trigger, proved without touching the API.

WHY. i18n-route-fill.yml has a 00:20Z cron that has never fired (five slots, zero scheduled runs, while six
other scheduled workflows in this repository ran in the same window on 2026-12-22), so its trigger is borrowed
from nur-apk-behind.yml's own cron. A borrowed trigger has two ways to go wrong and both are silent: it can
dispatch at every hour the donor runs, or it can dispatch a second fill beside the cron the day that cron starts
working. Both are a fill that spends the shared pool twice.

WHAT THIS DOES. It reads the dispatch step's own shell out of the workflow file and runs it against a stub gh
and a stub date, so the case is the shipped script and not a copy of it. Three cases: outside the midnight hour
nothing is dispatched; inside it, with a fill run in the last six hours, nothing is dispatched; inside it with no
recent run, exactly one dispatch.

Exit 0 every case passed; 1 a case failed; 3 the workflow was read but the job or its step is not in it.
Usage: tools/ci/test-fill-trigger.py [.github/workflows/nur-apk-behind.yml]
"""
import os
import subprocess
import sys
import tempfile
import yaml

path = sys.argv[1] if len(sys.argv) > 1 else '.github/workflows/nur-apk-behind.yml'
try:
    wf = yaml.safe_load(open(path, encoding='utf-8'))
except Exception as e:
    print('could not read %s: %s' % (path, e))
    sys.exit(1)
job = (wf.get('jobs') or {}).get('fill-at-the-pool-reset')
if not job:
    print('%s has no fill-at-the-pool-reset job, so there is no borrowed trigger to test' % path)
    sys.exit(3)
steps = job.get('steps') or []
script = next((s.get('run') for s in steps if s.get('run')), None)
if not script:
    print('the job has no shell step, so there is nothing to run')
    sys.exit(3)
print('read %s: job fill-at-the-pool-reset, %d step(s), script %d characters' % (path, len(steps), len(script)))

GH = """#!/bin/sh
# stub gh: logs what it was asked, answers the run list with the count the case sets
echo "gh $*" >> "$GH_LOG"
case "$*" in
  "run list"*) echo "${FAKE_RECENT:-0}" ;;
  "workflow run"*) echo "dispatched" >> "$GH_LOG" ;;
esac
exit 0
"""
DATE = """#!/bin/sh
# stub date: a fixed hour for +%H, a fixed instant otherwise
case "$*" in
  *%H*) echo "${FAKE_HOUR:-00}" ;;
  *) echo "2026-12-23T00:20:00Z" ;;
esac
"""

def run_case(name, hour, recent, want_dispatch):
    with tempfile.TemporaryDirectory() as d:
        for name_, body in (('gh', GH), ('date', DATE)):
            p = os.path.join(d, name_)
            open(p, 'w').write(body)
            os.chmod(p, 0o755)
        log = os.path.join(d, 'log')
        open(log, 'w').close()
        env = dict(os.environ, PATH=d + ':' + os.environ.get('PATH', ''), GH_LOG=log,
                   FAKE_HOUR=hour, FAKE_RECENT=str(recent), GITHUB_REPOSITORY='aethongroup/aethon-desktop')
        r = subprocess.run(['bash', '-c', script], capture_output=True, text=True, env=env)
        calls = open(log).read()
        dispatched = 'workflow run' in calls
        ok = r.returncode == 0 and dispatched == want_dispatch
        print(('ok   ' if ok else 'FAIL ') + name + ' -> exit %d, dispatched=%s' % (r.returncode, dispatched))
        if not ok:
            print('  stdout: ' + r.stdout.strip().replace('\n', ' | '))
            print('  stderr: ' + r.stderr.strip().replace('\n', ' | '))
        return ok

bad = 0
bad += not run_case('outside the midnight hour, nothing is dispatched', '03', 0, False)
bad += not run_case('midnight, a fill already ran in six hours, nothing is dispatched', '00', 2, False)
bad += not run_case('midnight, no fill in six hours, exactly one dispatch', '00', 0, True)
print('FAILED %d case(s)' % bad if bad else 'all 3 cases pass')
sys.exit(1 if bad else 0)
