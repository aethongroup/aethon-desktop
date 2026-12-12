#!/usr/bin/env python3
"""Which token does a writing step actually use, and is that job allowed to write?

Why this exists: on 11 December the CORTEX publish job answered "HTTP 403: Resource not accessible by
integration" on POST /releases while its workflow AND its job both declared contents: write, and a
release had been created by the same bot the day before. The three checks that were already here
answer "does every workflow declare permissions" (lint-workflow-permissions), "does a look-only job
hold a write" (lint-job-permissions) and "is every dispatch covered by actions: write"
(lint-dispatch-permission). None of them looks at the one thing that decided that 403: which token the
step hands to git or gh. A job can declare contents: write and still push with a token that cannot,
and a job can declare contents: read and be perfectly correct because it pushes with a PAT.

The repository default for GITHUB_TOKEN is `read` as of 12 December 2026, and that is inert here: all
420 workflow files declare their own permissions, so nothing depends on the default. Do not "fix" the
setting to make anything pass - the declaration in the file is the thing that decides, and this lint
is what keeps the declaration and the token in agreement.

Three verdicts, and the third is not a pass:

  PASS        a writing step whose token this lint can name, in a job that is allowed to write with it
  FAIL        a writing step using the default token in a job that does not declare contents: write
  UNMEASURED  a writing step whose token cannot be read out of the YAML - an action that does its own
              auth, a gh call with no GH_TOKEN in the step or the job, a script that reads a variable
              from somewhere this file cannot see. Reported with the file and the step, and never
              counted as a pass: a clean 420 would be a claim this lint cannot support.

Usage:
  tools/ci/lint-step-token.py            the rule over .github/workflows
  tools/ci/lint-step-token.py --self-test  the rule's own fixtures, which must fail where they say
"""

import glob
import os
import re
import sys

import yaml

# A step that writes to the repository or to a release. Reading is not in here: a GET through gh with
# the default token is fine in a read job, and flagging it would teach people to ignore the lint.
WRITE_PATTERNS = [
    (re.compile(r'\bgh\s+release\s+(create|upload|edit|delete)\b'), 'gh release'),
    (re.compile(r'\bgh\s+api\b[^\n]*\s-X\s*(POST|PATCH|PUT|DELETE)\b'), 'gh api write'),
    (re.compile(r'\bgh\s+api\b[^\n]*--method[= ]\s*(POST|PATCH|PUT|DELETE)\b'), 'gh api write'),
    (re.compile(r'\bgh\s+workflow\s+run\b'), 'gh workflow run'),
    (re.compile(r'\bgit\s+push\b'), 'git push'),
    (re.compile(r'softprops/action-gh-release'), 'action-gh-release'),
    (re.compile(r'peter-evans/create-pull-request'), 'create-pull-request'),
    (re.compile(r'\bgh\s+pr\s+(create|merge|edit|close)\b'), 'gh pr write'),
]

DEFAULT_TOKEN = re.compile(r'\$\{\{\s*(secrets\.GITHUB_TOKEN|github\.token)\s*\}\}')
ANY_SECRET = re.compile(r'\$\{\{\s*secrets\.([A-Za-z0-9_]+)\b')
TOKEN_ENV = ('GH_TOKEN', 'GITHUB_TOKEN')


PRINTING = re.compile(r'^\s*(echo|printf|:\s|#)')


def executed(text):
    """The lines of a step that run something, with the lines that only PRINT a command removed.

    A probe that echoes "gh release create ..." to show what it would have done is not publishing
    anything, and counting it as a write teaches people that the lint cries wolf. Comments go too,
    for the same reason.
    """
    out = []
    for line in (text or '').splitlines():
        if PRINTING.match(line):
            continue
        out.append(line)
    return '\n'.join(out)


def write_kinds(text):
    return [name for rx, name in WRITE_PATTERNS if rx.search(executed(text))]


def secret_names(text):
    return set(ANY_SECRET.findall(text or ''))


def effective_permissions(workflow, job):
    top = workflow.get('permissions') or {}
    own = job.get('permissions')
    return own if own is not None else top


def may_write(perms, kinds):
    """Does this job's declaration cover the scopes these writes need?

    Each write needs its own scope, and asking for the wrong one is how a lint teaches people to add
    permissions they do not use: a release or a push needs contents: write, a `gh workflow run` needs
    actions: write, and a pull request needs pull-requests: write. A bare string ('write-all') covers
    all of them; nothing else does.
    """
    if isinstance(perms, str):
        return perms == 'write-all'
    perms = perms or {}
    need = set()
    for k in kinds:
        if k in ('gh release', 'git push', 'action-gh-release'):
            need.add('contents')
        elif k == 'gh api write':
            # A raw API write: the endpoint decides the scope, and contents: write is what the fleet's
            # release and tag writes need. A call that needs another scope shows up as a 403 on the
            # run, which is the measurement this lint cannot make from the YAML.
            need.add('contents')
        elif k == 'gh workflow run':
            need.add('actions')
        elif k == 'create-pull-request' or k == 'gh pr write':
            need.add('pull-requests')
    if not need:
        return False
    return all(perms.get(scope) == 'write' for scope in need)


def checkout_token(job):
    """The token a later `git push` in this job will use, from the checkout step that set it up.

    actions/checkout defaults to github.token with persist-credentials true, so a job with a plain
    checkout pushes with the default token. A checkout with `token: ${{ secrets.X }}` leaves THAT
    token in the git remote instead, which is why a read-declaring job can push perfectly well.
    """
    for st in job.get('steps') or []:
        uses = st.get('uses') or ''
        if 'actions/checkout' in uses:
            with_ = st.get('with') or {}
            tok = str(with_.get('token') or '')
            persist = str(with_.get('persist-credentials', 'true')).lower()
            if tok:
                if DEFAULT_TOKEN.search(tok):
                    return 'default', 'checkout with the default token'
                m = ANY_SECRET.search(tok)
                if m and '||' in tok:
                    return 'unknown', 'the checkout token is secrets.%s when set and the default token otherwise, and whether that secret exists cannot be read here' % m.group(1)
                if m:
                    return 'pat', 'checkout with secrets.%s' % m.group(1)
                return 'unknown', 'checkout token is %r, which this lint cannot resolve' % tok[:40]
            if persist == 'false':
                return 'unknown', 'checkout keeps no credentials, so the push must supply its own'
            return 'default', 'checkout with no token input, which is the default token'
    return 'unknown', 'no checkout step in this job, so where git got its credentials is not visible'


def classify_token(expr):
    """One token expression, read once, in one place.

    A fallback (secrets.RELEASE_TOKEN || secrets.GITHUB_TOKEN) is its own answer: it is a PAT when the
    secret is set and the default token when it is not, and whether it is set cannot be read from this
    file. That is UNMEASURED, and it is the honest verdict - calling it a PAT would pass a job that
    silently falls back to a token that cannot write.
    """
    expr = (expr or '').strip()
    if not expr:
        return 'unknown', 'no token expression'
    if '||' in expr:
        m = ANY_SECRET.search(expr)
        name = ('secrets.%s' % m.group(1)) if m else expr[:40]
        return 'unknown', '%s when set and the default token otherwise, and whether that secret exists cannot be read here' % name
    if DEFAULT_TOKEN.search(expr):
        return 'default', 'the default token (%s)' % DEFAULT_TOKEN.search(expr).group(1)
    m = ANY_SECRET.search(expr)
    if m:
        return 'pat', 'secrets.%s' % m.group(1)
    return 'unknown', '%r, which this lint cannot resolve' % expr[:40]


def classify(workflow, job, step):
    """('default'|'pat'|'unknown', why, [write kinds]) for one step, or None when it writes nothing."""
    run = str(step.get('run') or '')
    uses = str(step.get('uses') or '')
    kinds = write_kinds(run + '\n' + uses)
    if not kinds:
        return None

    job_env = {str(k): str(v) for k, v in (job.get('env') or {}).items()}
    step_env = {str(k): str(v) for k, v in (step.get('env') or {}).items()}
    env = dict(job_env)
    env.update(step_env)

    # 1. A token written into the command itself: https://x-access-token:${{ secrets.X }}@github.com
    m = re.search(r'x-access-token:([^@]+)@', run)
    if m:
        kind, why = classify_token(m.group(1))
        return kind, 'the command carries %s' % why, kinds

    # 2. gh reads GH_TOKEN / GITHUB_TOKEN from the environment and nothing else.
    if any(k in env for k in TOKEN_ENV):
        kind, why = classify_token(env.get('GH_TOKEN') or env.get('GITHUB_TOKEN') or '')
        return kind, 'GH_TOKEN = %s' % why, kinds

    # 2b. A step that sets GH_TOKEN in its own script, which is the same token by another name.
    m = re.search(r'(?:export\s+)?GH_TOKEN=(\S+)', run)
    if m:
        kind, why = classify_token(m.group(1))
        return kind, 'the step sets GH_TOKEN = %s' % why, kinds

    # 3. A plain git push inherits whatever the checkout left in the remote.
    if 'git push' in kinds and len(kinds) == 1:
        kind, why = checkout_token(job)
        return kind, why, kinds

    return 'unknown', 'no token in the step or the job that this lint can read', kinds


def check_workflow(path, text):
    """Returns (pass, fail, unmeasured) lists of (path, job, step, why)."""
    d = yaml.safe_load(text) or {}
    ok, bad, unk = [], [], []
    for jname, job in (d.get('jobs') or {}).items():
        if not isinstance(job, dict):
            continue
        perms = effective_permissions(d, job)
        for st in job.get('steps') or []:
            got = classify(d, job, st)
            if not got:
                continue
            kind, why, kinds = got
            label = st.get('name') or st.get('uses') or 'run'
            rec = (path, jname, label, ', '.join(kinds), why)
            if kind == 'unknown':
                unk.append(rec)
            elif kind == 'default' and not may_write(perms, kinds):
                bad.append(rec)
            else:
                ok.append(rec)
    return ok, bad, unk


FIXTURES = {
    'a push with the default token in a read job': (
        """
on: workflow_dispatch
permissions: {contents: read}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: git push origin HEAD:main
""",
        'fail',
    ),
    'a push with a PAT in a read job': (
        """
on: workflow_dispatch
permissions: {contents: read}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          token: ${{ secrets.RELEASE_TOKEN }}
      - run: git push origin HEAD:main
""",
        'pass',
    ),
    'a release created in a write job': (
        """
on: workflow_dispatch
permissions: {contents: write}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: gh release create v1 --title v1
        env:
          GH_TOKEN: ${{ github.token }}
""",
        'pass',
    ),
    'a release created with the default token in a read job': (
        """
on: workflow_dispatch
permissions: {contents: read}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: gh release create v1
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
""",
        'fail',
    ),
    'a gh write whose token is not in the YAML': (
        """
on: workflow_dispatch
permissions: {contents: write}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - run: gh release create v1
""",
        'unmeasured',
    ),
    'a command printed by echo is not a write': (
        """
on: workflow_dispatch
permissions: {contents: read}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - run: |
          echo "PROBE ONLY: nothing above was published."
          echo "    gh release create v1 win/x.exe --repo o/r"
""",
        'clean',
    ),
    'a read-only gh call in a read job': (
        """
on: workflow_dispatch
permissions: {contents: read}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - run: gh release view v1
""",
        'clean',
    ),
}


def self_test():
    ok = 0
    for name, (body, want) in FIXTURES.items():
        p, f, u = check_workflow('fixture.yml', body)
        got = 'fail' if f else ('unmeasured' if u else 'pass')
        if want == 'clean':
            want = 'pass'
            # a read-only step must not even be counted: check it produced nothing at all
            if p or f or u:
                print('FAIL self-test: %s: a read-only gh call was counted' % name)
                continue
        if got == want:
            ok += 1
            print('PASS self-test: %s (got %s)' % (name, got))
        else:
            print('FAIL self-test: %s: got %s, wanted %s' % (name, got, want))
    print('self-test: %d/%d' % (ok, len(FIXTURES)))
    return 0 if ok == len(FIXTURES) else 1


BASELINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'step-token-baseline.txt')


def load_baseline():
    """Known offenders, one per line: file::job::step, with a reason after a #.

    The same shape as job-writers-baseline.txt: a baseline entry that no longer matches is reported as
    stale so the list shrinks instead of rotting, and a NEW offender is never silently absorbed.
    """
    out = {}
    if not os.path.exists(BASELINE):
        return out
    with open(BASELINE, encoding='utf-8') as fh:
        for line in fh:
            line = line.split('#', 1)[0].strip()
            if line:
                out[line] = True
    return out


def main(argv):
    if '--self-test' in argv:
        return self_test()
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.github', 'workflows')
    files = sorted(glob.glob(os.path.join(root, '*.yml')))
    if not files:
        print('COULD-NOT-MEASURE: no workflow files under %s' % root)
        return 3
    ok = bad = unk = 0
    fails, unmeasured = [], []
    for path in files:
        with open(path, encoding='utf-8') as fh:
            try:
                p, f, u = check_workflow(os.path.basename(path), fh.read())
            except yaml.YAMLError as e:
                print('COULD-NOT-MEASURE: %s does not parse: %s' % (os.path.basename(path), e))
                return 3
        ok += len(p)
        bad += len(f)
        unk += len(u)
        fails.extend(f)
        unmeasured.extend(u)
    known = load_baseline()
    new_fails, seen = [], set()
    for rec in fails:
        key = '%s::%s::%s' % (rec[0], rec[1], rec[2])
        if key in known:
            seen.add(key)
            print('known: %s (%s) - in step-token-baseline.txt' % (key, rec[3]))
        else:
            new_fails.append(rec)
    for key in sorted(set(known) - seen):
        print('stale: %s no longer fails - remove it from step-token-baseline.txt' % key)
    for path, jname, label, kinds, why in new_fails:
        print('FAIL: %s job %s step %r writes (%s) with the default token, and the job does not declare the scope that write needs (%s)' % (path, jname, label, kinds, why))
    for path, jname, label, kinds, why in unmeasured:
        print('UNMEASURED: %s job %s step %r writes (%s): %s' % (path, jname, label, kinds, why))
    print('writing steps: %d pass, %d unmeasured, %d fail (%d known in the baseline)' % (ok, unk, len(new_fails), len(seen)))
    if new_fails:
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
