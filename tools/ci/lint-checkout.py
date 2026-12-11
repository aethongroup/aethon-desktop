#!/usr/bin/env python3
"""Fail when a job runs something out of the repo without checking the repo out.

The rule, in one line: a step that names a file in the repository runs after a step that put the
repository there, or the job stops and says so.

On 2026-12-09 the Nur desktop finalize job ran `bash tools/release/ask-feed-rebuild.sh` and exited
127 with "No such file or directory". The script was in the repository. The job had no
`actions/checkout`, so the runner's workspace was empty and the shell was looking for a file that
was never there. Three platforms had built and the release was published; only the last step in the
last job was broken, and its message read like a missing script rather than a missing checkout. That
is the expensive shape: it looks like the script's fault, so the next person edits the script.

What this checks, statically, over .github/workflows:

  * a `run:` step that names a repository path - `bash tools/x.sh`, `sh scripts/y.sh`,
    `node tools/z.mjs`, `python3 tools/a.py`, `./tools/b.sh` - needs an `actions/checkout` step
    earlier in the same job;
  * a `uses: ./...` step, which loads a local composite action, needs one for the same reason.

What it does not see, and does not claim to:

  * a path built from a variable (`bash "$DIR/tools/x.sh"`), or a script fetched at run time;
  * a job that checks the repo out itself with `git clone` inside a `run:` step;
  * a reusable workflow (`uses: ./.github/workflows/...`) - GitHub resolves that from the repo, not
    from the runner's workspace, so it needs no checkout and is deliberately not flagged;
  * whether the file named actually exists. That is a different check.

A silence from this lint means no job it could read has that shape, and nothing more.
"""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# A repository path named by a shell command. The first group is the interpreter or `.`, the second
# is the path; the path must start with a directory that exists at the top of the repo, so a random
# `bash /usr/local/bin/thing` or `node index.js` inside a package directory is not flagged.
TOP = ('tools', 'scripts', 'stash-android-gate', 'nur-desktop', '.github')
REPO_DIR = r'(?:' + '|'.join(re.escape(t) for t in TOP) + r'|[a-z0-9][a-z0-9-]*-src|[a-z0-9][a-z0-9-]*-gate)'
RUN_REF = re.compile(
    r'(?:^|[\s;|&(`])(?:bash|sh|source|node|python3?|\.)\s+(?:\./)?(' + REPO_DIR + r'/[^\s;&|)`]+)',
    re.M)
BARE_REF = re.compile(r'(?:^|[\s;|&(`])(\./' + REPO_DIR + r'/[^\s;&|)`]+)', re.M)


def steps_of(job):
    return job.get('steps') or []


def needs_repo(step):
    """The repository path this step names, or None."""
    uses = str(step.get('uses') or '')
    if uses.startswith('./'):
        return uses
    run = str(step.get('run') or '')
    m = RUN_REF.search(run) or BARE_REF.search(run)
    return m.group(1) if m else None


def is_checkout(step):
    return str(step.get('uses') or '').startswith('actions/checkout')


def check_file(path):
    """Every (job, step index, step name, path) in one workflow that runs before any checkout."""
    try:
        import yaml
        doc = yaml.safe_load(open(path, encoding='utf-8')) or {}
    except Exception as exc:
        return [('?', 0, 'the file could not be read: %s' % exc, '')]
    out = []
    jobs = doc.get('jobs')
    if not isinstance(jobs, dict):
        return out
    for job_name, job in jobs.items():
        if not isinstance(job, dict):
            continue
        checked = False
        for i, step in enumerate(steps_of(job)):
            if not isinstance(step, dict):
                continue
            if is_checkout(step):
                checked = True
                continue
            path_ref = needs_repo(step)
            if path_ref and not checked:
                out.append((job_name, i + 1, str(step.get('name') or step.get('uses') or 'run'), path_ref))
    return out


def self_test():
    """Plant the finalize shape in a copy and prove the lint names it."""
    import tempfile
    good = '''
name: t
on: workflow_dispatch
jobs:
  finalize:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Ask the feed
        run: bash tools/release/ask-feed-rebuild.sh
'''
    bad = good.replace('      - uses: actions/checkout@v4\n', '')
    local_action = '''
name: t
on: workflow_dispatch
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: ./.github/actions/android-emu
'''
    failures = 0
    with tempfile.TemporaryDirectory() as d:
        for label, text, want in (('with checkout', good, 0), ('no checkout', bad, 1),
                                  ('local action, no checkout', local_action, 1)):
            p = os.path.join(d, 'w.yml')
            open(p, 'w', encoding='utf-8').write(text)
            got = len(check_file(p))
            ok = got == want
            print('  %-28s %d violation(s), wanted %d  %s' % (label, got, want, 'ok' if ok else 'WRONG'))
            failures += 0 if ok else 1
    # The case that actually happened, taken from this repository's own workflow rather than
    # invented: desktop-release.yml with the finalize job's checkout removed.
    import yaml
    real = os.path.join(ROOT, '.github/workflows/desktop-release.yml')
    if os.path.exists(real):
        doc = yaml.safe_load(open(real, encoding='utf-8'))
        job = (doc.get('jobs') or {}).get('finalize') or {}
        before = [s for s in (job.get('steps') or []) if not is_checkout(s)]
        if len(before) != len(job.get('steps') or []):
            job['steps'] = before
            with tempfile.TemporaryDirectory() as d:
                p = os.path.join(d, 'desktop-release.yml')
                yaml.safe_dump(doc, open(p, 'w', encoding='utf-8'), sort_keys=False)
                got = check_file(p)
                named = any(j == 'finalize' for j, _, _, _ in got)
                print('  %-28s %d violation(s) in the real finalize job, %s'
                      % ('real file, no checkout', len(got), 'names finalize' if named else 'DOES NOT NAME IT'))
                if not named:
                    failures += 1
    if failures:
        print('FAIL: the self-test did not behave; a lint that cannot catch its own case proves nothing')
        return 1
    print('self-test: the planted finalize shape is caught, the checked-out one is not, and the real '
          'desktop-release.yml names its finalize job when its checkout is removed')
    return 0


def main():
    if sys.argv[1:2] == ['--self-test']:
        return self_test()
    files = sorted(glob.glob(os.path.join(ROOT, '.github/workflows/*.yml')))
    found = 0
    for f in files:
        for job, idx, name, path_ref in check_file(f):
            found += 1
            print('%s: job %s step %d "%s" runs %s with no actions/checkout before it'
                  % (os.path.relpath(f, ROOT), job, idx, name[:60], path_ref))
    if found:
        print('FAIL: %d step(s) run a repository file in a job that never checked the repository out.' % found)
        print('\ncheckout: %d step(s) run a repository file in a job that never checked the repository '
              'out. The runner\'s workspace is empty, so the file is not there and the shell says '
              '"No such file or directory".' % found)
        return 1
    print('checkout: %d workflow(s) read, no step runs a repository file before a checkout' % len(files))
    return 0


if __name__ == '__main__':
    sys.exit(main())
