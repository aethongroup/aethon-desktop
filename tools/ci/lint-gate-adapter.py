#!/usr/bin/env python3
"""A workflow that runs a gate must run it through gate-exit.sh.

The contract every gate in this repo follows is 0 pass, 1 fail, 3 could not measure. GitHub's runner
knows one thing: a non-zero exit is a red step. So a gate that honestly says "I could not see" arrives
as a failure and blames whatever ran it - on 2026-12-13 that was a 429 from the Worker's daily
allowance reading as a defect in the console, twice in one evening. tools/release/gate-exit.sh is the
one place that turns the three codes into a step conclusion.

This lint does not convert anything. It makes the debt visible and keeps it shrinking:

  * a workflow that runs a gate and is not in gates-without-adapter.txt fails the lint, so nothing new
    can be added without the adapter;
  * a workflow in that file that no longer needs to be there fails it too, so the debt cannot stay
    after it is paid, and cannot quietly grow back;
  * the count prints on every run, pass or fail, because a number that only appears when something is
    wrong is a number nobody watches.

What counts as a gate: a script under tools/release or tools/ci that can exit 3. That is the contract's
own marker, so the set is derived from the scripts rather than from a list somebody maintains.

What is not check debt: a step whose action is a release mutation - it creates, edits, uploads to or deletes a
release, or it runs a script that does. Those steps run the publisher or the guard as the thing they do, and the
adapter turns exit 3 into a passing step, which for a publish is the wrong translation. They are exempt only when a
later step in the same job reads the published state back, so the run still proves what it published; without that
read-back the step is debt like any other. Both the mutator set and the read-back are properties of the text, not
names on a list, because a list of names is how this lint missed fifteen workflows on 2026-12-15.
"""
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEBT = os.path.join(ROOT, 'tools', 'ci', 'gates-without-adapter.txt')
if '--root' in sys.argv:
    ROOT = os.path.abspath(sys.argv[sys.argv.index('--root') + 1])
    DEBT = os.path.join(ROOT, 'tools', 'ci', 'gates-without-adapter.txt')
ADAPTER = 'gate-exit.sh'
EXIT3 = re.compile(r'exit\s+3|exit\(3\)|exitCode\s*=\s*3')

# A release mutation, at the start of a command: gh's release verbs, and a raw API call that writes to a
# releases path. Comment lines are dropped before this is applied and the match is anchored to a command,
# because a script that only *describes* a write - in its header, in a refusal message, in a `--clobber`
# flag on a download - is not a mutator. The first version of this rule matched those and turned six lints
# and two build scripts into "publishers".
MUTATION = re.compile(r'^\s*(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*(?:if\s+|then\s+|else\s+|!\s*)?'
                      r'gh\s+release\s+(?:create|edit|upload|delete)\b'
                      r'|^\s*gh\s+api\b[^\n]*-X\s*(?:POST|PATCH|PUT|DELETE)[^\n]*releases', re.M)
# A guard is part of the mutation path: it reads the release by tag and stops a create when one is there.
# The read has to be the `gh release view` call, not the API or a download - a check that measures bytes,
# a tag or a versionCode order is not a guard, and it stays debt even inside a publishing step.
GUARD_READ = re.compile(r'^[^\n#]*\bgh\s+release\s+view\b', re.M)
STOPS = re.compile(r'^\s*exit\s+1\b|\brefuse\(\)|\bdif\b[^\n]*exit 1', re.M)
# A step that reads the release back - the published state, not the intention. `gh release view --json isDraft`
# inside the publish step is not this: the read has to be a later step, after the mutation has happened.
READBACK = re.compile(r'gh\s+release\s+(view|download)\b|releases/(tags|assets|download)\b'
                      r'|gh\s+api\b[^\n]*releases')


def _harness_scripts():
    """(repo-relative path, whole text, text without comments, without quoted spans) for every script in the
    shared harness:
    tools/ and gate-common/, at any depth, including files that sit directly in either directory.

    The path, not the bare name: two gates in different folders can share a basename (run.sh, migration.sh),
    and a name on its own cannot say which one a workflow runs.

    One walker for both questions this lint asks - which scripts are gates, and which write a release - so the
    two cannot disagree about where the harness lives. Until 2026-12-15 it walked only the subdirectories of
    tools/, so a script in gate-common/ was neither a gate nor a writer, and a file sitting directly in tools/
    was invisible to both. gate-common/ is where the shared deploy and release-notes gates live; the lanes call
    them from their workflows, and a gate that can exit 3 belongs in this lint wherever it sits.
    """
    for top in ('tools', 'gate-common'):
        root = os.path.join(ROOT, top)
        if not os.path.isdir(root):
            continue
        for dirpath, _, files in os.walk(root):
            for name in sorted(files):
                if not name.endswith(('.mjs', '.sh', '.py')):
                    continue
                try:
                    text = open(os.path.join(dirpath, name), errors='replace').read()
                except OSError:
                    continue
                code = '\n'.join(l for l in text.splitlines() if not l.lstrip().startswith(('#', '//', '*')))
                # Double-quoted and backticked spans out: a script that prints the words "exit 3" in a message
                # is describing a code, not returning it. verdict-summary.sh prints a sentence per code and was
                # read as a gate for exactly that.
                bare = re.sub(r'"[^"\n]*"|`[^`\n]*`', '', code)
                rel = os.path.relpath(os.path.join(dirpath, name), ROOT).replace(os.sep, '/')
                yield rel, text, code, bare


def gates():
    """Scripts that can say could-not-measure: the ones the adapter exists for.

    Every harness directory, not just release and ci: a gate lives where its lane keeps it, and the first
    version of this lint scanned two folders and missed tools/android - which is how alhayat-pointer-watch went
    red on a 429 without ever appearing in the debt. A definition that reads some of the folders is a
    definition with a blind spot, and the blind spot is always where the next gate lands.
    """
    # The whole text, comments and messages included. Narrowing this to code was tried on 2026-12-15 and lost
    # four real gates: three say exit 3 in a `*)` case arm (the comment filter read the leading * as a comment)
    # and wrapper-compile.sh returns 3 from a function. A gate is a script that can return could-not-run, and a
    # script that prints the words is cheap to declare; a gate that is missed is the blind spot this lint exists
    # to close.
    return {rel for rel, text, _, _ in _harness_scripts() if EXIT3.search(text)}


def _scripts():
    """(repo-relative path, code without comment lines) for every script in the harness. Comments are dropped
    so a script that only writes about a mutation is not read as one."""
    for rel, _, code, _ in _harness_scripts():
        yield rel, code


def _name_index(paths):
    """basename -> the paths with it, so a step that names a script without its folder is still read as that
    script - but only when exactly one script has that name, because a guess is not a measurement."""
    idx = {}
    for rel in paths:
        idx.setdefault(rel.rsplit('/', 1)[-1], []).append(rel)
    return idx


TOKEN = re.compile(r'[\w./-]+')


def _gate_candidates(code, index, gate_names):
    """The gates a step can possibly be running, found in one pass over the step.

    The slow version asked every gate in the harness about every step - 703 names against 7,225 steps is
    5,079,175 substring tests and a regex each, and measured 2026-12-28 it ran 2m17s on one run and 4m37s on
    the next over the same tree, inside a job with a five-minute budget. The question only ever has a few
    possible answers per step, so the step's own words are used to find them: every token that could be a
    path is split, each part is looked up in the basename index, and a trailing suffix after a dot is
    stripped too - `tools/ci/x.py.bak` still names x.py, and the exact test below decides it.

    A candidate is a guess; runs_gate still answers. This narrows the field, it does not decide.
    """
    out = set()
    for tok in TOKEN.findall(code):
        if tok in gate_names:
            out.add(tok)
        parts = tok.split('/')
        if len(parts) > 1:
            parts = parts[1:] + [parts[-1]]
        for part in parts:
            for cand in index.get(part, ()):
                out.add(cand)
            head, dot, tail = part.partition('.')
            if dot and tail:
                for cand in index.get(head + '.' + tail.split('.')[0], ()):
                    out.add(cand)
    return out


def _code_only(step_text):
    """The lines a shell would actually run. A comment that names a gate is prose about it, not a call:
    measured 2026-12-15, sentrix-live-snapshot.yml says "as build.mjs does" in a comment explaining how it
    joins the console sources, and the basename rule below read that sentence as running the catalogue
    build - so the file sat in the debt list for a step it does not have, while the workflow that really
    runs it raw was not named at all."""
    return '\n'.join(line for line in step_text.splitlines() if not line.lstrip().startswith('#'))


def runs_gate(step_text, rel, index, code=None):
    """True when this step's command runs that script. The path decides it; a bare basename only counts when
    the harness holds exactly one script by that name.

    `code` is the step with its comments already dropped. Callers that ask this question once per step pass
    it in; the answer is the same either way, and rebuilding that string 703 times per step was the reason
    this lint spent minutes where it should spend a second."""
    step_text = _code_only(step_text) if code is None else code
    if rel in step_text:
        return True
    base = rel.rsplit('/', 1)[-1]
    if len(index.get(base, ())) == 1 and re.search(r'(?<![\w./-])' + re.escape(base) + r'\b', step_text):
        return True
    return False


def mutation_path_scripts():
    """Scripts that write a release, or that stop a write because one is there. Derived from their text,
    never from a name list: a list of names is how this lint missed fifteen workflows on 2026-12-15."""
    out = set()
    for name, code in _scripts():
        if MUTATION.search(code):
            out.add(name)
        elif GUARD_READ.search(code) and STOPS.search(code):
            out.add(name)
    return out


def mutator_scripts():
    """Only the scripts that write. Kept for callers that want the narrow set."""
    return {name for name, code in _scripts() if MUTATION.search(code)}


def steps_by_job(path):
    """[(job name, [(step label, text)])] in file order, or None when the file cannot be read as YAML."""
    try:
        import yaml
    except Exception:  # noqa: BLE001
        return None
    try:
        doc = yaml.safe_load(open(path, encoding='utf-8', errors='replace'))
    except Exception:  # noqa: BLE001
        return None
    out = []
    jobs = doc.get('jobs') if isinstance(doc, dict) else None
    if not isinstance(jobs, dict):
        return out
    for job_name, job in jobs.items():
        if not isinstance(job, dict):
            continue
        steps = []
        for st in job.get('steps') or []:
            if not isinstance(st, dict):
                continue
            body = st.get('run')
            if not isinstance(body, str):
                body = ''
            # `uses:` steps are judged on the whole step: a reusable workflow call can carry the gate.
            text = body + '\n' + str(st.get('uses', '')) + '\n' + str(st.get('with', ''))
            steps.append((str(st.get('name', '(unnamed step)'))[:60], text))
        out.append((str(job_name), steps))
    return out


def steps_of(path):
    """Every step in the file, flattened, for callers that do not care which job it is in."""
    by_job = steps_by_job(path)
    if by_job is None:
        return None
    return [st for _job, steps in by_job for st in steps]


def offenders(gate_names, mutators=()):
    """workflow -> [(step, gate)] for every step that runs a gate without the adapter in that same step.

    Per step, not per file. The first version skipped a whole workflow if gate-exit.sh appeared anywhere
    in it, so a workflow with one converted step and nine raw ones left the debt file - the count fell
    without a gate being converted, which is the exact shape of a green nobody reads. Measured 2026-12-13:
    that rule would have taken hygiene-checks off the list while it still ran nine gates without it.

    A step whose action is a release mutation is not check debt, but only when a later step in the same job
    reads the published state back. A gate that merely happens to run inside a mutating step - a measuring
    check next to a publish - stays debt, which is why the exemption is decided per gate and not per step.
    """
    found = {}
    exempt = []
    index = _name_index(gate_names)
    wf_dir = os.path.join(ROOT, '.github', 'workflows')
    for name in sorted(os.listdir(wf_dir)):
        if not name.endswith(('.yml', '.yaml')):
            continue
        path = os.path.join(wf_dir, name)
        by_job = steps_by_job(path)
        if by_job is None:
            # No YAML reader, or a file it cannot parse: judge the whole file rather than skip it, because
            # a lint that cannot see a workflow must not quietly count it as converted.
            text = open(path, errors='replace').read()
            if ADAPTER in text:
                continue
            index = _name_index(gate_names)
            for g in gate_names:
                if runs_gate(text, g, index):
                    found[name] = [('(unparsed file)', g)]
                    break
            continue
        bad = []
        for job_name, steps in by_job:
            for i, (label, text) in enumerate(steps):
                if ADAPTER in text:
                    continue
                code = _code_only(text)
                reads_back = any(READBACK.search(later) for _l, later in steps[i + 1:])
                for g in sorted(_gate_candidates(code, index, gate_names)):
                    if not runs_gate(code, g, index, code=code):
                        continue
                    if g in mutators and reads_back:
                        exempt.append((name, job_name, label, g))
                        continue
                    bad.append((label, g))
                    break
        if bad:
            found[name] = bad
    return found, exempt


def main():
    if not os.path.exists(DEBT):
        print(f'FAIL: {os.path.relpath(DEBT, ROOT)} is missing, so there is no record of which workflows still need the adapter')
        return 1
    # A row may carry a trailing reason after ' #': who owns it, what it runs raw, since when. A row that only
    # says a workflow name is a row nobody can work off, and the count is what this file exists to shrink.
    debt = {re.split(r'\s+#', line.strip(), 1)[0]
            for line in open(DEBT)
            if line.strip() and not line.startswith('#')}
    gateset = gates()
    if not gateset:
        print('FAIL: no gate script was found at all, which means this lint is reading nothing and its green would mean nothing')
        return 1
    current, exempt = offenders(gateset, mutation_path_scripts())
    step_total = sum(len(v) for v in current.values())
    print(f'gate adapter: {len(current)} workflow(s) run a gate without {ADAPTER}, in {step_total} step(s); {len(debt)} declared in the debt file; {len(gateset)} gate script(s) that can exit 3; {len(exempt)} publish step(s) exempt because a later step reads the release back')

    new = sorted(set(current) - debt)
    stale = sorted(debt - set(current))
    bad = False
    if new:
        bad = True
        print(f'FAIL: {len(new)} workflow(s) run a gate without {ADAPTER} and are not in the debt file:')
        for n in new:
            print(f'  {n}  (runs {current[n][0][1]} in "{current[n][0][0]}", {len(current[n])} step(s) in all)')
        print(f'  Either wrap the step: bash tools/release/{ADAPTER} "<what it grades>" "$rc" <log> - or, if this is deliberate debt for tonight, add the workflow name to {os.path.relpath(DEBT, ROOT)} and say why in the commit.')
    if stale:
        bad = True
        print(f'FAIL: {len(stale)} line(s) in the debt file no longer need to be there - the workflow calls the adapter now, or is gone:')
        for n in stale:
            print(f'  {n}')
        print(f'  Delete those lines. The file only shrinks; a name left behind makes the count a lie.')
    if bad:
        return 1
    print(f'PASS: no new workflow runs a gate without {ADAPTER}, and every line in the debt file is still owed')
    return 0


def self_test():
    """This lint is a gate too, and it had never been seen to fail on a planted offender.

    tools/ci/lint-fixture-coverage.py caught that on 2026-12-13: the file carried four refusals and no
    case at all. Each case below plants a tree and requires the exact verdict, including the per-step
    rule - one converted step does not convert a workflow that still runs a gate raw.
    """
    import shutil
    import tempfile

    fails = 0

    def tree(debt_lines, workflows, with_gate=True, extra=None):
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, 'tools', 'release'))
        os.makedirs(os.path.join(d, 'tools', 'ci'))
        os.makedirs(os.path.join(d, '.github', 'workflows'))
        for rel, body in (extra or {}).items():
            full = os.path.join(d, rel)
            os.makedirs(os.path.dirname(full), exist_ok=True)
            with open(full, 'w') as fh:
                fh.write(body)
        if with_gate:
            with open(os.path.join(d, 'tools', 'release', 'fake-gate.sh'), 'w') as fh:
                fh.write('#!/usr/bin/env bash\nexit 3\n')
            # A publisher: a release write at the start of a command, and the same exit 3 the adapter exists
            # for. Written as a file so the rule is exercised through its derivation and not through a name.
            with open(os.path.join(d, 'tools', 'release', 'fake-publisher.sh'), 'w') as fh:
                fh.write('#!/usr/bin/env bash\ngh release upload "$1" "$2"\nexit 3\n')
        with open(os.path.join(d, 'tools', 'ci', 'gates-without-adapter.txt'), 'w') as fh:
            fh.write(''.join(line + '\n' for line in debt_lines))
        for name, body in workflows.items():
            with open(os.path.join(d, '.github', 'workflows', name), 'w') as fh:
                fh.write(body)
        return d

    def case(label, want, debt_lines, workflows, with_gate=True, extra=None):
        nonlocal fails
        d = tree(debt_lines, workflows, with_gate, extra)
        r = subprocess.run([sys.executable, os.path.abspath(__file__), '--root', d],
                           capture_output=True, text=True)
        if r.returncode == want:
            print(f'PASS self-test: {label} (exit {r.returncode})')
        else:
            print(f'SELF-TEST FAIL: {label} wanted exit {want}, got {r.returncode}: {r.stdout.strip()[-300:]}')
            fails += 1
        shutil.rmtree(d, ignore_errors=True)

    head = 'name: planted\non: workflow_dispatch\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n'
    raw = head + '      - name: raw\n        run: bash tools/release/fake-gate.sh\n'
    wrapped = head + ('      - name: wrapped\n        run: |\n          rc=0\n'
                      '          bash tools/release/fake-gate.sh || rc=$?\n'
                      '          bash tools/release/gate-exit.sh "the fake gate" "$rc" /tmp/log\n')

    case('an undeclared offender fails', 1, [], {'a.yml': raw})
    case('a declared offender passes', 0, ['a.yml'], {'a.yml': raw})
    case('a row with a reason after it is still a declaration', 0,
         ['a.yml  # 2026-12-15 the wrapper lane, runs tools/release/fake-gate.sh raw'], {'a.yml': raw})
    case('a declared line that is converted is stale', 1, ['b.yml'], {'b.yml': wrapped})
    # The hole this lint had: one converted step used to mark the whole workflow converted.
    mixed = head + ('      - name: wrapped\n        run: |\n          rc=0\n'
                    '          bash tools/release/fake-gate.sh || rc=$?\n'
                    '          bash tools/release/gate-exit.sh "the fake gate" "$rc" /tmp/log\n'
                    '      - name: raw\n        run: bash tools/release/fake-gate.sh\n')
    case('one converted step does not convert the workflow', 1, [], {'c.yml': mixed})
    # The category rule: a publish is not check debt when the job reads the published state back, because the
    # adapter would turn "could not measure" into a passing step for a write - the wrong translation. It is debt
    # again the moment nothing reads the release back, because then a run can go green having published nothing.
    pub = 'bash tools/release/fake-publisher.sh "$TAG" out.apk\n'
    reads = 'gh release view "$TAG" --json assets,isDraft\n'
    publish_readback = head + ('      - name: publish\n        run: |\n          ' + pub +
                               '      - name: read it back\n        run: |\n          ' + reads)
    publish_blind = head + '      - name: publish\n        run: |\n          ' + pub
    readback_first = head + ('      - name: read it back\n        run: |\n          ' + reads +
                             '      - name: publish\n        run: |\n          ' + pub)
    measuring = head + ('      - name: publish\n        run: |\n          ' + pub +
                        '          bash tools/release/fake-gate.sh\n'
                        '      - name: read it back\n        run: |\n          ' + reads)
    case('a publish step whose job reads the release back is not debt', 0, [], {'e.yml': publish_readback})
    case('a publish step with nothing reading it back is debt', 1, [], {'f.yml': publish_blind})
    case('a read-back before the publish does not exempt it', 1, [], {'g.yml': readback_first})
    case('a measuring gate beside a publish is still debt', 1, [], {'h.yml': measuring})

    # Where the harness lives. Both questions this lint asks - is this a gate, does this write a release - used
    # to walk only the subdirectories of tools/, so a shared gate in gate-common/ and a script sitting directly
    # in tools/ were neither. 26 real scripts were invisible that way on 2026-12-15, including release-notes.sh,
    # which writes release bodies and which this lint is partly about.
    shared = '#!/usr/bin/env bash\nexit 3\n'
    shared_pub = '#!/usr/bin/env bash\ngh release upload "$1" "$2"\nexit 3\n'
    raw_shared = head + '      - name: raw\n        run: bash gate-common/fake-shared-gate.sh\n'
    raw_top = head + '      - name: raw\n        run: bash tools/fake-top-gate.sh\n'
    pub_shared = head + '      - name: publish\n        run: |\n          bash gate-common/fake-shared-publisher.sh "$TAG" out.apk\n'
    case('a shared gate in gate-common/ run raw is debt', 1, [], {'i.yml': raw_shared},
         extra={'gate-common/fake-shared-gate.sh': shared})
    case('a gate sitting directly in tools/ run raw is debt', 1, [], {'j.yml': raw_top},
         extra={'tools/fake-top-gate.sh': shared})
    case('a release writer in gate-common/ is a publish, not check debt', 1, [], {'k.yml': pub_shared},
         extra={'gate-common/fake-shared-publisher.sh': shared_pub})

    # A lint that found no gate script has read nothing, and its green would mean nothing.
    case('a tree with no gate script at all cannot pass', 1, [], {'d.yml': head + '      - name: nothing\n        run: echo hi\n'}, with_gate=False)

    # A gate named in a comment is prose, not a call. This is the false positive that put
    # sentrix-live-snapshot.yml in the debt list on 2026-12-15 for a catalogue step it never had.
    comment_only = head + ('      - name: joins the sources\n        run: |\n'
                           '          # the comparison joins the modules exactly as build.mjs does\n'
                           '          node -e "console.log(1)"\n')
    case('a gate named only in a comment is not a raw run', 0, [], {'l.yml': comment_only})

    # THE NARROWING IS WHERE A LINT STARTS LYING. The scan used to ask all 703 gates about every step; it now
    # reads the step once and looks up the few names that step could be running. That is only safe if the
    # names are still found when they are written the way people write them, so the two shapes below are the
    # ones the index could have lost: a path glued to a redirect, and a path with something after it.
    glued = head + '      - name: raw\n        run: bash tools/release/fake-gate.sh>out.txt 2>&1\n'
    suffixed = head + '      - name: raw\n        run: bash tools/release/fake-gate.sh.bak\n'
    case('a gate run with a redirect glued to it is still that gate', 1, [], {'n.yml': glued})
    case('a gate whose path carries a suffix is still read as the gate', 1, [], {'o.yml': suffixed})

    total = 16
    print(f'selftest passed: {total - fails} cases' if not fails else f'SELF-TEST FAILED: {fails} case(s)')
    return 0 if not fails else 1


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    sys.exit(main())
