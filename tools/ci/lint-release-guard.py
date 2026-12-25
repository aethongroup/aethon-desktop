#!/usr/bin/env python3
"""A release guard that cannot tell "absent" from "blind" creates a release when it is blind.

The shape, in about forty places across the fleet until 11 December 2026:

  if gh release view "$TAG" >/dev/null 2>&1; then ...; else gh release create "$TAG" ...; fi
  gh release view "$TAG" >/dev/null 2>&1 || gh release create "$TAG" ...

On a 403 - which happens every hour the installation's API budget is exhausted - the view fails, stderr
is swallowed, the guard reads "no such release", and it creates one. LUCID got an empty duplicate draft
that way; the only sign was a later step refusing because two releases carried one tag.

The rule: a release may only be created from a guard that can distinguish absent from unreadable, which
means tools/release/release-exists.sh (exit 0 exists, 4 absent, 3 could-not-read). Any line that creates
a release in the same breath as a `gh release view` is a finding.

KNOWN AND DEFERRED, so the next sweep finds them rather than rediscovering them: two reads in
eon/desktop-release.yml use `gh release view` to decide whether to check for an existing asset name. They
do not create a release, so they are not this rule's subject - but a blind read there skips the conflict
check and uploads, which is the same blindness one step quieter, and the publisher refusing a changed
byte on a published release is the only thing standing behind it. They are the next rule's subject, and
they are not fixed here because that file was mid-cut when this sweep ran.

Usage:
  python3 tools/ci/lint-release-guard.py              # report, exit 1 on findings
  python3 tools/ci/lint-release-guard.py --self-test
Exit: 0 clean, 1 findings, 3 could not run.
"""
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from generator_output import GENERATORS, generator_output  # noqa: E402  the reader is shared with the pin lint
ROOT = os.path.dirname(os.path.dirname(HERE))
EXEMPT = 'release-guard-ok:'

# The two-state shapes, on one line: `view ... || create`, or a `view` whose failure branch creates.
SAME_LINE = re.compile(r'release\s+view[^\n]*\|\|[^\n]*release\s+create')
# A view used as an existence TEST: its output is thrown away, so the guard is the exit status. A view
# that reads --json is being used for its data and is not this rule's subject.
# An existence test that reads the EXIT STATUS of the view, with the answer in the exit code alone. 200 exists,
# 404 does not, and anything else means this run cannot tell - but exit 1 covers 404 and 403 alike, so a guard
# written this way treats "I was refused" as "there is nothing there". The status code is the answer; the exit
# status is not. Sentrix's 7241676f is the reference implementation of reading it.
EXIT_STATUS_GUARD = re.compile(r'^\s*(?:if|while|elif)\s+gh\s+release\s+view(?![^\n]*2>)', re.M)
NEXT_LINES = re.compile(r'release\s+view(?![^\n]*--json)[^\n]*/dev/null[^\n]*\n(?:[^\n]*\n){0,3}?[^\n]*release\s+create')
# The helper is the answer, so a file that calls it is not judged on its guard shape.
HELPER = 'release-exists.sh'


def judged(text):
    if HELPER in text:
        return False
    return bool(re.search(r'release\s+(create|view)', text))


def findings_for(rel, text):
    out = []
    lines = text.split('\n')
    for i, line in enumerate(lines, 1):
        if EXEMPT in line or any(EXEMPT in lines[j] for j in range(max(0, i - 3), i - 1)):
            continue
        if SAME_LINE.search(line):
            out.append((rel, i, line.strip()[:160]))
    for m in EXIT_STATUS_GUARD.finditer(text):
        line = text[:m.start()].count('\n') + 1
        if EXEMPT in lines[line - 1] or any(EXEMPT in lines[j] for j in range(max(0, line - 3), line - 1)):
            continue
        if not any(f[1] == line for f in out):
            out.append((rel, line, lines[line - 1].strip()[:160]))
    for m in NEXT_LINES.finditer(text):
        line = text[:m.start()].count('\n') + 1
        if EXEMPT in lines[line - 1] or any(EXEMPT in lines[j] for j in range(max(0, line - 3), line - 1)):
            continue
        snippet = m.group(0).strip().split('\n')[0][:160]
        if not any(f[1] == line for f in out):
            out.append((rel, line, snippet))
    return out


def cross_file_tags(gen_files):
    """Tags that two workflows from one generator run can each create - one cut, two legs, one tag."""
    per_tag = {}
    for name, text in gen_files:
        for tag in tags_by_job(text):
            per_tag.setdefault(tag, set()).add(name)
    return {t: sorted(n) for t, n in per_tag.items() if len(n) > 1}


def generator_output(root):
    """Run each generator in a scratch dir and read back the workflows it writes.

    Returns (files, error): files is [(name, text)] over every emitted workflow, error is a sentence when a
    generator could not be run or emitted nothing. A generator the lint cannot read is blindness, not a
    pass, so the caller reports it as could-not-run rather than skipping it.
    """
    out = []
    for rel, argv, subdir in GENERATORS:
        script = os.path.join(root, rel)
        if not os.path.exists(script):
            return [], '%s is listed as a workflow generator but is not in the tree' % rel
        with tempfile.TemporaryDirectory() as tmp:
            os.makedirs(os.path.join(tmp, subdir), exist_ok=True)
            try:
                r = subprocess.run([sys.executable, script] + argv, cwd=tmp,
                                   capture_output=True, text=True, timeout=120)
            except (OSError, subprocess.SubprocessError) as e:
                return [], '%s could not be run (%s)' % (rel, e.__class__.__name__)
            if r.returncode != 0:
                return [], ('%s exited %d, so what it would emit is unknown :: %s'
                            % (rel, r.returncode, (r.stderr or r.stdout).strip().split('\n')[-1][:160]))
            wrote = [w for w in sorted(os.listdir(os.path.join(tmp, subdir))) if w.endswith(('.yml', '.yaml'))]
            if not wrote:
                return [], '%s emitted no workflow, so the check on its output proves nothing' % rel
            for w in wrote:
                with open(os.path.join(tmp, subdir, w), encoding='utf-8', errors='replace') as fh:
                    out.append(('%s -> %s' % (rel, w), fh.read()))
    return out, None


def self_test():
    cases = [
        ('one-line or-create', 'run: |\n  gh release view "$T" >/dev/null 2>&1 || gh release create "$T"\n', 1),
        ('if-then-create', 'run: |\n  if gh release view "$T" >/dev/null 2>&1; then\n    echo yes\n  else\n    gh release create "$T"\n  fi\n', 1),
        ('through the helper', 'run: |\n  bash tools/release/release-exists.sh "$T" && rc=0 || rc=$?\n  [ "$rc" = 4 ] && gh release create "$T"\n', 0),
        ('view only, no create', 'run: |\n  gh release view "$T" --json assets\n', 0),
        ('release write on github.token', 'jobs:\n  pub:\n    steps:\n      - run: gh release create "$T"\n'
         '        env:\n          GH_TOKEN: ${{ github.token }}\n', 1),
        ('release write on RELEASE_TOKEN', 'jobs:\n  pub:\n    steps:\n      - run: gh release create "$T"\n'
         '        env:\n          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}\n', 0),
        ('a read on github.token', 'jobs:\n  look:\n    steps:\n      - run: gh release view "$T"\n'
         '        env:\n          GH_TOKEN: ${{ github.token }}\n', 0),
        ('an existence test on the exit status', 'jobs:\n  pub:\n    steps:\n      - run: |\n'
         '          if gh release view "$T"; then echo exists; else echo absent; fi\n', 1),
        ('an existence test that reads the status code', 'jobs:\n  pub:\n    steps:\n      - run: |\n'
         '          code=$(gh release view "$T" -i 2>/dev/null | head -1)\n'
         '          case "$code" in *200*) echo exists ;; *404*) echo absent ;; *) exit 3 ;; esac\n', 0),
        ('a comment quoting the old token', 'jobs:\n  pub:\n    steps:\n      - run: gh release create "$T"\n'
         '        env:\n          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}\n'
         '          # the last line of that boilerplate ("GH_TOKEN: ${{ github.token }}") was printed as the reason\n', 0),
        ('excused in place', 'run: |\n  # release-guard-ok: this repository has one release per tag by construction\n  gh release view "$T" >/dev/null 2>&1 || gh release create "$T"\n', 0),
    ]
    bad = 0
    for name, body, want in cases:
        got = len(findings_for('w.yml', body)) + len(token_findings('w.yml', body))
        ok = got == want
        print('  %-22s %-3s %s' % (name, got, 'ok' if ok else 'FAILED (wanted %d)' % want))
        if not ok:
            bad += 1
    emitted = [
        ('gen.py -> a.yml', 'jobs:\n  linux:\n    steps:\n      - run: gh release create lucid-desktop-v1 x\n'),
        ('gen.py -> b.yml', 'jobs:\n  win:\n    steps:\n      - run: gh release create lucid-desktop-v1 x\n'),
        ('gen.py -> c.yml', 'jobs:\n  mac:\n    steps:\n      - run: gh release create lucid-desktop-v2 x\n'),
    ]
    got = cross_file_tags(emitted)
    ok = list(got) == ['lucid-desktop-v1']
    print('  %-22s %-3s %s' % ('one cut, two files', len(got), 'ok' if ok else 'FAILED (wanted the shared tag only)'))
    if not ok:
        bad += 1
    if bad:
        print('self-test: FAILED on %d case(s)' % bad)
        return 1
    print('self-test: all cases behaved - both two-state shapes fail, the helper passes, a view with no '
          'create passes, and a recorded reason in place passes')
    return 0


def tags_by_job(text):
    """{tag: [job, ...]} for every `gh release create` in one workflow text."""
    jobs = {}
    job = None
    for line in text.split('\n'):
        m = re.match(r'^  ([A-Za-z0-9_-]+):\s*$', line)
        if m:
            job = m.group(1)
            continue
        if 'gh release create' not in line or line.strip().startswith('#'):
            continue
        m = re.search(r'gh release create\s+("[^"]+"|\S+)', line)
        if not m:
            continue
        jobs.setdefault(m.group(1).strip('"'), set()).add(job)
    return {t: sorted(j) for t, j in jobs.items()}


WRITE = re.compile(r'gh release (create|upload|edit|delete)|gh api[^\n]*releases[^\n]*(--method\s+(POST|PATCH|PUT|DELETE)|-X\s*(POST|PATCH|PUT|DELETE))', re.I)
DEFAULT_TOKEN = re.compile(r'\$\{\{\s*(github\.token|secrets\.GITHUB_TOKEN)\s*\}\}')


def jobs_of(text):
    """[(job name, job text)] so a token can be judged against the job that uses it."""
    m = re.search(r'^jobs:\s*$', text, re.M)
    if not m:
        return []
    body = text[m.end():]
    starts = [(mm.start(), mm.group(1)) for mm in re.finditer(r'^  ([A-Za-z0-9_-]+):\s*$', body, re.M)]
    out = []
    for i, (pos, name) in enumerate(starts):
        end = starts[i + 1][0] if i + 1 < len(starts) else len(body)
        out.append((name, body[pos:end]))
    return out


def token_findings(rel, text):
    """A job that writes a release with the default token cannot do it.

    gh release create asks whether the release already exists before it creates anything, and github.token is
    refused on that read - so the command stops before creating, and the failure reads like a publish failure
    when it is a token-scope failure. Three lanes lost a run to this on 11 December, one of them after having
    the lesson in hand. RELEASE_TOKEN is the token with the scope; github.token is fine for reads and checkouts.
    """
    out = []
    for name, job in jobs_of(text):
        if not WRITE.search(job):
            continue
        for i, line in enumerate(job.split('\n')):
            if EXEMPT in line:
                continue
            # A COMMENT IS NOT A TOKEN. desktop-release.yml's finalize job publishes with
            # secrets.RELEASE_TOKEN and was still counted, because a comment above the step quoted the old
            # value ("the last line of that boilerplate (GH_TOKEN: ${{ github.token }}) was printed as the
            # reason"). The file's other two scans already skip a comment; this one did not, and a lint that
            # reports a fixed job is the one people stop reading.
            if line.strip().startswith('#'):
                continue
            m = DEFAULT_TOKEN.search(line)
            if m:
                out.append((rel, name, m.group(1), line.strip()[:120]))
                break
    return out


def same_tag_creators(text):
    """Tags that two or more jobs in one workflow can create - the shape that actually races."""
    return {t: j for t, j in tags_by_job(text).items() if len(j) > 1}


def ask_then_create(root, files):
    """Create sites that are not idempotent: `gh release create` with no ensure-release.sh above it."""
    out = []
    for rel in files:
        path = os.path.join(root, rel)
        if not os.path.exists(path):
            continue
        try:
            lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
        except OSError:
            continue
        for i, line in enumerate(lines):
            if 'gh release create' in line and not line.strip().startswith('#'):
                if 'ensure-release.sh' not in '\n'.join(lines[max(0, i - 6):i + 1]):
                    out.append((rel, i + 1))
    return out


def main(argv):
    if '--self-test' in argv:
        return self_test()
    try:
        listed = subprocess.run(['git', '-C', ROOT, 'ls-files'], capture_output=True, text=True, check=True).stdout
    except (subprocess.CalledProcessError, OSError):
        print('COULD-NOT-RUN: git ls-files could not be read, so which files hold a release guard is unknown')
        return 3
    # .github/workflows-archive is not a directory GitHub runs: those files are history, and judging them
    # would make the count about dead code rather than about what can create a release tonight.
    files = [f for f in listed.split('\n')
             if f.endswith(('.sh', '.py', '.mjs', '.yml', '.yaml'))
             and not f.startswith('tools/ci/lint-')
             and not f.startswith('.github/workflows-archive/')]
    found, judged_n = [], 0
    for rel in files:
        path = os.path.join(ROOT, rel)
        if not os.path.exists(path):
            continue
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        if not judged(text):
            continue
        judged_n += 1
        found.extend(findings_for(rel, text))
    token_bad = []
    for rel in files:
        path = os.path.join(ROOT, rel)
        if not os.path.exists(path):
            continue
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        token_bad.extend(token_findings(rel, text))
    print('release-guard: %d file(s) read, %d judged to create or read a release, %d two-state guard(s), '
          '%d release-writing job(s) on the default token'
          % (len(files), judged_n, len(found), len(token_bad)))
    for rel, job, tok, line in token_bad:
        print('FAIL: %s job %s writes a release with %s :: %s' % (rel, job, tok, line))
    # 200 release-writing jobs use the default token today. That is a sweep, not a fix, so the count is
    # recorded in the baseline beside the ask-then-create one and may only shrink: a new release-writing job on
    # github.token fails the build the day it is written. Recording is not excusing - the count is printed on
    # every run with the reason, and the reason is the 403 that reads like a publish failure.
    import json as _json2
    base_token = _json2.load(open(os.path.join(HERE, 'release-create-baseline.json'), encoding='utf-8')).get('release_writes_on_default_token', 0)
    print('release writes on the default token: %d, recorded: %d (may only shrink)' % (len(token_bad), base_token))
    if len(token_bad) > base_token:
        for rel, job, tok, line in token_bad[:20]:
            print('  %s job %s :: %s' % (rel, job, line))
        print('FAIL: %d release-writing job(s) on the default token, %d more than the %d recorded. A new one '
              'must use secrets.RELEASE_TOKEN: gh release create asks whether the release already exists before '
              'it creates anything, github.token is refused on that read, and the red then reads like a publish '
              'failure when it is a token-scope failure.'
              % (len(token_bad), len(token_bad) - base_token, base_token))
        return 1
    if len(token_bad) < base_token:
        print('note: %d release-writing job(s) on the default token, %d fewer than recorded - lower the baseline '
              'in the same commit' % (len(token_bad), base_token - len(token_bad)))
    for rel, line, snippet in found:
        print('FAIL: %s:%d creates a release from a guard that cannot tell absent from unreadable :: %s' % (rel, line, snippet))
    if found:
        print('FAIL: call tools/release/release-exists.sh instead - exit 0 exists, 4 absent, 3 could-not-read - '
              'and create only on 4. A 403 read as "absent" is how a tag ends up carrying two releases.')
        return 1
    print('PASS: every release guard can tell "absent" from "could not read", and only a literal not-found creates')

    # The second half: a create that is correct but not idempotent. Two legs of one cut run at the same
    # time, so ask-then-create can still make the empty twin. Counted, printed every run, and it may only
    # shrink - a new one is the day it is written, not the day it loses a run.
    import json as _json
    base_path = os.path.join(HERE, 'release-create-baseline.json')
    try:
        baseline = _json.load(open(base_path, encoding='utf-8')).get('ask_then_create', 0)
    except (OSError, ValueError):
        print('COULD-NOT-RUN: tools/ci/release-create-baseline.json could not be read, so the ask-then-create count has nothing to compare against')
        return 3
    # The failure condition: two jobs in one file that can create the SAME tag. "Two jobs that each
    # create a release" is not the same thing - omniverse-v390's android and publish jobs create
    # different tags - and a heuristic that over-reports gives a sweep credit it has not earned.
    racing = []
    for rel in files:
        path = os.path.join(ROOT, rel)
        if not os.path.exists(path):
            continue
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        for tag, jobs in same_tag_creators(text).items():
            racing.append((rel, tag, jobs))
    for rel, tag, jobs in racing:
        print('FAIL: %s lets %s each create %s - two legs of one cut, one tag' % (rel, ' and '.join(jobs), tag))
    if racing:
        print('FAIL: %d workflow(s) can create one tag from two jobs. Give creation to one leg and let the '
              'others upload, or call tools/release/ensure-release.sh from every leg so a lost race is not '
              'a second release.' % len(racing))

    # Read the generators' output too: a defect in a generator is every workflow it will ever emit.
    gen_files, gen_error = generator_output(ROOT)
    if gen_error:
        print('COULD-NOT-RUN: %s. A generator whose output cannot be read may emit a two-leg cut that '
              'creates one tag twice, and this run would not have seen it.' % gen_error)
        return 3
    gen_racing, gen_found = [], []
    for name, text in gen_files:
        for tag, jobs in same_tag_creators(text).items():
            gen_racing.append((name, tag, jobs))
        for finding in findings_for(name, text):
            gen_found.append(finding)
    # Two workflows from one generator run are one cut: if two of them can create the same tag, the
    # emitted pair races exactly like two jobs in one file.
    for tag, names in sorted(cross_file_tags(gen_files).items()):
        gen_racing.append((', '.join(names), tag, ['one cut']))
    for name, tag, jobs in gen_racing:
        print('FAIL: generator output %s lets %s each create %s - two legs of one cut, one tag'
              % (name, ' and '.join(jobs), tag))
    for name, line, snippet in gen_found:
        print('FAIL: generator output %s:%d creates a release from a guard that cannot tell absent from '
              'unreadable :: %s' % (name, line, snippet))
    if not GENERATORS:
        # A rule with nothing to judge must not look green: say so where the count would be.
        print('generators: none listed, so the generator rule has nothing to judge in this tree - it is '
              'neither passing nor failing')
    else:
        print('generators: %d workflow(s) read back from %d generator(s), %d finding(s)'
              % (len(gen_files), len(GENERATORS), len(gen_racing) + len(gen_found)))
    racing = racing + gen_racing

    sites = ask_then_create(ROOT, files)
    print('ask-then-create: %d create site(s) that are not idempotent, baseline %d (may only shrink)'
          % (len(sites), baseline))
    # Information, not the failure condition: most of these are single-create product workflows where
    # nothing races. It is printed every run and may only shrink, so a new one is visible on the day it
    # is written without failing a build over a site that cannot race.
    if len(sites) > baseline:
        for rel, line in sites[:20]:
            print('note: %s:%d creates a release without tools/release/ensure-release.sh' % (rel, line))
        print('note: %d ask-then-create site(s), %d more than the %d recorded - lower or raise the baseline '
              'in the commit that changes the count' % (len(sites), len(sites) - baseline, baseline))
    elif len(sites) < baseline:
        print('note: %d site(s) converted since the baseline; lower it to %d in the same commit'
              % (baseline - len(sites), len(sites)))
    return 1 if (racing or gen_found) else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
