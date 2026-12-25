#!/usr/bin/env python3
"""Runs that GitHub created but never gave a job to.

A workflow file GitHub refuses to load does not fail like a workflow: it produces a run with ZERO jobs, a
duration of 0.0 seconds, and a name that is the FILE PATH instead of the workflow's name. In a list of runs
that reads exactly like a red gate, which is how a gate that never ran stays invisible for hours.

The cheap discriminator is name == path, which needs no extra API call. Only those candidates get a jobs
call to confirm the count, so a scan of four repositories costs four requests plus a handful.

Usage: zero-job-runs.py [hours] [--repos a,b,c]    default 24 hours, the 18 enumerated repositories
Exit:  0 nothing found, 1 zero-job run(s) found, 2 COULD-NOT-RUN (no token, or a repository that could
       not be read - a scan that could not see is never a pass and never borrows the word FAIL)
"""
import datetime, json, os, re, signal, sys, urllib.error, urllib.request

# A CHECK THAT CAN HANG WILL ONE DAY BE READ AS GREEN, because nobody watching a hung job sees a verdict at all
# and the next reader sees only that it is quiet. Measured 2026-12-19: this scan ran past 105 seconds in a
# sandbox and was killed with no output, so the watch had to report "could not run" and check by hand. It now
# times itself out with a verdict in its own voice and a non-zero exit, so a scan that did not finish reads as
# COULD-NOT-MEASURE rather than as silence.
WATCHDOG_SECONDS = int(os.environ.get('ZERO_JOB_TIMEOUT', '90'))


def _watchdog(signum, frame):
    # Name what was reached, so the reader knows how far the scan got rather than only that it stopped. On
    # 2026-12-19 this script was killed by a caller's own timeout before it printed anything at all, and the
    # watch had to report "could not run" for a scan that had simply been silenced from outside.
    print('COULD-NOT-RUN: the scan did not finish within %d seconds, so no repository was judged - this is not a '
          'pass and not a failure, it is a scan that ran out of its own window.' % WATCHDOG_SECONDS, flush=True)
    print('  repositories reached before the window closed: %s' % (', '.join(sorted(_REACHED)) or 'none'), flush=True)
    print('  repositories not reached: %s' % (', '.join(r for r in REPOS if r not in _REACHED) or 'none'), flush=True)
    print('  narrow it with --repos a,b or a smaller [hours]; a scan that cannot finish measures nothing.', flush=True)
    sys.exit(2)


_REACHED = set()
signal.signal(signal.SIGALRM, _watchdog)
signal.alarm(WATCHDOG_SECONDS)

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
    # GH_TOKEN first: that is the name every workflow in this tree sets, and the only token a runner has.
    # Reading GITHUB_TOKEN alone meant this script ran in CI with no token at all from the day it was
    # wired in until 2026-12-18 - exit 2 on every Workflow hygiene run, "COULD-NOT-RUN: no GitHub token
    # found", while the same script answered cleanly from an agent box that has the store helper. A gate
    # that cannot find its token has not looked, and the job that runs it must say so.
    for name in ('GH_TOKEN', 'GITHUB_TOKEN'):
        if os.environ.get(name):
            return os.environ[name]
    path = os.path.expanduser('~/.git-credentials')
    if os.path.exists(path):
        for line in open(path):
            m = re.match(r'https://([^:]+):([^@]+)@github\.com', line.strip())
            if m:
                return m.group(2)
    return None


def get(url, tok):
    # NO TOKEN IS A SUPPORTED WAY TO READ THIS, and a dead one is the worst of both: the public runs API
    # answers unauthenticated at 60 requests an hour, while a revoked token turns every page into a 401 and
    # the scan into COULD-NOT-RUN. Measured 2026-12-25 - four public repositories and a revoked GH_TOKEN.
    headers = {
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'zero-job-scan',
    }
    if tok:
        headers['Authorization'] = 'Bearer ' + tok
    req = urllib.request.Request(url, headers=headers)
    try:
        return json.load(urllib.request.urlopen(req, timeout=20))
    except urllib.error.HTTPError as e:
        if e.code == 401 and tok:
            print('the token was refused (HTTP 401), so this reads the public API unauthenticated instead',
                  file=sys.stderr)
            return get(url, None)
        raise


def jobs_never_started(jobs):
    """The jobs that concluded a failure without running a single step.

    A workflow file GitHub refuses produces a run with zero jobs, and that is what this script was written for.
    There is a second shape one level down: the workflow loads, the run is created, and a JOB is refused before
    it starts - zero steps, an empty log archive (22 bytes, an empty zip), and a conclusion of failure. It reads
    in the run list exactly like a red gate, and nothing in it says that nothing ran.

    Measured 2026-12-18 on aethongroup/majlis: eight consecutive failures of the `pages` workflow since 17 Dec
    16:47Z, each under a minute, each with a `deploy` job that has no steps and no log. The repository is private,
    so the likely cause is the account's Actions minutes rather than anything in the workflow - which is exactly
    why the scan has to name the shape instead of leaving a person to debug a workflow that never ran.
    """
    out = []
    for j in jobs or []:
        if j.get('conclusion') != 'failure':
            continue
        if j.get('steps'):
            continue
        out.append({'name': j.get('name') or '(unnamed job)', 'started_at': j.get('started_at')})
    return out


def self_test():
    cases = [
        ('a failed job with no steps never started', [{'name': 'deploy', 'conclusion': 'failure', 'steps': []}], 1),
        ('a failed job with no steps key never started', [{'name': 'deploy', 'conclusion': 'failure'}], 1),
        ('a failed job that ran a step and failed it is a real red', [{'name': 'deploy', 'conclusion': 'failure', 'steps': [{'name': 'x', 'conclusion': 'failure'}]}], 0),
        ('a successful job with no steps is not this class', [{'name': 'deploy', 'conclusion': 'success', 'steps': []}], 0),
        ('a skipped job with no steps is not this class', [{'name': 'deploy', 'conclusion': 'skipped', 'steps': []}], 0),
        ('a cancelled job with no steps is not this class', [{'name': 'deploy', 'conclusion': 'cancelled', 'steps': []}], 0),
        ('one never-started job among healthy ones is still found', [
            {'name': 'a', 'conclusion': 'success', 'steps': [{'name': 'x', 'conclusion': 'success'}]},
            {'name': 'b', 'conclusion': 'failure', 'steps': []},
            {'name': 'c', 'conclusion': 'failure', 'steps': [{'name': 'y', 'conclusion': 'failure'}]},
        ], 1),
        ('no jobs at all is the zero-job shape, not this one', [], 0),
    ]
    bad = 0
    for label, jobs, want in cases:
        got = jobs_never_started(jobs)
        if len(got) == want:
            print('PASS self-test: ' + label)
        else:
            bad += 1
            print('FAIL self-test: %s (found %d, wanted %d)' % (label, len(got), want))
    if bad:
        print('FAIL: %d self-test case(s)' % bad)
        return 1
    print('PASS: the never-started shape behaves on all %d planted cases' % len(cases))
    return 0


def main():
    if '--self-test' in sys.argv:
        return self_test()
    hours = int(sys.argv[1]) if len(sys.argv) > 1 else 24
    # The scope is a parameter because the token decides how much of the org this scan can see. A
    # repository-scoped token - the one a workflow gets by default - reads its own repository and
    # nothing else, so a scan that carries the full list anyway reports seventeen unreadable
    # repositories on every run. Naming the scope is what makes the smaller number honest; the org-wide
    # scan belongs to the caller that holds a token with org read (the hourly watch does).
    repos, scope = REPOS, 'the %d enumerated repositories' % len(REPOS)
    if '--repos' in sys.argv:
        named = [r.strip() for r in sys.argv[sys.argv.index('--repos') + 1].split(',') if r.strip()]
        if not named:
            print('COULD-NOT-RUN: --repos named no repository', file=sys.stderr)
            return 2
        repos = named
        scope = 'the %d repository(ies) named by --repos: %s' % (len(repos), ', '.join(repos))
    tok = token()
    if not tok:
        print('unauthenticated reads: no token in GH_TOKEN, GITHUB_TOKEN or ~/.git-credentials, so this is the\n'
              '60-requests-an-hour public budget - the scan still runs, and a rate limit will say so by name',
              file=sys.stderr)
        # It used to return 2 here, which made a public repository unreadable for want of a credential
        # nobody needed. The scan goes on with tok=None; a rate limit arrives as the 403 it is.
    # WHO THE TOKEN IS, BEFORE IT IS USED. A 401 on every repository and an empty repository produce the same
    # silence, and on 2026-12-24 this scan was handed a string that was not a token at all (a shell cut of the
    # clone's origin URL, which kept the rest of the URL after it): every read answered 401, the scan reported
    # COULD-NOT-RUN over zero runs, and the reader had to work out by hand whether the credential was dead or
    # the extraction was wrong. One request answers that: the login the token identifies, or the refusal.
    try:
        who = get('https://api.github.com/user', tok)
        print('credential: %s (token identifies a user, so a 401 below is a repository or a scope, not the token)'
              % (who.get('login') or 'a user with no login field'), flush=True)
    except urllib.error.HTTPError as e:
        print('credential: REFUSED with HTTP %d - this token identifies nobody, so every read below will be 401 '
              'and that is the credential, not an empty repository.' % e.code, flush=True)
    except Exception as e:
        print('credential: could not be identified (%s); the scan continues and says what each read answered' % e, flush=True)
    cutoff = datetime.datetime.utcnow() - datetime.timedelta(hours=hours)
    scanned, candidates, errors, fast_failures = 0, [], [], []
    for repo in repos:
        _REACHED.add(repo)
        print('  scanning %s ...' % repo, flush=True)
        # Paginate: a busy morning puts more than a hundred runs inside a day, and a one-page scan would
        # quietly miss the oldest of them - the same "a window that does not cover what it claims" defect
        # this script exists to catch.
        for page in (1, 2, 3, 4, 5, 6):
            try:
                runs = get('https://api.github.com/repos/aethongroup/%s/actions/runs?per_page=100&page=%d' % (repo, page), tok)
            except urllib.error.HTTPError as e:
                print('could not read %s runs page %d: HTTP %s' % (repo, page, e.code), file=sys.stderr)
                errors.append('%s runs page %d (HTTP %s)' % (repo, page, e.code))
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
                elif r.get('conclusion') == 'failure':
                    # A job refused before it starts fails fast, so a short duration is the cheap discriminator
                    # that keeps this from costing one jobs call per failed run. The shape is confirmed by the
                    # jobs call below, never by the duration.
                    try:
                        started = datetime.datetime.strptime(r.get('run_started_at') or r['created_at'], '%Y-%m-%dT%H:%M:%SZ')
                        ended = datetime.datetime.strptime(r['updated_at'], '%Y-%m-%dT%H:%M:%SZ')
                        if (ended - started).total_seconds() <= 150:
                            fast_failures.append((repo, r['id'], r['name'], r['path'], r['head_sha'][:7], r['created_at']))
                    except (KeyError, ValueError):
                        pass
            if oldest is not None and oldest < cutoff:
                break
    # Only the newest run of each workflow path is judged. A file that was broken and then fixed
    # leaves its broken runs in the window for as long as the window reaches: almahdy-site-deploy.yml
    # at 03f70876 did not parse - a comment at six spaces inside a ten-space block scalar ended the
    # block - GitHub created run 49373681992 with no jobs, and ec416e44 fixed it 35 seconds later.
    # That run reads 0 jobs forever, so an unbounded scan reports a corpse as news on every watch. A
    # real regression still shows, because the newest run of a path is the broken one.
    newest = {}
    for c in candidates:
        key = (c[0], c[3])
        if key not in newest or c[5] > newest[key][5]:
            newest[key] = c
    candidates = list(newest.values())

    found = []
    skipped_dead = []
    for repo, rid, name, path, sha, created in candidates:
        try:
            n = len(get('https://api.github.com/repos/aethongroup/%s/actions/runs/%d/jobs' % (repo, rid), tok).get('jobs', []))
        except urllib.error.HTTPError as e:
            errors.append('%s run %d jobs (HTTP %s)' % (repo, rid, e.code))
            continue
        if n == 0:
            # A run with no jobs is only news if the file has not been changed since. A broken file
            # that was fixed a minute later leaves a run that reads 0 jobs forever, and reporting it
            # on every watch buries the one regression worth finding. The file's newest commit is the
            # bound: newer than this run means the defect was addressed and this run is a corpse.
            try:
                c = get('https://api.github.com/repos/aethongroup/%s/commits?path=%s&per_page=1' % (repo, path), tok)
                fixed_at = c[0]['commit']['committer']['date'] if c else None
            except urllib.error.HTTPError:
                fixed_at = None
            if fixed_at and fixed_at > created:
                skipped_dead.append((repo, rid, path, created, fixed_at))
                continue
            found.append((repo, rid, name, path, sha, created))
    # The second shape: a run that was created and a job that never started.
    never_started = []
    for repo, rid, name, path, sha, created in fast_failures:
        try:
            jobs = get('https://api.github.com/repos/aethongroup/%s/actions/runs/%d/jobs' % (repo, rid), tok).get('jobs', [])
        except urllib.error.HTTPError as e:
            errors.append('%s run %d jobs (HTTP %s)' % (repo, rid, e.code))
            continue
        for j in jobs_never_started(jobs):
            never_started.append((repo, rid, name, path, sha, created, j['name']))
    # Newest per (repo, path): a run whose job never started is only news while the file has not moved on, the
    # same rule the zero-job pass applies, because a fixed workflow leaves its refused runs in the window.
    newest_ns = {}
    for row in never_started:
        key = (row[0], row[3])
        if key not in newest_ns or row[5] > newest_ns[key][5]:
            newest_ns[key] = row
    never_started = list(newest_ns.values())

    print('scope: %s' % scope)
    print('scanned %d run(s) from the last %dh across %s; %d workflow path(s) judged by their newest run'
          % (scanned, hours, ', '.join(repos), len(candidates)))
    for repo, rid, path, created, fixed_at in skipped_dead:
        print('known-dead: run %s of %s reads 0 jobs and the file was changed at %s, after the run'
              % (rid, path, fixed_at))
    # A repository this run could not read is a hole the size of that repository, and a scan that prints
    # a clean line over it is the defect this script exists to catch, one level up: until 2026-12-18 it
    # returned exit 1 and printed "no zero-job runs" in the same breath as its own "could not read"
    # line, so a hole read as a red gate that could not say why. COULD-NOT-RUN is exit 2 and names the
    # repositories; it never borrows the word FAIL, because nothing was measured there.
    if errors:
        print('COULD-NOT-RUN: %d repository read(s) failed, so the scan does not cover them: %s'
              % (len(errors), '; '.join(errors)))
        print('%d zero-job run(s) were found in the repositories that were read' % len(found))
        return 2
    if not scanned:
        print('COULD-NOT-RUN: no run was read in any of the %d repositories in scope, so nothing was measured'
              % len(repos))
        return 2
    if never_started:
        # A private repository whose jobs never start is one cause, not one finding per repository: the account's
        # Actions minutes. Saying it once is what stops the same account-level blocker being debugged workflow by
        # workflow, which is what eight consecutive majlis failures would otherwise invite.
        private = set()
        for repo in sorted({row[0] for row in never_started}):
            try:
                private.add(repo) if get('https://api.github.com/repos/aethongroup/%s' % repo, tok).get('private') else None
            except urllib.error.HTTPError:
                pass
        print('JOBS THAT NEVER STARTED: %d run(s) - the workflow loaded and a job was refused before its first '
              'step, so nothing ran and nothing was measured:' % len(never_started))
        for repo, rid, name, path, sha, created, job in sorted(never_started, key=lambda x: x[5]):
            where = ' [private repository]' if repo in private else ''
            print('  %s  run %s  %s  %s  job %r, 0 steps, empty log%s' % (repo, rid, created, sha, job, where))
            print('     https://github.com/aethongroup/%s/actions/runs/%d' % (repo, rid))
        if private:
            print('  %d of these are private repositories: that is one account-level cause (Actions minutes or the '
                  'spending limit), not one defect per repository - do not debug the workflows.' % len(private))
    if not found and not never_started:
        print('PASS: no zero-job runs and no job that never started - every workflow that ran in the %d '
              'repositories in scope loaded and every job began' % len(repos))
        return 0
    if never_started and not found:
        return 1
    print('FAIL: %d zero-job run(s) - a workflow file GitHub refused, not a failing gate:' % len(found))
    for repo, rid, name, path, sha, created in sorted(found, key=lambda x: x[5]):
        print('  %s  run %s  %s  %s  %s' % (repo, rid, created, sha, path))
        print('     https://github.com/aethongroup/%s/actions/runs/%d' % (repo, rid))
    return 1


if __name__ == '__main__':
    try:
        sys.exit(main())
    finally:
        signal.alarm(0)
