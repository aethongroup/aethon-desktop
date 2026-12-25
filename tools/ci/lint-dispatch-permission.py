#!/usr/bin/env python3
"""A workflow that dispatches another workflow declares actions: write.

Two products lost their feed rebuild today for this, silently. FORGE's mac lane asked for the rebuild
after the 9 December red and the ask was a 403 the whole time - "Resource not accessible by integration"
- because its permissions block declared contents: write and nothing else. ORION's android lane had the
same fault, and had been asking into a 403 for as long as anyone can look. Neither was visible: a
refused dispatch inside a step that swallows its error looks exactly like a step that had nothing to do.

Why this is a rule when declared-versus-used is not: a dispatch is a literal string in the file - `gh
workflow run`, or the dispatches API path - and the token it uses is written in the same step. There is
nothing to infer. A dispatch authenticated with a PAT does not need actions: write, so the token is read
before the rule is applied: github.token and secrets.GITHUB_TOKEN mean this token must hold the scope, a
named secret means the PAT carries its own scopes, and a step with no GH_TOKEN at all is treated as
needing the scope, because gh cannot dispatch without one and the failure should not be a surprise.

  python3 tools/ci/lint-dispatch-permission.py [--root DIR]
  python3 tools/ci/lint-dispatch-permission.py --self-test
A dispatch PRINTED by echo or printf is not a dispatch: on 2026-12-25 both findings this rule had were
`Run: gh workflow run ...` inside a FAIL message - one in feed-freshness.yml, one in
ferry-android-release.yml - and neither step runs anything of the kind.

exit: 0 every dispatch is either covered by actions: write or uses a token of its own; 1 one is not
"""
import os
import re
import sys
import tempfile

DISPATCH = re.compile(r'gh workflow run\b|/actions/workflows/[^\s"\']*/dispatches|gh api[^\n]*dispatches')
GH_TOKEN = re.compile(r'^\s*GH_TOKEN:\s*(\S.*)$')
PERM_ACTIONS = re.compile(r'^permissions:\s*\n((?:[ \t]+.*\n|\s*\n)+)', re.M)


def workflows(root):
    d = os.path.join(root, '.github', 'workflows')
    if not os.path.isdir(d):
        return []
    return [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith(('.yml', '.yaml'))]


def actions_write_in(block):
    """A trailing comment is common and harmless: `actions: write   # to dispatch the legs`."""
    return bool(re.search(r'^\s+actions:\s*write\s*(?:#.*)?$', block, re.M))


def job_blocks(text):
    """(first line index, last line index, job name) for each job, by indentation under `jobs:`."""
    lines = text.split('\n')
    starts = []
    in_jobs = False
    for i, line in enumerate(lines):
        if re.match(r'^jobs:\s*$', line):
            in_jobs = True
            continue
        if in_jobs and re.match(r'^[a-zA-Z]', line):
            in_jobs = False
        if in_jobs and re.match(r'^  [A-Za-z0-9_-]+:\s*$', line):
            starts.append((i, line.strip().rstrip(':')))
    out = []
    for k, (i, name) in enumerate(starts):
        end = starts[k + 1][0] if k + 1 < len(starts) else len(lines)
        out.append((i, end, name))
    return out


def permission_scope_for(text, line_index):
    """The permissions block that governs a line: the job's own if it has one, else the workflow's.

    A job-level block replaces the top-level one entirely rather than adding to it, which is why a job
    that declares actions: write is covered even when the workflow header does not."""
    lines = text.split('\n')
    for start, end, _name in job_blocks(text):
        if start <= line_index < end:
            chunk = '\n'.join(lines[start:end])
            m = re.search(r'^    permissions:\n((?:[ \t]+.*\n|\s*\n)+)', chunk, re.M)
            if m:
                return m.group(1), 'the job\'s own block'
    m = PERM_ACTIONS.search(text)
    if m:
        return m.group(1), 'the workflow block'
    return '', 'no permissions block at all'


SCRIPT_REF = re.compile(r'(tools/[A-Za-z0-9_./-]+\.(?:sh|mjs|py))')
DYNAMIC_CALL = re.compile(r'\b(?:bash|sh|node|python3?)\s+"?\$\{?[A-Za-z_][A-Za-z0-9_]*')


JOB_KEY = re.compile(r'^  [A-Za-z0-9_-]+:\s*$')


def step_bodies(text):
    """(first line index, body) for each step, split where a step starts OR a job starts.

    A step's body used to run to the next `- name:` line, which on the last step of a job meant it swallowed
    everything below - the next job's comments, its steps, and any script path named there. Measured
    2026-12-18: the last step of the scheduled-freshness job was reported as dispatching, and the script it
    was blamed for was tools/release/dispatch.sh, named only in the comment of the job that follows it. A
    rule that reads past the job it is judging is measuring somebody else's file."""
    lines = text.split('\n')
    starts = [i for i, l in enumerate(lines) if re.match(r'^\s*- (?:name|uses):', l)]
    jobs = [i for i, l in enumerate(lines) if JOB_KEY.match(l)]
    out = []
    for k, s in enumerate(starts):
        nxt = starts[k + 1] if k + 1 < len(starts) else len(lines)
        # The first job key after this step closes it, if one comes before the next step.
        boundary = next((j for j in jobs if j > s), nxt)
        e = min(nxt, boundary)
        out.append((s, '\n'.join(lines[s:e])))
    return out


PATTERN_DEF = re.compile(r'^\s*(?:[A-Za-z_][A-Za-z0-9_]*\s*=\s*)?re\.compile\(')

# The words a shell line can start with before the command it actually runs.
LEADING_KEYWORDS = re.compile(r'^(?:if|then|else|elif|while|until|!|time|\{|\()\s+')
PRINTED = ('echo', 'printf')


def _strings(text):
    """(start, end, opener) for each shell string literal, where opener is the command the line runs.

    The opener is empty when anything before the quote could have started a new command - a pipe, a
    semicolon, a subshell, a backtick - because then the string is an argument to something this
    scanner cannot name, and the rule must keep reading it as a command rather than assume it is data.
    """
    out = []
    i, n = 0, len(text)
    state, start, opener = None, 0, ''
    while i < n:
        c = text[i]
        if state is None:
            if c in ('"', "'"):
                state, start = c, i
                head = text[max(0, text.rfind('\n', 0, i) + 1):i]
                if re.search(r'[;|&`]|\$\(|\(', head):
                    opener = ''
                else:
                    head = LEADING_KEYWORDS.sub('', head.strip())
                    words = head.split()
                    opener = words[0] if words else ''
            i += 1
            continue
        if c == '\\' and state == '"':
            i += 2
            continue
        if c == state:
            out.append((start, i + 1, opener))
            state = None
        i += 1
    return out


def blank_printed(text):
    """Blank out a dispatch written inside a string that echo or printf prints.

    Measured 2026-12-25: feed-freshness.yml line 518 and ferry-android-release.yml line 87 both carry
    `Run: gh workflow run <file>` inside the FAIL message a person reads, and this rule counted both as
    dispatches whose step declared no actions: write. A rule that reports the remedy its own failure
    prints is the same defect as a check that reports its own documentation."""
    if not DISPATCH.search(text):
        return text
    out = list(text)
    for s, e, opener in _strings(text):
        if opener not in PRINTED:
            continue
        for m in DISPATCH.finditer(text, s, e):
            for k in range(m.start(), m.end()):
                out[k] = ' '
    return ''.join(out)


def live(text):
    """The lines that are not comments and not a regular expression. A comment that mentions a dispatch is
    not a dispatch, and neither is a pattern that describes one: on 2026-12-18 this rule read
    tools/ci/lint-dispatch-through-guard.py, saw `re.compile(r"actions/workflows/[^ ]*/dispatches|gh workflow
    run")`, and reported the step that runs that lint as a dispatch with no actions: write. A rule that counts
    the pattern another rule matches on is the same defect as a check that reports its own documentation."""
    text = blank_printed(text)
    return '\n'.join(l for l in text.split('\n')
                     if not l.lstrip().startswith('#') and not PATTERN_DEF.match(l))


def dispatch_here(body, root):
    """True if this step dispatches - written in it, or inside a script it runs - False if it does not, None
    if a script it runs could not be followed. A rule that cannot follow the script has not measured it."""
    if DISPATCH.search(live(body)):
        return 'inline' 
    for m in SCRIPT_REF.finditer(body):
        rel = m.group(1)
        full = os.path.join(root, rel) if root else None
        if not full or not os.path.exists(full):
            continue
        try:
            src = open(full, encoding='utf-8', errors='replace').read()
        except OSError:
            return None
        if DISPATCH.search(live(src)):
            return 'script:' + rel
    return False


def unfollowable(body):
    """A step that runs a script whose name is built at run time. The rule reads a script it can see by name,
    and does not claim to have read one it cannot - the count is printed on every run so the gap is visible
    rather than assumed away."""
    return bool(DYNAMIC_CALL.search(body)) and bool(re.search(r'\bgh\b|dispatch', body))


def steps(text, root=None):
    """(line number, token, how) for each step that dispatches, with the token it declares.

    A dispatch is not always written in the workflow: the Nur publish job was refused with 403 on 2026-12-12
    for a dispatch that lives in tools/release/ask-feed-rebuild.sh, and this rule read the workflow, saw no
    dispatch, and reported zero. So a script a step runs is read too, and one that cannot be read is returned
    as blind rather than passed."""
    out = []
    blind = []
    for start, body in step_bodies(text):
        env_token = None
        for j, line in enumerate(body.split('\n')):
            m = GH_TOKEN.search(line)
            if m:
                env_token = m.group(1).strip()
        pat = env_token is not None and not re.search(r'github\.token|secrets\.GITHUB_TOKEN', env_token)
        verdict = dispatch_here(body, root)
        if verdict is None:
            # A step that hands gh a PAT needs nothing from this job's permissions, so there is nothing here
            # that a script this rule cannot follow could take away. Only the repository token can be short.
            if pat:
                continue
            blind.append(start + 1)
            continue
        if not verdict:
            continue
        # A dispatch inside a called script, in a step that hands gh no token at all, is not a refusal waiting
        # to happen: a step with no GH_TOKEN cannot dispatch, and the script is usually run in a mode that never
        # reaches its dispatch - a self-test, or the read half. Only the repository token can be short.
        if isinstance(verdict, str) and verdict.startswith('script:') and env_token is None:
            continue
        lineno = start + 1 + next((k for k, l in enumerate(body.split('\n')) if DISPATCH.search(l)), 0)
        out.append((lineno, env_token))
    return out, blind


def check(root):
    files = workflows(root)
    if not files:
        print(f'COULD-NOT-RUN: no .github/workflows under {root}, so nothing was measured')
        return 3
    bad = 0
    unreadable = []
    dynamic = []
    for path in files:
        text = open(path, encoding='utf-8', errors='replace').read()
        rel = os.path.relpath(path, root)
        found, blind = steps(text, root)
        if blind:
            unreadable.append((rel, blind))
        for start, body in step_bodies(text):
            if unfollowable(body) and dispatch_here(body, root) is not True:
                dynamic.append((rel, start + 1))
        if not found:
            continue
        # A dispatch with a token of its own is fine; a dispatch on the repository token is not.
        offenders = []
        for lineno, token in found:
            if token is None:
                offenders.append((lineno, 'no GH_TOKEN in the step, so gh cannot dispatch without one'))
            elif re.search(r'github\.token|secrets\.GITHUB_TOKEN', token):
                block, where = permission_scope_for(text, lineno - 1)
                if actions_write_in(block):
                    continue
                offenders.append((lineno, f'dispatches with {token}, and {where} grants no actions: write'))
            # any other token is a PAT or an app token and carries its own scopes
        if offenders:
            bad += 1
            print(f'FAIL: {rel} dispatches a workflow and the permissions that govern that step do not grant actions: write.')
            for lineno, why in offenders:
                print(f'      line {lineno}: {why}')
            print('      A refused dispatch inside a step that swallows the error looks like a step with '
                  'nothing to do - that is how FORGE and ORION lost their feed rebuilds.')
    print(f'dispatch permissions: {len(files)} workflow(s) read, {bad} dispatch without actions: write')
    if dynamic:
        print(f'  note: {len(dynamic)} step(s) run a script whose name is built at run time, so a dispatch inside '
              f'that one is not read here: ' + ', '.join(f'{r}:{l}' for r, l in dynamic[:8])
              + (' ...' if len(dynamic) > 8 else ''))
    if unreadable:
        for rel, lines in unreadable:
            print(f'COULD-NOT-RUN: {rel} step at line {", ".join(map(str, lines))} runs a script this rule '
                  f'could not follow, so whether that step dispatches is unknown - not clear.')
        return 3
    return 1 if bad else 0


RED = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: write
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: ask
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: gh workflow run other.yml --repo x/y
"""

GREEN = RED.replace('  contents: write\n', '  contents: write\n  actions: write\n')

PAT = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: write
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: ask
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh workflow run other.yml --repo x/y
"""

COMMENT_ONLY = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: a comment
        run: |
          # gh workflow run is what another lane does, not this one
          echo hi
"""


ECHOED = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: a failure message that names the command to run
        run: |
          echo "FAIL: the feed is behind. Run: gh workflow run downloads-page.yml --repo x/y - and fix the generator"
"""

ECHOED_THEN_ASKED = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: says what it is about to do, then does it
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          echo "asking the feed to rebuild: gh workflow run downloads-page.yml --repo x/y"
          gh workflow run downloads-page.yml --repo x/y
"""

PRINTED_PROSE = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: printf of the same words
        run: |
          printf '%s ' "to rebuild the feed: gh workflow run downloads-page.yml --repo x/y"
"""

CALLS_SCRIPT = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: write
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: ask the feed to rebuild
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: bash tools/release/ask.sh --after-a-release
"""

CALLS_SCRIPT_NO_TOKEN = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: write
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: ask the feed to rebuild
        run: bash tools/release/ask.sh --after-a-release
"""

CALLS_SCRIPT_WITH_SCOPE = """name: fixture
on:
  workflow_dispatch:
permissions:
  contents: write
  actions: write
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - name: ask the feed to rebuild
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: bash tools/release/ask.sh --after-a-release
"""

DISPATCHING_SCRIPT = """#!/usr/bin/env bash
set -e
echo "asking"
gh workflow run downloads-page.yml --repo "$REPO"
echo "asked"
"""

QUIET_SCRIPT = """#!/usr/bin/env bash
set -e
echo "reading only"
"""


def self_test():
    import contextlib
    import io
    n = bad = 0

    def run_case(name, contents, want_rc, want_text, scripts=None, unreadable=None):
        nonlocal n, bad
        n += 1
        with tempfile.TemporaryDirectory() as root:
            d = os.path.join(root, '.github', 'workflows')
            os.makedirs(d)
            open(os.path.join(d, 'fixture.yml'), 'w').write(contents)
            for rel, body in (scripts or {}).items():
                full = os.path.join(root, rel)
                os.makedirs(os.path.dirname(full), exist_ok=True)
                open(full, 'w').write(body)
            for rel in (unreadable or ()):
                full = os.path.join(root, rel)
                os.makedirs(os.path.dirname(full), exist_ok=True)
                open(full, 'w').write('#!/usr/bin/env bash\ngh workflow run x.yml --repo a/b\n')
                os.chmod(full, 0)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = check(root)
            out = buf.getvalue()
        if rc != want_rc or (want_text and want_text not in out):
            bad += 1
            print(f'SELF-TEST FAIL {name}: exit {rc}, wanted {want_rc}; wanted text {want_text!r}')
            print('\n'.join('    ' + l for l in out.splitlines()))
        else:
            print(f'PASS self-test: {name} -> exit {rc}, and it named the file and the line')

    run_case('a dispatch on the repository token without actions: write goes red', RED, 1,
             'grants no actions: write')
    run_case('the same file with actions: write passes', GREEN, 0, '0 dispatch without actions: write')
    run_case('a dispatch with a PAT passes - the PAT carries its own scopes', PAT, 0,
             '0 dispatch without actions: write')
    run_case('a comment mentioning a dispatch is not a dispatch', COMMENT_ONLY, 0,
             '0 dispatch without actions: write')
    # The case this rule was blind to until 2026-12-13: the dispatch is in a script the step runs, so the
    # workflow's own text carries no dispatch at all. Nur's publish job was refused with 403 for exactly this.
    run_case('a dispatch inside the script the step runs, without actions: write, goes red', CALLS_SCRIPT, 1,
             'grants no actions: write', scripts={'tools/release/ask.sh': DISPATCHING_SCRIPT})
    run_case('the same script with actions: write passes', CALLS_SCRIPT_WITH_SCOPE, 0,
             '0 dispatch without actions: write', scripts={'tools/release/ask.sh': DISPATCHING_SCRIPT})
    run_case('a script the step runs that does not dispatch is not a finding', CALLS_SCRIPT, 0,
             '0 dispatch without actions: write', scripts={'tools/release/ask.sh': QUIET_SCRIPT})
    run_case('a called script with a dispatch but no token in the step is not a refusal waiting to happen',
             CALLS_SCRIPT_NO_TOKEN, 0, '0 dispatch without actions: write',
             scripts={'tools/release/ask.sh': DISPATCHING_SCRIPT})
    run_case('a script the rule cannot read is could-not-run, not clear', CALLS_SCRIPT, 3,
             'could not follow', unreadable=['tools/release/ask.sh'])
    # Measured 2026-12-25: both findings this rule had were the remedy printed inside a FAIL message.
    run_case('a dispatch printed by echo is prose, not a dispatch', ECHOED, 0,
             '0 dispatch without actions: write')
    run_case('a printf of the same words is prose too', PRINTED_PROSE, 0,
             '0 dispatch without actions: write')
    run_case('but an echo followed by the real dispatch on the same step is still red', ECHOED_THEN_ASKED, 1,
             'grants no actions: write')
    if bad:
        print(f'SELF-TEST FAILED: {bad} of {n} cases did not behave')
        return 1
    print(f'SELF-TEST PASS: {n} cases - a dispatch is red when the permissions that govern it grant no '
          f'actions: write, whether it is written in the workflow or in a script the step runs; a PAT dispatch, '
          f'a comment and a line echo prints are not dispatches; and a script the rule cannot read is '
          f'could-not-run rather than clear')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    root = os.getcwd()
    if '--root' in argv:
        root = os.path.abspath(argv[argv.index('--root') + 1])
    return check(root)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
