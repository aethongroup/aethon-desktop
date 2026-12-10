#!/usr/bin/env python3
"""Has the previous run of this workflow also quarantined? A quarantine may not become permanent.

Two quarantined runs in a row is not contention any more: either the threshold is wrong or this
machine cannot measure timing at all, and the row has to go back to being a failure rather than
absorbing itself forever. A third state that everything lands in is a fourth way of being ignored.

Exit 0: the previous completed run was not quarantined, so this run may quarantine its row.
Exit 1: it was, so this one may not. Also exit 1 when the answer cannot be read at all - a check that
        cannot run must not quietly keep the state alive.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request

repo = os.environ.get('GITHUB_REPOSITORY', '')
token = os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN') or ''
cur = os.environ.get('GITHUB_RUN_ID', '')
wf = os.environ.get('QUARANTINE_WORKFLOW', 'almahdy-android.yml')

if not repo or not token:
    print('quarantine: the previous runs cannot be read (no repository or no token), so the streak '
          'is unknown and the row goes red rather than being quarantined again')
    sys.exit(1)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def api(path):
    r = urllib.request.Request('https://api.github.com' + path,
                               headers={'Authorization': 'Bearer ' + token,
                                        'Accept': 'application/vnd.github+json'})
    with urllib.request.urlopen(r, timeout=30) as resp:
        return json.loads(resp.read().decode())


def log_text(run_id):
    """The run's log, fetched the way the API serves it: a redirect to a signed URL that must be
    fetched WITHOUT the token."""
    r = urllib.request.Request('https://api.github.com/repos/%s/actions/runs/%s/logs' % (repo, run_id),
                               headers={'Authorization': 'Bearer ' + token})
    opener = urllib.request.build_opener(NoRedirect)
    try:
        opener.open(r, timeout=30)
        return ''
    except urllib.error.HTTPError as e:
        if e.code not in (301, 302, 303, 307, 308):
            return ''
        loc = e.headers.get('Location')
    if not loc:
        return ''
    with urllib.request.urlopen(loc, timeout=60) as resp:
        return resp.read().decode('utf-8', 'replace')


try:
    runs = api('/repos/%s/actions/workflows/%s/runs?status=completed&per_page=6' % (repo, wf))
except Exception as e:                                  # noqa: BLE001
    print('quarantine: the previous runs could not be listed (%s), so the streak is unknown and the '
          'row goes red' % e)
    sys.exit(1)

def printed_quarantine(text):
    """Was QUARANTINED printed as this run's verdict, rather than sitting in the script the log echoes?

    GitHub's log carries the step's own script source as well as its output, and that source contains
    the words "VERDICT: QUARANTINED" - so a substring search found a quarantine in every run, including
    runs that failed outright, and refused the quarantine every time (run 48439354709, which never
    quarantined anything). The echoed source is printed with colour codes and the output is not, and a
    verdict is a line that begins with it, so both are required.
    """
    for line in text.splitlines():
        if '\x1b' in line:
            continue
        m = re.match(r'^\S+Z\s+(.*)$', line)
        body = (m.group(1) if m else line).strip()
        if body.startswith('VERDICT: QUARANTINED'):
            return True
    return False


for run in runs.get('workflow_runs', []):
    if str(run.get('id')) == str(cur):
        continue
    text = log_text(run.get('id'))
    if printed_quarantine(text):
        print('quarantine: the previous completed run %s was quarantined too, so this row goes back to '
              'being a failure - two in a row means the threshold is wrong or this machine cannot '
              'measure timing' % run.get('id'))
        sys.exit(1)
    print('quarantine: the previous completed run %s was not quarantined, so one quarantine is allowed'
          % run.get('id'))
    sys.exit(0)

print('quarantine: no earlier completed run to compare against, so one quarantine is allowed')
sys.exit(0)
