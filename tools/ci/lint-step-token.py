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

What it still cannot see, written down so silence means something: a write a called script performs
through subprocess or an SDK rather than as a command line, and a script that calls another script. The
called-script check reads the lines of the script that begin with gh or git, because counting the ones
that merely mention them named 68 lints for containing the patterns they look for.

Usage:
  tools/ci/lint-step-token.py            the rule over .github/workflows
  tools/ci/lint-step-token.py --self-test  the rule's own fixtures, which must fail where they say
"""

import glob
import os
import tempfile
import re
import sys

try:
    import yaml
except ImportError:  # pragma: no cover - the runner has pyyaml; say so if it does not
    print("COULD-NOT-RUN: PyYAML is not installed, so no workflow file was read")
    sys.exit(3)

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
    # `gh issue create` files an issue, which needs issues: write and was invisible to this lint entirely.
    (re.compile(r'\bgh\s+issue\s+(create|comment|close|edit|reopen)\b'), 'gh issue write'),
]

# A method the command does not spell out. `gh api -f tag_name=v1` is a POST: the payload implies the
# method, so the release gets created without the word POST appearing anywhere. Found 2026-12-12 by
# feeding this lint a fixture it passed.
API = re.compile(r'\bgh\s+api\b')
API_FIELDS = re.compile(r'(?:^|\s)(-f|--field|-F|--raw-field|--input)[= ]')
API_GET = re.compile(r'(?:-X|--method)[= ]+GET\b')
API_MUTATION = re.compile(r'\bgh\s+api\s+graphql\b[^\n]*\bmutation\b')

# A raw API write takes the scope its ENDPOINT names, not contents by default. Measured 2026-12-25:
# windows-self-update-proof.yml renames its own run with `gh api -X PATCH repos/.../actions/runs/<id>`,
# which needs actions: write - and the workflow declares actions: write - but this lint asked for
# contents: write and reported a correct step as an uncovered one.
API_SCOPE = [
    (re.compile(r'/actions/(?:runs|workflows)\b'), 'actions'),
    (re.compile(r'/releases\b|/contents\b|/git/(?:refs|tags|blobs|trees)\b'), 'contents'),
    (re.compile(r'/issues\b'), 'issues'),
    (re.compile(r'/pulls\b'), 'pull-requests'),
    (re.compile(r'/deployments\b'), 'deployments'),
    (re.compile(r'/packages\b'), 'packages'),
]


def api_scope(line):
    """The scope the endpoint in this line names, or None when it names none this file knows."""
    for rx, scope in API_SCOPE:
        if rx.search(line):
            return scope
    return None


def api_write_scopes(body):
    """The scopes the raw API writes in this body need. An endpoint this file cannot place is read as
    contents, which is what the fleet's release and tag writes need, and the entry says so."""
    scopes = set()
    for line in body.splitlines():
        if not API.search(line) or API_GET.search(line) or API_MUTATION.search(line):
            continue
        writes = (API_FIELDS.search(line)
                  or re.search(r'\s-X\s*(?:POST|PATCH|PUT|DELETE)\b', line)
                  or re.search(r'--method[= ]\s*(?:POST|PATCH|PUT|DELETE)', line))
        if not writes:
            continue
        scopes.add(api_scope(line) or 'contents')
    return scopes

# A write performed by a script the step calls. This lint reads YAML, so a job that declares read and
# runs a script that edits a release looks clean - which is CORTEX's 403 in its original form. When the
# step names a repo script, the script is read; a write inside it makes the step UNMEASURED rather than
# a pass, because a check that cannot follow the script must not look like a clean step.
# A line that is a command, not a pattern that mentions one. A lint whose own source contains
# re.compile(r'\bgh\s+workflow\s+run\b') writes nothing; a script whose line begins with the command
# does. Without this the called-script check named 68 lint scripts for containing the words they look for,
# which is the crying-wolf failure this file is meant to avoid.
COMMAND_SHAPED = re.compile(r'^\s*(?:if\s+|!\s*|then\s+|else\s+|do\s+|timeout\s+\S+\s+|env\s+)?'
                            r'(?:sudo\s+)?(?:gh|git)\s')

CALLS_SCRIPT = re.compile(r'\b(?:bash|sh|node|python3|\.\/)\s*((?:tools|build|\.github)\/[A-Za-z0-9_./-]+\.(?:sh|bash|mjs|js|py))')

DEFAULT_TOKEN = re.compile(r'\$\{\{\s*(secrets\.GITHUB_TOKEN|github\.token)\s*\}\}')
ANY_SECRET = re.compile(r'\$\{\{\s*secrets\.([A-Za-z0-9_]+)\b')
TOKEN_ENV = ('GH_TOKEN', 'GITHUB_TOKEN')

# A TOKEN PASSED BY NAME. GH_TOKEN="$TOK", where TOK was set a few lines above, is the same token by
# another name - reading the name and stopping is how three steps sat UNMEASURED over a token the step
# itself names (measured 2026-12-25: redline-android-lang, i18n-route-fill, stash-android-emu).
SHELL_ASSIGN = re.compile(r'^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(\S.*)$', re.M)
VAR_REF = re.compile(r'^\$\{?([A-Za-z_][A-Za-z0-9_]*)(?::-[^}]*)?\}?$')

# git-auth.sh <token> clone <url> <dir>. The token it is handed is the one the clone carries, and every
# push from that directory uses it - which is the whole evidence-branch shape, fourteen steps of it.
GIT_AUTH = re.compile(r'git-auth\.sh"?\s+([^\n]*)$', re.M)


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
    body = executed(text)
    kinds = [name for rx, name in WRITE_PATTERNS if rx.search(body)]
    for line in body.splitlines():
        if API.search(line):
            if API_MUTATION.search(line):
                kinds.append('graphql mutation')
            elif API_FIELDS.search(line) and not API_GET.search(line):
                # A payload with no method is a POST, and with -X GET it is still a read.
                if 'gh api write' not in kinds:
                    kinds.append('gh api write')
    if 'gh api write' in kinds:
        kinds = [k for k in kinds if k != 'gh api write']
        kinds += ['gh api write:%s' % scope for scope in sorted(api_write_scopes(body))]
    return sorted(set(kinds))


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
        elif k == 'gh api write' or k.startswith('gh api write:'):
            # A raw API write takes the scope its endpoint names. An endpoint this file cannot place
            # is read as contents, which is what the fleet's release and tag writes need.
            need.add(k.split(':', 1)[1] if ':' in k else 'contents')
        elif k == 'gh issue write':
            need.add('issues')
        elif k == 'gh workflow run':
            need.add('actions')
        elif k == 'create-pull-request' or k == 'gh pr write':
            need.add('pull-requests')
    if not need:
        return False
    return all(perms.get(scope) == 'write' for scope in need)


def checkout_token_of(with_):
    """('default'|'pat'|'unknown', why) for one actions/checkout step."""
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


def checkout_token(job, step, run=''):
    """The token a `git push` in THIS step will use: the checkout that put a remote in the directory the
    step runs in.

    actions/checkout defaults to github.token with persist-credentials true, so a directory checked out
    with no token input pushes with the default token. A checkout with `token: ${{ secrets.X }}` leaves
    THAT token in that directory's remote instead, which is why a read-declaring job can push perfectly
    well.

    Measured 2026-12-25: pins-follow-releases.yml checks this repository into harness/ with no token,
    then checks datumhq and site-datum out with RELEASE_TOKEN, and pushes from datumhq/ and
    site-datum/. Reading the first checkout in the job called both pushes uncovered. A git push runs in
    a directory, and the credentials that matter are the ones at that directory.
    """
    wd = str(step.get('working-directory')
             or ((job.get('defaults') or {}).get('run') or {}).get('working-directory') or '').strip('/')
    # A step with no working-directory can still `cd` into a checked-out directory before it pushes -
    # alhayat-pointer-site.yml does exactly that - so the directories the run names are candidates too,
    # in the order the run names them.
    wds = [wd] if wd else []
    wds += [d.strip('/') for d in re.findall(r'(?:^|[\s(&;])cd\s+([A-Za-z0-9_./-]+)', run or '', re.M)]
    exact = {}
    for st in job.get('steps') or []:
        if 'actions/checkout' not in str(st.get('uses') or ''):
            continue
        with_ = st.get('with') or {}
        path = str(with_.get('path') or '').strip('/')
        exact.setdefault(path, with_)
    # A checkout with a path owns that directory and everything under it; the deepest match wins.
    for d in wds:
        deepest = max((p for p in exact if p and (d == p or d.startswith(p + '/'))), key=len, default=None)
        if deepest:
            return checkout_token_of(exact[deepest])
    if '' in exact:
        # A checkout with no path is the repository root, so it owns every directory inside the tree -
        # a step that runs in a subdirectory still pushes through that checkout's remote.
        return checkout_token_of(exact[''])
    # A DIRECTORY THE STEP CLONES ITSELF. git-auth.sh is handed a token and clones with it, so the push
    # from that clone uses that token - the evidence-branch shape, and no checkout covers it.
    ga = git_auth_clone(run)
    if ga and (not wds or any(d == ga[1] or d.startswith(ga[1] + '/') for d in wds)):
        token, _dir = ga
        kind, why = classify_token(token, shell_vars(run), run)
        return kind, 'the step clones through git-auth.sh with %s, and the push runs in that clone' % why
    if wds:
        return 'unknown', ('the step runs in %s/ and no checkout in this job covers that directory, so where '
                           'git got its credentials is not visible' % wds[0])
    return 'unknown', 'no checkout step in this job, so where git got its credentials is not visible'


def shell_vars(*texts):
    """The shell variables a step or a script assigns, so a token passed by name can be read by value."""
    out = {}
    for text in texts:
        for name, val in SHELL_ASSIGN.findall(text or ''):
            out.setdefault(name, val.strip().strip('"').strip("'"))
    return out


def git_auth_clone(run):
    """(token_expr, directory) when the run clones a repository through git-auth.sh, else None."""
    m = GIT_AUTH.search(run or '')
    if not m:
        return None
    args = [a or b or c for a, b, c in re.findall(r'"([^"]*)"|\'([^\']*)\'|(\S+)', m.group(1))]
    # `... repo || exit 0` is one command; the operator ends the argument list, and reading past it
    # made the clone directory '0' on every one of the fourteen evidence steps (2026-12-25).
    for i, a in enumerate(args):
        if a in ('||', '&&', ';', '|'):
            args = args[:i]
            break
    if 'clone' not in args:
        return None
    i = args.index('clone')
    if i == 0:
        return None
    rest = [a for a in args[i + 1:] if not a.startswith('-')]
    if len(rest) < 2:
        return None
    return args[0], rest[-1].strip('/')


def classify_token(expr, vars=None, run=''):
    """One token expression, read once, in one place.

    A fallback (secrets.RELEASE_TOKEN || secrets.GITHUB_TOKEN) is its own answer: it is a PAT when the
    secret is set and the default token when it is not, and whether it is set cannot be read from this
    file. That is UNMEASURED, and it is the honest verdict - calling it a PAT would pass a job that
    silently falls back to a token that cannot write.
    """
    expr = (expr or '').strip().strip('"').strip("'")
    if not expr:
        return 'unknown', 'no token expression'
    m = VAR_REF.match(expr)
    if m:
        name = m.group(1)
        if vars and name in vars:
            kind, why = classify_token(vars[name], vars, run)
            if kind != 'unknown':
                return kind, why
        secrets = sorted(set(ANY_SECRET.findall(run or '')))
        if secrets and not DEFAULT_TOKEN.search(run or ''):
            return 'pat', ('$%s, and every token this step can put in it is a secret (%s) with no '
                           'default-token path anywhere in the run' % (name, ', '.join(secrets)))
        cands = sorted(set(ANY_SECRET.findall(run or '')))
        return 'unknown', ('the step passes $%s, and where that variable was set cannot be read here%s' %
                           (name, ('; the run chooses between ' + ', '.join(cands)) if cands else ''))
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


def workflow_env(workflow):
    """The workflow-level env, which every job and step inherits below its own.

    Missed until 2026-12-25: redline-desktop-release.yml sets GH_TOKEN at the top of the file
    (line 53) and the publish step declares none of its own, so the lint called a step that names
    its token outright unreadable. Precedence is workflow < job < step, as GitHub runs it.
    """
    if not isinstance(workflow, dict):
        return {}
    env = workflow.get('env') or {}
    return {str(k): str(v) for k, v in env.items()} if isinstance(env, dict) else {}


def script_token_hint(body, shaped, inner, job, step, run, workflow=None):
    """What token the called script would use, said plainly, WITHOUT judging the step.

    Main's ruling 2026-12-25: the steps whose script this file cannot execute stay unmeasured, and the
    hole is attributable line by line instead of being a number - so every one of them prints the script
    it called and the token it would have used. It is a hint and never a verdict: inferring the verdict
    from it turned two steps red that never reach their write (a --self-test run, and a build whose own
    comment says the upload is skipped), which is why this returns a sentence and not a kind.
    """
    m = re.search(r'(?:export\s+)?(?:GH_TOKEN|GITHUB_TOKEN)=(\S+)', shaped)
    if m:
        return 'the script sets its own token (%s)' % m.group(1)[:60]
    if inner == ['git push']:
        kind, why = checkout_token(job, step, run)
        return 'its only write is a git push, so it would use the checkout: %s' % why
    env = dict({str(k): str(v) for k, v in workflow_env(workflow).items()})
    env.update({str(k): str(v) for k, v in (job.get('env') or {}).items()})
    env.update({str(k): str(v) for k, v in (step.get('env') or {}).items()})
    if any(k in env for k in TOKEN_ENV):
        return "it would use %s" % (env.get('GH_TOKEN') or env.get('GITHUB_TOKEN'))[:60]
    return 'no token for it is visible in the workflow, the job or the step'

def classify(workflow, job, step):
    """('default'|'pat'|'unknown', why, [write kinds]) for one step, or None when it writes nothing."""
    run = str(step.get('run') or '')
    uses = str(step.get('uses') or '')
    kinds = write_kinds(run + '\n' + uses)
    if not kinds:
        # No write in the YAML. Before calling that a clean step, look at the scripts it calls: a write
        # inside one is still a write, and this file cannot follow it.
        for rel in CALLS_SCRIPT.findall(run):
            # Where the step runs it, not where the repository root is: `node tools/build-win.mjs` under
            # working-directory: lucid-island is lucid-island/tools/build-win.mjs, and reading the wrong
            # path would call a working step broken.
            dirs = ['', str(step.get('working-directory') or ''),
                    str(((job.get('defaults') or {}).get('run') or {}).get('working-directory') or '')]
            dirs += re.findall(r'(?:^|[\s(&;])cd\s+([A-Za-z0-9_./-]+)', run, re.M)
            found = next((os.path.join(d, rel) for d in dirs if os.path.exists(os.path.join(d, rel))), None)
            if found is None:
                other = [str((st.get('with') or {}).get('repository') or '') for st in (job.get('steps') or [])
                         if 'actions/checkout' in str(st.get('uses') or '')]
                other = [o for o in other if o]
                if other:
                    return 'unknown', ('it calls %s, which is not in this repository - the job checks out %s, '
                                       'so what that script does cannot be read here'
                                       % (rel, other[0])), ['called script']
                return 'unknown', ('it calls %s, which is not at that path in this repository, so either the '
                                   'call is broken or the script is produced earlier in the run - either way '
                                   'what it does cannot be read' % rel), ['called script']
            try:
                body = open(found, encoding='utf-8', errors='replace').read()
            except OSError:
                return 'unknown', 'it calls %s, which could not be read, so what it does cannot be read' % found, ['called script']
            shaped = '\n'.join(l for l in body.splitlines() if COMMAND_SHAPED.match(l))
            inner = write_kinds(shaped)
            if inner:
                # A CALL IS NOT A MENTION, and this is the file that learned it the hard way on
                # 2026-12-25: inferring the script's token turned two steps red that never reach
                # the write - one runs the script with --self-test, the other sets a flag the
                # script's own comment says skips the upload entirely. So the script's writes are
                # named here and judged by a reader, not guessed from its text.
                return 'unknown', 'the write is inside %s (%s), which this lint does not execute - %s; read the script to judge the step' % (rel, ', '.join(inner), script_token_hint(body, shaped, inner, job, step, run, workflow)), inner
        return None
    if 'graphql mutation' in kinds:
        return 'unknown', 'a graphql mutation, whose scope depends on the mutation and cannot be read from the YAML', kinds

    wf_env = workflow_env(workflow)
    job_env = {str(k): str(v) for k, v in (job.get('env') or {}).items()}
    step_env = {str(k): str(v) for k, v in (step.get('env') or {}).items()}
    env = dict(wf_env)
    env.update(job_env)
    env.update(step_env)

    # 1. A token written into the command itself: https://x-access-token:${{ secrets.X }}@github.com
    m = re.search(r'x-access-token:([^@]+)@', run)
    if m:
        kind, why = classify_token(m.group(1), shell_vars(run), run)
        return kind, 'the command carries %s' % why, kinds

    # 2. gh reads GH_TOKEN / GITHUB_TOKEN from the environment and nothing else.
    if any(k in env for k in TOKEN_ENV):
        kind, why = classify_token(env.get('GH_TOKEN') or env.get('GITHUB_TOKEN') or '', shell_vars(run), run)
        return kind, 'GH_TOKEN = %s' % why, kinds

    # 2b. A step that sets GH_TOKEN in its own script, which is the same token by another name.
    # The name it passes can be set in the run or in env:, and both are read here.
    m = re.search(r'(?:export\s+)?GH_TOKEN=(\S+)', run)
    if m:
        named = shell_vars(run)
        named.update({k: v for k, v in env.items() if k not in named})
        kind, why = classify_token(m.group(1), named, run + '\n' + '\n'.join(env.values()))
        return kind, 'the step sets GH_TOKEN = %s' % why, kinds

    # 3. A plain git push inherits whatever the checkout left in the remote.
    if 'git push' in kinds and len(kinds) == 1:
        kind, why = checkout_token(job, step, run)
        return kind, why, kinds

    seen = sorted(set(list(wf_env) + list(job_env) + list(step_env)))
    return 'unknown', ('no token in the workflow, the job or the step that this lint can read (it writes %s; their env names %s)'
                       % (', '.join(kinds), ', '.join(seen) if seen else 'nothing')), kinds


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
    # redline-desktop-release.yml sets GH_TOKEN at the top of the file and the publish step declares
    # none of its own. Until 2026-12-25 the lint read only step and job env, so it called that step
    # unreadable when the token was written out one line below the workflow name.
    'a token declared at the workflow level reaches the step': (
        """
on: workflow_dispatch
permissions: {contents: read}
env:
  GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - run: gh release upload v1 out/* -R aethongroup/redline-downloads
""",
        'pass',
    ),
    # And the step's own env wins, as GitHub runs it: the workflow hands this job a PAT, the step
    # overrides it with the default token, and the job declares only contents: read. Red here is the
    # precedence working - if the workflow's PAT were used this would pass.
    'a step env wins over the workflow env, so the default token in a read job is still red': (
        """
on: workflow_dispatch
permissions: {contents: read}
env:
  GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - run: gh release upload v1 out/* -R aethongroup/redline-downloads
        env:
          GH_TOKEN: ${{ github.token }}
""",
        'fail',
    ),
    # Measured 2026-12-25 on pins-follow-releases.yml: this repository is checked out into harness/ with
    # no token, and the trees that get pushed are checked out with a PAT. The push runs in the PAT's
    # directory, so the PAT is the token - reading the job's first checkout called it uncovered.
    'a push in a directory whose own checkout carries a PAT': (
        """
on: workflow_dispatch
permissions: {contents: read}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          path: harness
          sparse-checkout: tools/ci
      - uses: actions/checkout@v4
        with:
          repository: aethongroup/datumhq
          path: datumhq
          token: ${{ secrets.RELEASE_TOKEN }}
      - run: git push origin HEAD:main
        working-directory: datumhq
""",
        'pass',
    ),
    'and the same job pushing from the directory that has no token is still red': (
        """
on: workflow_dispatch
permissions: {contents: read}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          path: harness
          sparse-checkout: tools/ci
      - uses: actions/checkout@v4
        with:
          repository: aethongroup/datumhq
          path: datumhq
          token: ${{ secrets.RELEASE_TOKEN }}
      - run: git push origin HEAD:main
        working-directory: harness
""",
        'fail',
    ),
    # Measured 2026-12-25 on windows-self-update-proof.yml: renaming this run with the API needs
    # actions: write, which that workflow declares - the rule asked for contents: write instead.
    'a run rename in a job that declares actions: write': (
        """
on: workflow_dispatch
permissions:
  contents: read
  actions: write
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: gh api -X PATCH "repos/$REPO/actions/runs/$RUN_ID" -f name="measured nothing"
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
""",
        'pass',
    ),
    'a run rename in a job that declares only contents: write is still red': (
        """
on: workflow_dispatch
permissions:
  contents: write
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: gh api -X PATCH "repos/$REPO/actions/runs/$RUN_ID" -f name="measured nothing"
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
""",
        'fail',
    ),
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
    'a gh api write whose method is implied by a payload': (
        """
on: workflow_dispatch
permissions: {contents: read}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - run: gh api repos/o/r/releases -f tag_name=v1
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
""",
        'fail',
    ),
    'an issue filed in a read job': (
        """
on: workflow_dispatch
permissions: {contents: read}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - run: gh issue create --title x --body y
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
""",
        'fail',
    ),
    'a graphql mutation, whose scope cannot be read here': (
        """
on: workflow_dispatch
permissions: {contents: write}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - run: gh api graphql -f query='mutation { addComment(input:{}) { clientMutationId } }'
        env:
          GH_TOKEN: ${{ github.token }}
""",
        'unmeasured',
    ),
    'a write inside a script the step calls': (
        """
on: workflow_dispatch
permissions: {contents: read}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: bash tools/release/annotate-platforms.sh v1 --repo o/r
""",
        'unmeasured',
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
    # Measured 2026-12-25 on fourteen evidence-branch steps (cortex-desk-511 and its siblings): the step
    # clones the repository itself through git-auth.sh, hands that helper a token, and pushes from inside
    # the clone. No checkout in the job covers that directory, and reading only the checkouts called all
    # fourteen unmeasured over a token the step spelled out in its own command line.
    'a clone through git-auth.sh, pushing inside the clone it made': (
        """
on: workflow_dispatch
permissions: {contents: write}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          path: src
      - run: |
          bash "$GITHUB_WORKSPACE/tools/release/git-auth.sh" "${{ secrets.RELEASE_TOKEN }}" clone --depth 1 https://github.com/aethongroup/aethon-desktop.git repo || exit 0
          cd repo && git push origin HEAD:main
""",
        'pass',
    ),
    'and the same clone handed the default token in a read job is still red': (
        """
on: workflow_dispatch
permissions: {contents: read}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          path: src
      - run: |
          bash "$GITHUB_WORKSPACE/tools/release/git-auth.sh" "${{ secrets.GITHUB_TOKEN }}" clone --depth 1 https://github.com/aethongroup/aethon-desktop.git repo || exit 0
          cd repo && git push origin HEAD:main
""",
        'fail',
    ),
    # Measured 2026-12-25 on redline-android-lang and its two siblings: GH_TOKEN="$RELEASE_TOKEN", with
    # RELEASE_TOKEN set in the step's env. The name is the token, and stopping at the name called the step
    # unmeasured over a secret it had already declared.
    'a token passed by name and set in the step env': (
        """
on: workflow_dispatch
permissions: {contents: write}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - run: GH_TOKEN="$RELEASE_TOKEN" gh release upload v1 x.zip
        env:
          RELEASE_TOKEN: ${{ secrets.RELEASE_TOKEN }}
""",
        'pass',
    ),
    'a token passed by a name nothing in the step sets stays unmeasured': (
        """
on: workflow_dispatch
permissions: {contents: write}
jobs:
  j:
    runs-on: ubuntu-latest
    steps:
      - run: GH_TOKEN="$SOMETHING" gh release upload v1 x.zip
""",
        'unmeasured',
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
    ok += 1 if st_case_no_yaml() else 0
    print('self-test: %d/%d' % (ok, len(FIXTURES) + 1))
    return 0 if ok == len(FIXTURES) + 1 else 1


BASELINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'step-token-baseline.txt')
# THE HOLE MAY ONLY SHRINK. The unmeasured count was 83 on 2026-12-25, and a count that is only
# printed can grow quietly - one step at a time, each looking like an unavoidable case. Every
# unmeasured step is named in this file with its reason, so a new one fails until somebody writes
# down why it cannot be read, and a step that stops being unmeasured is reported stale so the list
# cannot rot at its old size. Same shape as the known-3 above it, for the same reason.
UNMEASURED_BASELINE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                   'step-token-unmeasured-baseline.txt')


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


def load_named(path):
    """Named steps, one per line: file::job::step, with a reason after a #."""
    out = {}
    if not os.path.exists(path):
        return out
    with open(path, encoding='utf-8') as fh:
        for line in fh:
            line = line.split('#', 1)[0].strip()
            if line:
                out[line] = True
    return out


def st_case_no_yaml():
    """The guard at the top of this file, run rather than read: with a yaml module that raises on import,
    this check must stop as could-not-run and exit 3. Until 2026-12-14 nothing proved it fired, and a guard
    that prints its line and falls through would report a tree with no workflow files as clean."""
    import subprocess, sys
    stub = tempfile.mkdtemp()
    with open(os.path.join(stub, 'yaml.py'), 'w') as fh:
        fh.write('raise ImportError("yaml is not installed")\n')
    env = dict(os.environ, PYTHONPATH=stub)
    got = subprocess.run([sys.executable, os.path.abspath(__file__)], capture_output=True, text=True, env=env)
    ok = got.returncode == 3 and 'COULD-NOT-RUN: PyYAML is not installed' in (got.stdout + got.stderr)
    print(('ok   ' if ok else 'FAIL ') + 'with no importable yaml this check stops as could-not-run (exit %d)' % got.returncode)
    return ok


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
    known_unk = load_named(UNMEASURED_BASELINE)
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
    new_unk, seen_unk = [], set()
    for path, jname, label, kinds, why in unmeasured:
        print('UNMEASURED: %s job %s step %r writes (%s): %s' % (path, jname, label, kinds, why))
        key = '%s::%s::%s' % (path, jname, label)
        if key in known_unk:
            seen_unk.add(key)
        else:
            new_unk.append(key)
    for key in sorted(set(known_unk) - seen_unk):
        print('stale: %s is no longer unmeasured - remove it from step-token-unmeasured-baseline.txt' % key)
    for key in new_unk:
        print('FAIL: %s is unmeasured and is not named in step-token-unmeasured-baseline.txt - a step whose '
              'token cannot be read must be named with a reason, because this hole may only shrink' % key)
    print('writing steps: %d pass, %d unmeasured, %d fail (%d known in the baseline, %d named unmeasured)'
          % (ok, unk, len(new_fails), len(seen), len(seen_unk)))
    if new_fails or new_unk:
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
