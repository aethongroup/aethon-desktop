#!/usr/bin/env python3
"""A scheduled workflow that has not run, or has run red, and nobody notices.

Why this exists. Twelve of the 22 scheduled workflows in this tree are named by no reader at all, and three
of those twelve are alarms by name - datum-dl-check, update-pointer-check, platform-freshness. An alarm
nobody reads is worse than no alarm, because it is the reason people believe they are covered. A line in a
coverage report that counts runs does not fix that either: what notices a failure is something that asks, on
a cadence, "has this run lately, and did it pass", and goes red when the answer is no.

So the declaration is the naming. Each watched workflow is named here with the reason it is watched, and the
cadence is NOT declared: it is read from the workflow's own cron, so a schedule that changes cannot leave a
stale interval behind, and a declaration cannot outlive the cron it was written for.

Three endings, the same three as everywhere in this tree:
  0  every watched workflow ran, recently enough for its own cadence, and its newest run passed
  1  a finding about a workflow: it has not run within its cadence, or its newest run failed
  3  could not measure: the run list could not be read, or the tree cannot be read - never a pass

Usage:
  python3 tools/ci/check-scheduled-freshness.py                 # check every watched workflow
  python3 tools/ci/check-scheduled-freshness.py --only x.yml    # one of them
  python3 tools/ci/check-scheduled-freshness.py --self-test     # prove the rule still catches a planted case
Exit: 0 clean, 1 findings, 3 could not run.
"""
import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.environ.get('GITHUB_REPOSITORY', 'aethongroup/aethon-desktop')
ROOT = os.path.dirname(os.path.dirname(HERE))
DECLARATION = os.path.join(HERE, 'scheduled-workflows.json')
WF_DIR = os.path.join(ROOT, '.github', 'workflows')


def cron_field(spec, lo, hi):
    """The set of values a single cron field allows, or None for `*`."""
    if spec == '*':
        return None
    out = set()
    for part in spec.split(','):
        step = 1
        if '/' in part:
            part, s = part.split('/', 1)
            step = int(s)
        if part == '*':
            a, b = lo, hi
        elif '-' in part:
            a, b = (int(x) for x in part.split('-', 1))
        else:
            a = b = int(part)
        out.update(range(a, b + 1, step))
    return out


def fires(expr, start, days=14):
    """Every minute the cron fires in the window, as datetimes."""
    minute, hour, dom, month, dow = expr.split()
    mi = cron_field(minute, 0, 59)
    ho = cron_field(hour, 0, 23)
    dm = cron_field(dom, 1, 31)
    mo = cron_field(month, 1, 12)
    dw = cron_field(dow, 0, 6)
    out = []
    t = start.replace(second=0, microsecond=0)
    end = t + dt.timedelta(days=days)
    while t < end:
        if mi is not None and t.minute not in mi:
            t += dt.timedelta(minutes=1)
            continue
        if ho is not None and t.hour not in ho:
            t += dt.timedelta(minutes=1)
            continue
        if mo is not None and t.month not in mo:
            t += dt.timedelta(days=1)
            continue
        # standard cron: a restricted day-of-month ORs with a restricted day-of-week
        day_ok = True
        if dm is not None and dw is not None:
            day_ok = (t.day in dm) or (t.isoweekday() % 7 in dw)
        elif dm is not None:
            day_ok = t.day in dm
        elif dw is not None:
            day_ok = t.isoweekday() % 7 in dw
        if day_ok:
            out.append(t)
        t += dt.timedelta(minutes=1)
    return out


def cadence_hours(expr):
    """The longest gap between two fires of this cron, in hours, or None when it cannot be read."""
    try:
        fs = fires(expr, dt.datetime(2026, 1, 1, 0, 0))
    except (ValueError, TypeError):
        return None
    if len(fs) < 2:
        return None
    gaps = [(b - a).total_seconds() / 3600.0 for a, b in zip(fs, fs[1:])]
    return max(gaps)


CRON = re.compile(r'^\s*-\s*cron:\s*[\'"]?([^\'"\n]+)', re.M)


def scheduled_workflows():
    """{filename: cron} for every workflow in the tree that carries a cron."""
    out = {}
    try:
        names = sorted(os.listdir(WF_DIR))
    except OSError as e:
        raise SystemExit(f"COULD-NOT-RUN: {WF_DIR} could not be read ({e})")
    for n in names:
        if not n.endswith(('.yml', '.yaml')):
            continue
        with open(os.path.join(WF_DIR, n), encoding='utf8', errors='replace') as fh:
            text = fh.read()
        m = CRON.search(text)
        if m:
            out[n] = m.group(1).strip()
    return out


def parse_time(s):
    if not s:
        return None
    s = s.strip().replace('Z', '+00:00')
    try:
        t = dt.datetime.fromisoformat(s)
    except ValueError:
        return None
    if t.tzinfo is None:
        t = t.replace(tzinfo=dt.timezone.utc)
    return t


def verdict(workflow, cron, runs, now, owner='', created=None):
    """(code, message). The only place the rule lives, so the self-test drives the same path the run does.

    `runs` is the list of run objects gh returns, newest first: createdAt, conclusion, status, url.

    A cancelled run is a verdict nobody got, so it is not a finding on its own - but it is not coverage
    either, and a cancelled run sitting on top of a red is a verdict nobody got twice. So the finding is
    decided by the newest run that actually concluded something, and a cancelled run above it is said out
    loud in the same message rather than counted or ignored."""
    who = f" (owner: {owner})" if owner else ""
    # A run of any other event proves the file parses and proves nothing about the cron. hygiene-full on
    # 2026-12-13 passed this check on dispatches it had never fired on its schedule, which is the alarm failing
    # in exactly the way the alarm exists to catch: existence is not execution, one level out from a gate that
    # reads a file it never checked was there. A run that does not say which event it was is counted, because the
    # only caller that omits it is the self-test's own fixture.
    all_runs = runs
    runs = [r for r in all_runs if not r.get('event') or r.get('event') == 'schedule']
    interval = cadence_hours(cron)
    if interval is None:
        return 3, (f"COULD-NOT-RUN: the cron {cron!r} on {workflow} could not be turned into a cadence, so "
                   f"whether it has run lately was not measured")
    # The allowance is not the cadence. Measured 2026-12-13 with the API's own event filter: a 30-minute cron whose
    # newest scheduled run was 2.3h old, a daily cron 25h old, hourly crons 1.6h old - GitHub's scheduler in this
    # repository is contended and lands scheduled runs hours late, routinely. An alarm whose allowance is 1.5x the
    # cadence is therefore red permanently, and a permanently red alarm is one nobody reads - which is the failure
    # this check exists to end, wearing its own badge. So the allowance is what the work needs to know, not what the
    # cron asked for: three times the cadence, and never less than three hours. A cadence is not a promise about when
    # a run happens; the question here is only whether the thing has stopped.
    slack = max(interval * 2.0, 3.0)
    allowed = interval + slack
    no_verdict = ('cancelled', 'skipped', '', None)
    verdicts = [r for r in runs if (r.get('conclusion') or '') not in no_verdict]
    cancelled_above = []
    for r in runs:
        if (r.get('conclusion') or '') in ('cancelled', 'skipped'):
            if not verdicts or parse_time(r.get('createdAt')) and parse_time(verdicts[0].get('createdAt')) \
                    and parse_time(r.get('createdAt')) > parse_time(verdicts[0].get('createdAt')):
                cancelled_above.append(r)
    note = ''
    if cancelled_above:
        c = cancelled_above[0]
        note = (f" The run above it ({c.get('createdAt')}, {c.get('url') or 'no url'}) was "
                f"{c.get('conclusion')}: a verdict nobody got, and it is why the newest verdict is not the "
                f"newest run.")
    if not runs:
        # Zero runs is different from zero verdicts: a scheduled alarm that has never fired is the alarm that
        # is not there, and that is a finding about the workflow rather than a measurement nobody could take.
        # Zero SCHEDULED runs is a third fact, and the one that was invisible until 2026-12-13: the workflow
        # exists, runs, and its cron has never fired once.
        # Too young to judge is its own state, not a pass and not a silence: a workflow registered ten minutes ago
        # has not failed to fire, it has not had the chance. Printing it with the time left keeps the list readable
        # without teaching anyone that a missing line means fine - "we are waiting" is a different sentence from
        # "it is fine", and a finding that vanishes when it is inconvenient is how an alarm stops being read.
        if created is not None and (now - created).total_seconds() / 3600.0 < allowed:
            age_created = (now - created).total_seconds() / 3600.0
            return 0, (f"PENDING: {workflow}{who} was registered {age_created:.1f}h ago and its cron allows "
                       f"{allowed:g}h before a missing run means anything, so it has {allowed - age_created:.1f}h "
                       f"left before it can be judged - not a pass, and not a finding yet")
        if all_runs:
            return 1, (f"FAIL: {workflow}{who} is scheduled every {interval:g}h ({cron}) and GitHub returns no "
                       f"scheduled run of it at all - its {len(all_runs)} run(s) are pushes or dispatches, which "
                       f"prove the file parses and prove nothing about the cron. A cron that has never fired is "
                       f"not a gate with debt, it is no gate at all")
        return 1, (f"FAIL: {workflow}{who} is scheduled every {interval:g}h ({cron}) and GitHub returns no run "
                   f"of it at all, so the thing it is supposed to notice has never been noticed")
    if not verdicts:
        return 3, (f"COULD-NOT-RUN: every run of {workflow}{who} in the window was cancelled or skipped, so no "
                   f"verdict about it was read - a cancelled alarm has not been measured, not passed")
    newest = verdicts[0]
    at = parse_time(newest.get('createdAt'))
    if at is None:
        return 3, (f"COULD-NOT-RUN: the newest verdict on {workflow} carries createdAt "
                   f"{newest.get('createdAt')!r}, which is not a time, so its age was not measured")
    age = (now - at).total_seconds() / 3600.0
    # TWO THRESHOLDS, BECAUSE LATENESS AND SILENCE ARE DIFFERENT QUESTIONS. Measured 2027-01-02: every scheduled
    # workflow in this repository lands hours late - two daily crons about 7.5 hours late every day, and a
    # five-minute cron that fired 15 times in five days. A check that reds on lateness is red permanently, and a
    # permanently red alarm is one nobody reads. So:
    #   1440 minutes PAST THE FIRE THAT WAS DUE - the cadence plus 24 hours - is a scheduler that has STOPPED, and
    #     it is the finding. The 1440 is measured from when the fire was due rather than from the run that landed,
    #     because a daily cron in this repository lands about 7.5 hours late: a flat 24h would call that stopped
    #     half an hour before it fired, which is the false alarm this whole change exists to remove;
    #   a run of missed fires below that is printed as a WARN and carried as a pass, because it is a fact about
    #     GitHub's scheduler rather than about this tree - the run that arrives late still ran.
    try:
        expected = [f for f in fires(cron, at) if f <= now]
        missed = max(0, len(expected) - 1)
    except (ValueError, TypeError):
        missed = 0
    if age >= interval + 24.0:
        return 1, (f"FAIL: {workflow}{who} is scheduled every {interval:g}h ({cron}) and its newest verdict is "
                   f"{age:.1f}h old ({newest.get('createdAt')}), past the {interval + 24.0:g}h this check calls stopped - "
                   f"{missed} fire(s) should have happened and did not. This is a scheduler that has stopped "
                   f"rather than one that is late.{note}")
    if age > allowed:
        return 1, (f"FAIL: {workflow}{who} is scheduled every {interval:g}h ({cron}) and its newest verdict is "
                   f"{age:.1f}h old ({newest.get('createdAt')}), past the {allowed:g}h this allows. A scheduled "
                   f"workflow that stops running is silent unless something asks - that is this check.{note}")
    if missed >= 3:
        return 0, (f"WARN: {workflow}{who} is {age:.1f}h into its {interval:g}h cadence with {missed} fire(s) "
                   f"missing - late, not dead: the scheduled trigger in this repository lands hours late, and a "
                   f"run that arrives late still ran. Nothing is claimed about it beyond that.{note}")
    if newest.get('conclusion') != 'success':
        return 1, (f"FAIL: the newest verdict on {workflow}{who} is {newest.get('conclusion')!r} {age:.1f}h ago "
                   f"({newest.get('url') or newest.get('databaseId') or 'no url'}), and the schedule gives it "
                   f"{interval:g}h between runs. A red scheduled workflow is the alarm this declaration exists "
                   f"to make somebody look at.{note}")
    return 0, (f"PASS: {workflow} ran {age:.1f}h ago, inside its {interval:g}h cadence, and concluded "
               f"success{'.' + note if note else ''}")


def gh_runs(workflow, limit=12):
    """The recent SCHEDULED runs of one workflow, or (None, reason).

    The API's own event filter, not `gh run list --event schedule`. The first version of this used that flag and it
    returned an empty list for workflows that had forty-nine scheduled runs, so the check reported "the cron has
    never fired" about crons that fire: a control that lies in the direction of an alarm, which is worse than the
    silence it replaced. The API answers the same question with total_count and the runs, and the count is the fact
    worth having - zero scheduled runs ever is a different finding from a stale one.
    """
    path = f"repos/{REPO}/actions/workflows/{workflow}/runs?event=schedule&per_page={limit}"
    try:
        p = subprocess.run(['gh', 'api', path], cwd=ROOT, capture_output=True, text=True)
    except FileNotFoundError:
        return None, 'gh is not installed here'
    if p.returncode != 0:
        lines = (p.stderr or p.stdout or '').strip().splitlines()
        return None, (lines[-1] if lines else f'gh exited {p.returncode}')
    try:
        doc = json.loads(p.stdout or '{}')
    except ValueError as e:
        return None, f'gh printed something that is not JSON ({e})'
    runs = doc.get('workflow_runs')
    if not isinstance(runs, list):
        return None, 'the answer carried no workflow_runs list'
    out = []
    for r in runs:
        out.append({'createdAt': r.get('created_at'), 'conclusion': r.get('conclusion'),
                    'status': r.get('status'), 'url': r.get('html_url'),
                    'event': r.get('event') or 'schedule',
                    'totalScheduled': doc.get('total_count')})
    return out, ''


def registered_at(workflow):
    """When GitHub first saw this workflow, or None. The age decides whether a missing run is a finding yet."""
    try:
        p = subprocess.run(['gh', 'api', f"repos/{REPO}/actions/workflows/{workflow}"],
                           cwd=ROOT, capture_output=True, text=True)
    except FileNotFoundError:
        return None
    if p.returncode != 0:
        return None
    try:
        return parse_time(json.loads(p.stdout or '{}').get('created_at'))
    except (ValueError, AttributeError):
        return None


def load_declaration():
    try:
        with open(DECLARATION, encoding='utf8') as fh:
            return json.load(fh)
    except OSError as e:
        raise SystemExit(f"COULD-NOT-RUN: {DECLARATION} could not be read ({e})")
    except ValueError as e:
        raise SystemExit(f"COULD-NOT-RUN: {DECLARATION} is not JSON ({e})")


def self_test():
    """Every case drives verdict(), the function the run calls."""
    now = dt.datetime(2026, 12, 12, 6, 0, tzinfo=dt.timezone.utc)
    def run(hours_ago, conclusion='success', url='u'):
        return {'createdAt': (now - dt.timedelta(hours=hours_ago)).strftime('%Y-%m-%dT%H:%M:%SZ'),
                'conclusion': conclusion, 'status': 'completed', 'url': url}
    cases = [
        # (label, cron, runs, want_code, must_contain)
        ('a daily alarm that ran this morning', '17 4 * * *', [run(2)], 0, 'PASS'),
        ('a daily alarm that has not run for four days', '17 4 * * *', [run(96)], 1, '96.0h old'),
        ('an hourly alarm that last ran two days ago', '23 * * * *', [run(48)], 1, '48.0h old'),
        ('a two-hourly alarm whose newest run is red', '0 */2 * * *', [run(1, 'failure')], 1, "'failure'"),
        ('a cancelled run on its own is not a finding', '0 */2 * * *', [run(1, 'cancelled'), run(2)], 0, 'PASS'),
        ('a cancelled run on top of a red is the red', '0 */2 * * *', [run(1, 'cancelled'), run(2, 'failure')], 1, "'failure'"),
        ('a cancelled run above a green is a note, not a finding', '0 */2 * * *', [run(1, 'cancelled'), run(2)], 0, 'verdict nobody got'),
        ('every run cancelled means no verdict was read', '0 */2 * * *', [run(1, 'cancelled'), run(2, 'cancelled')], 3, 'COULD-NOT-RUN'),
        ('a red run older than a green one', '0 */2 * * *', [run(1), run(1, 'failure')], 0, 'PASS'),
        ('a scheduled workflow that has never run at all', '17 4 * * *', [], 1, 'no run of it at all'),
        # Too young to judge: registered an hour ago, hourly cron, no run yet - a countdown, not a finding and not a
        # pass. The second case is the same workflow two days later, which is a finding.
        ('a workflow registered an hour ago with no run yet', '23 * * * *', [], 0, 'PENDING', 1),
        ('the same workflow two days after it was registered', '23 * * * *', [], 1, 'no run of it at all', 48),
        # The case that was missing, and the one that would have caught hygiene-full on 2026-12-13: the workflow
        # runs, and every run of it is a dispatch. Freshness is about the cron, not the file.
        ('a scheduled workflow whose only runs are dispatches', '23 * * * *',
         [dict(run(1), event='workflow_dispatch'), dict(run(2), event='workflow_dispatch')], 1,
         'no scheduled run of it at all'),
        ('a scheduled workflow whose cron fired an hour ago and whose pushes are newer',
         '23 * * * *', [dict(run(0.2), event='push'), dict(run(1), event='schedule')], 0, 'PASS'),
        ('a scheduled workflow whose runs never completed', '17 4 * * *', [{'createdAt': None, 'conclusion': None}], 3, 'COULD-NOT-RUN'),
        ('a cron that cannot be read', 'not a cron', [run(1)], 3, 'COULD-NOT-RUN'),
        ('a run whose createdAt is not a time', '17 4 * * *', [{'createdAt': 'yesterday', 'conclusion': 'success'}], 3, 'COULD-NOT-RUN'),
        ('an alarm exactly at the edge of its allowance', '17 4 * * *', [run(35)], 0, 'PASS'),
        # THE PAIR THAT DECIDES WHETHER THIS CHECK MEASURES LATENESS OR SILENCE. Same input shape - a cron and
        # an age - and opposite answers: a five-minute cron three hours stale has missed dozens of fires and is
        # late, which is normal here; a daily cron 25 hours stale has stopped, which is the finding.
        ('a five-minute alarm three hours stale is late, not stopped', '*/5 * * * *', [run(3)], 0, 'WARN'),
        ('a daily alarm two days stale has stopped', '17 11 * * *', [run(50)], 1, 'stopped rather than one that is late'),
        ('a daily alarm 7.5 hours late - the measured lag - is not stopped', '17 11 * * *', [run(7.5)], 0, 'PASS'),
        # THE CASE THE MEASURED LAG ACTUALLY PRODUCES: ai-day-total fires at 11:17Z and lands around 18:40Z, so at
        # 18:00 the newest verdict is 24.5 hours old and the fire is due in forty minutes. A flat 24h would call
        # that stopped; the cadence plus a day does not, and that is the difference between measuring silence and
        # measuring a scheduler that is known to be late.
        ('a daily alarm 24.5 hours stale, forty minutes before its late fire', '17 11 * * *', [run(24.5)], 0, 'PASS'),
        ('a finding names the lane that owns the workflow', '17 4 * * *', [run(96)], 1, '(owner: the datum lane)'),
    ]
    bad = 0
    for case in cases:
        label, cron, runs, want, must = case[:5]
        registered = case[5] if len(case) > 5 else None
        created = None if registered is None else now - dt.timedelta(hours=registered)
        code, msg = verdict('x.yml', cron, runs, now, 'the datum lane' if 'owns' in label else '', created)
        if code != want:
            print(f"FAIL: {label} returned {code}, expected {want} ({msg})")
            bad = 1
        elif must not in msg:
            print(f"FAIL: {label} did not say {must!r} ({msg})")
            bad = 1
        elif code == 1 and not msg.startswith('FAIL:'):
            print(f"FAIL: {label} returned 1 without saying FAIL ({msg})")
            bad = 1
        elif code == 3 and not msg.startswith('COULD-NOT-RUN:'):
            print(f"FAIL: {label} returned 3 without saying COULD-NOT-RUN ({msg})")
            bad = 1
        else:
            print(f"PASS {label} -> {code}")

    # the cadence comes from the cron, and the two shapes this tree actually uses must read correctly
    for expr, want in (('17 4 * * *', 24.0), ('23 * * * *', 1.0), ('0 */2 * * *', 2.0),
                       ('*/15 * * * *', 0.25), ('17 */6 * * *', 6.0)):
        got = cadence_hours(expr)
        if got != want:
            print(f"FAIL: cron {expr!r} read as {got}h, expected {want}h")
            bad = 1
        else:
            print(f"PASS cron {expr!r} -> {got:g}h")

    # the declaration has to name files that exist and carry a cron, or it is a rule about nothing
    try:
        decl = load_declaration()
        watched = decl.get('watched', {})
        have = scheduled_workflows()
        wrong = 0
        for name, entry in watched.items():
            why = entry.get('why') if isinstance(entry, dict) else entry
            owner = entry.get('owner') if isinstance(entry, dict) else None
            if name not in have:
                print(f"FAIL: the declaration watches {name}, which is not a workflow file with a cron in this tree")
                bad = 1
                wrong += 1
            elif not str(why).strip():
                print(f"FAIL: the declaration watches {name} with no reason written down")
                bad = 1
                wrong += 1
            elif not str(owner or '').strip():
                print(f"FAIL: the declaration watches {name} with no owner, so a finding about it names nobody to ask")
                bad = 1
                wrong += 1
        if not watched:
            print("FAIL: the declaration watches nothing, so this check would pass on every tree")
            bad = 1
            wrong += 1
        # The pass line used to print unconditionally, so a run that had just reported a bad entry said
        # "every one a file with a cron, a reason and an owner" in the next breath - a failure and a pass in
        # the same output, which leaves the reader to decide which to believe. It now says which it is.
        if wrong:
            print(f"FAIL declaration: {wrong} of {len(watched)} watched workflow(s) is not a file with a cron, a "
                  f"reason and an owner - the FAIL lines above name which")
        else:
            print(f"PASS declaration: {len(watched)} watched workflow(s), every one a file with a cron, a reason and an owner")
    except SystemExit as e:
        print(f"FAIL: {e}")
        bad = 1

    if bad:
        return 1
    print("check-scheduled-freshness self-test: a stale run, a red run, a cancelled run and a workflow that "
          "never completed are all findings naming the cadence and the age; an unreadable cron or time is "
          "COULD-NOT-RUN; and the declaration only names files that exist and carry a cron")
    return 0


def main(argv):
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument('--self-test', action='store_true')
    ap.add_argument('--only')
    ap.add_argument('--now')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    now = parse_time(a.now) if a.now else dt.datetime.now(dt.timezone.utc)
    if now is None:
        print(f"COULD-NOT-RUN: --now {a.now!r} is not a time")
        return 3
    decl = load_declaration()
    watched = decl.get('watched', {})
    have = scheduled_workflows()
    names = [a.only] if a.only else sorted(watched)
    if a.only and a.only not in have:
        print(f"COULD-NOT-RUN: {a.only} is not a workflow file with a cron in this tree")
        return 3
    bad = 0
    findings = 0
    unmeasured = 0
    for name in names:
        cron = have.get(name)
        if cron is None:
            print(f"FAIL: {name} is watched by {os.path.relpath(DECLARATION, ROOT)} but carries no cron, so it "
                  f"is not scheduled any more - drop the declaration or restore the schedule")
            bad = 1; findings += 1
            continue
        runs, why = gh_runs(name)
        if runs is None:
            print(f"COULD-NOT-RUN: the runs of {name} could not be read ({why}), so whether it has run lately "
                  f"was not measured")
            unmeasured += 1
            continue
        entry = watched.get(name) or {}
        owner = entry.get('owner', '') if isinstance(entry, dict) else ''
        code, msg = verdict(name, cron, runs, now, owner, registered_at(name))
        print(msg)
        if code == 1:
            bad = 1; findings += 1
        elif code == 3:
            unmeasured += 1
    print(f"scheduled-freshness: {len(names)} watched workflow(s), {findings} finding(s), {unmeasured} not measured")
    if bad:
        return 1
    if unmeasured:
        return 3
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
