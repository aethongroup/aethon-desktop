#!/usr/bin/env python3
"""Which workflows read a secret without the shared guard, counted from the tree, and a record that may only shrink.

A lane that cannot read its token must refuse or classify, never report clean. On 2026-12-16 and 17 that rule was
broken five times, and every one was caught by a person noticing rather than by the pipeline: an empty
CF_API_TOKEN for one scheduled run while the same secret worked minutes either side, a mount that vanished after a
sandbox restart, a weaker token that replaced a verified one and was read as success, a tag written before the
measurement, and a tag pushed on an unmeasured ship.

The guard is tools/ci/require-secret.sh - one script, called from the step that needs the value, which exits 3
naming the secret and the reason when it is empty or when its probe fails. This check is the other half: it reads
the tree and says how many workflows read one of these secrets and how many go through the guard, and it fails when
a workflow that reads a secret appears without one. That is the half that survives the 157th workflow, because it
does not depend on the new file's cooperation.

usage:
  lint-secret-guards.py              report and compare with the record
  lint-secret-guards.py --write      record today's list (debt, and it may only shrink)
  lint-secret-guards.py --self-test  prove each ending on files it writes itself
exit: 0 nothing new is unguarded, 1 a workflow reads a secret with no guard and the record does not know it, 3 nothing read

WHAT A RECORDED LINE MEANS. Every entry in the record - an unguarded file, a misplaced step, an unguarded
job/secret pair - is a decision someone took after looking, and its `why` is the reason. So the record is not a
to-do list, and the two ways to get it wrong are both silent:

  a guard added to a recorded pair is a change to a decision, not a fix. The 60 pairs with no checkout cannot run
  the shared script there at all; the 25 whose job never refuses on an empty value gain a guard that changes
  nothing a person can see; the 13 read before the checkout and the 3 that check out another repository would get
  a step that exits 127. Each of those needs its own reason replaced by the change, in the same commit.

  a recorded pair that has disappeared is a stale claim, and it fails the check rather than passing quietly. Fix it
  by removing the line with the reason the pair is gone (the file deleted, the job renamed, the secret no longer
  read), never by re-recording the whole list with --write, which would drop every other decision's reason too.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORKFLOWS = os.path.join(ROOT, '.github', 'workflows')
RECORD = os.path.join(ROOT, 'tools', 'ci', 'secret-guard-debt.json')

SECRETS = ('CF_API_TOKEN', 'CLOUDFLARE_API_TOKEN', 'RELEASE_TOKEN')
GUARD = 'require-secret.sh'


def secrets_in(text):
    """The secrets this file really needs read, not every name that looks like one.

    A file that writes `CLOUDFLARE_API_TOKEN: ${{ secrets.CF_API_TOKEN }}` mentions two names and needs one
    credential: the second is a variable the first was assigned to, and demanding a guard for it invents debt in the
    direction that hides the real lines. So a name that only ever appears as the left side of such an assignment,
    and never as secrets.NAME, is not a secret this file has to guard.
    """
    out = []
    for s in SECRETS:
        if not re.search(r'\b' + s + r'\b', text):
            continue
        derived = re.search(r'^\s*' + s + r':\s*\$\{\{\s*secrets\.(\w+)\s*\}\}', text, re.M)
        reads_itself = re.search(r'secrets\.' + s + r'\b', text)
        if derived and derived.group(1) in SECRETS and not reads_itself:
            continue
        out.append(s)
    return sorted(out)


def guarded_for(text, secret):
    """True when this file calls the guard for that secret AND asserts at the end that the guard ran.

    Both halves, because either alone is a lane that can report success without reading its credential: the guard
    without the assertion is a step a lane can skip, and the assertion without the guard is an assertion that always
    fails. A file that carries only its own emptiness test is not counted - its test proves the value was there at
    that line, and says nothing about whether the run's result was reported on a credential it never read.
    """
    calls = re.search(r'require-secret\.sh\s+' + secret + r'\b', text)
    asserts = re.search(r'--assert-guarded[^\n]*\b' + secret + r'\b', text)
    if calls and asserts:
        return True
    # A job with no checkout cannot run the shared script - the runner answers 127 because the file is not in the
    # workspace - so those jobs carry the same rule inline: refuse on an empty value and leave the same marker.
    # It is a second implementation, and it is counted as guarded only when BOTH halves are there, the same rule
    # as the script's.
    inline_guard = re.search(r'COULD-NOT-RUN: ' + secret + r' is empty', text)
    inline_marker = re.search(r'secret-guard/' + secret, text)
    inline_assert = re.search(r'this run never read ' + secret, text)
    return bool(inline_guard and inline_marker and inline_assert)


# --- placement ---------------------------------------------------------------------------------------------
# A guard is a script the job runs, and the marker it leaves is a file in that job's temp directory. So the two
# questions a file-level count cannot answer are: does the assertion sit in the job that called the guard, and does
# the guard sit in the job that reads the secret? On 2026-12-17 a sweep of 109 files passed a file-level check with
# 66 placements wrong: the guard in the first job of each file and the assertion in the last, when the token is read
# in a job between them. Twenty-one lanes exited 3 on every run, and every one of those files looked correct alone.

def _jobs(text):
    """[(job_id, [lines])] for the jobs in this workflow, read as text so comments survive untouched."""
    lines = text.splitlines()
    out, cur, started = [], None, False
    for line in lines:
        if re.match(r'^jobs:\s*$', line):
            started = True
            continue
        if not started:
            continue
        if re.match(r'^[A-Za-z]', line):
            break                      # the next top-level key ends jobs:
        m = re.match(r'^  ([A-Za-z0-9_-]+):\s*$', line)
        if m:
            cur = [m.group(1), []]
            out.append(cur)
        elif cur is not None:
            cur[1].append(line)
    return [(j, body) for j, body in out]


def _steps(body):
    """[[lines]] for each step of a job body, split on the six-space dash."""
    out, cur = [], None
    for line in body:
        if re.match(r'^      - ', line):
            cur = [line]
            out.append(cur)
        elif cur is not None:
            cur.append(line)
    return out


def _step_text(step):
    return '\n'.join(step)


def _field(step, name):
    for line in step:
        m = re.match(r'^        ' + name + r':\s*(.+?)\s*$', line)
        if m:
            return m.group(1)
    return None


def sparse_dirs(steps):
    """The sparse-checkout patterns of every checkout in this job, as written."""
    out = set()
    for step in steps:
        txt = _step_text(step)
        if 'actions/checkout' not in txt:
            continue
        for m in re.finditer(r'^\s*sparse-checkout:\s*(.*)$', txt, re.M):
            v = m.group(1).strip()
            if v:
                out.add(v.strip('|').strip())
        # the block form: a `sparse-checkout: |` line followed by indented patterns
        for blk in re.finditer(r'^\s*sparse-checkout:\s*\|\s*\n((?:\s+-?\s*\S.*\n)+)', txt, re.M):
            for line in blk.group(1).splitlines():
                if line.strip():
                    out.add(line.strip())
    return {x for x in out if x and x != '|'}


def _step_id(step):
    """A step's id, written either as `- id: x` on the dash line or as a field of its own."""
    inline = re.match(r'^\s*-\s*id:\s*(\S+)\s*$', step[0]) if step else None
    return _field(step, 'id') or (inline.group(1) if inline else None)


def _self_checkout_dirs(steps):
    """The directories where THIS repository's tree is checked out, in order, as the steps go."""
    dirs = set()
    for step in steps:
        if 'actions/checkout' not in _step_text(step):
            continue
        repo = None
        path = '.'
        inside_with = False
        for line in step:
            if re.match(r'^        with:\s*$', line):
                inside_with = True
                continue
            if inside_with:
                m = re.match(r'^          (\w+):\s*(.+?)\s*$', line)
                if m:
                    if m.group(1) == 'repository':
                        repo = m.group(2)
                    elif m.group(1) == 'path':
                        path = m.group(2).strip("'\"")
        if repo and 'github.repository' not in repo:
            continue                   # another repository: it carries no tools/ci/require-secret.sh
        dirs.add(path)
    return dirs


def placement_problems(text):
    """[(kind, job, secret, detail)] - guards and assertions that cannot work where they are."""
    problems = []
    seen_sparse = set()
    for job, body in _jobs(text):
        steps = _steps(body)
        dirs = set()
        for i, step in enumerate(steps):
            st = _step_text(step)
            if 'actions/checkout' in st:
                dirs = _self_checkout_dirs(steps[:i + 1])
            run = st
            if 'require-secret.sh' not in run:
                continue
            asserts = set()
            for grp in re.findall(r'--assert-guarded ([A-Z0-9_ ]+)', run):
                asserts.update(grp.split())
            calls = set() if asserts else set(re.findall(r'require-secret\.sh\s+([A-Z][A-Z0-9_]+)', run))
            earlier = [_step_text(s) for s in steps[:i]]
            later = [_step_text(s) for s in steps[i + 1:]]
            for name in sorted(asserts):
                if not any(re.search(r'require-secret\.sh\s+' + name + r'\b', e) and '--assert-guarded' not in e for e in earlier):
                    problems.append(('ASSERT-IN-JOB-WITHOUT-GUARD', job, name,
                                     'the assertion asks for a marker no step before it in this job left'))
            # A guard whose condition tests an output of a step that runs LATER is skipped on every run, so it
            # never leaves the marker the assertion at the end asks for - and the assertion, evaluated when the
            # output does exist, then fails with "this run never read <SECRET>". Measured 2026-12-17 on run
            # 50058227422: the page job's RELEASE_TOKEN guard stood at the top of the job with
            # `if: steps.newer.outputs.deployed == 'yes'`, and the step with id: newer runs a hundred lines
            # later. It was skipped, the pins step used the token anyway, and step 31 exited 3. Placement by
            # file position rather than by job is the same defect the sweep fixed in 66 files this morning;
            # this is its condition-shaped half.
            # A guard runs from the repository root, and a job that checks this repository out SPARSE may not
            # have tools/ci in the tree it checks out: `sparse-checkout: tools/release` leaves the guard's own
            # script absent and the step dies 127 before it can guard anything. Measured 2026-12-17 on run
            # 50133890287, PRISM's publish job: "bash: tools/ci/require-secret.sh: No such file or directory".
            # The path check above cannot see this - the checkout is at the root, so the directory exists.
            sparse = sparse_dirs(steps)
            if sparse and not any('tools/ci' in x for x in sparse) and ('SPARSE-CHECKOUT-MISSES-GUARD', job) not in seen_sparse:
                seen_sparse.add(('SPARSE-CHECKOUT-MISSES-GUARD', job))
                problems.append(('SPARSE-CHECKOUT-MISSES-GUARD', job, ','.join(sorted(asserts | calls)) or 'ANY',
                                 'this job checks this repository out sparse (%s) and the sparse list does not name '
                                 'tools/ci, so tools/ci/require-secret.sh is not in the tree the guard runs from'
                                 % ', '.join(sorted(sparse))))
            cond = _field(step, 'if') or ''
            earlier_ids = {_step_id(s) for s in steps[:i]}
            earlier_ids.discard(None)
            for dep in sorted(set(re.findall(r'steps\.([A-Za-z0-9_-]+)\.outputs', cond))):
                if dep in earlier_ids:
                    continue
                problems.append(('GUARD-CONDITION-UNREACHABLE', job, ','.join(sorted(asserts | calls)) or 'ANY',
                                 'the condition tests steps.%s.outputs and no step with id: %s runs before this one '
                                 'in this job, so this step is skipped on every run' % (dep, dep)))
            for name in sorted(calls):
                reads = [x for x in earlier + later
                         if re.search(r'\$\{\{[^}]*secrets\.' + name + r'\b', x) and 'require-secret.sh' not in x]
                if not reads:
                    problems.append(('GUARD-IN-JOB-THAT-READS-NOTHING', job, name,
                                     'no step in this job reads %s, so this read exists only to satisfy the check' % name))
                wd = _field(step, 'working-directory')
                target = wd if wd else '.'
                reachable = any(d == target or d == '.' and target == '.' for d in dirs)
                if not reachable:
                    # The script may also be named relative to a checkout at a path, which is how a job that
                    # checks this repository out beside another one runs it: `bash harness/tools/ci/
                    # require-secret.sh`. That is reachable and was being reported as missing, which is a
                    # recorded defect that cannot honestly be retired - the pins workflow was fixed this way
                    # on 2026-12-17 and the lint still called it unreachable.
                    named = re.search(r'((?:[A-Za-z0-9_.-]+/)+)tools/ci/require-secret\.sh', run)
                    if named and named.group(1).rstrip('/') in dirs:
                        reachable = True
                if not reachable:
                    problems.append(('GUARD-UNREACHABLE', job, name,
                                     'this job has no checkout of this repository at %s, so tools/ci/require-secret.sh '
                                     'is not there and the step exits 127 before it can guard anything' % target))
    return problems


def unguarded_pairs(text):
    """[(job, secret)] for every job that reads a secret with no guard call in that job before the read.

    The file-level count answers "does this workflow contain a guard". This answers the question a lane owner
    asks: in this job, is the credential checked before it is used? A workflow can be counted as guarded and
    still have eleven jobs that read the token with nothing in front of them.
    """
    out = []
    for job, body in _jobs(text):
        steps = _steps(body)
        for name in SECRETS:
            ex = re.compile(r'\$\{\{[^}]*secrets\.' + name + r'\b')
            uses = [i for i, st in enumerate(steps)
                    if ex.search(_step_text(st)) and 'require-secret.sh' not in _step_text(st)]
            if not uses:
                continue
            guards = [i for i, st in enumerate(steps)
                      if re.search(r'require-secret\.sh\s+' + name + r'\b', _step_text(st))
                      and '--assert-guarded' not in _step_text(st)]
            if guards and min(guards) <= min(uses):
                continue
            out.append((job, name))
    return out


def pair_key(name, pair):
    return '%s:%s:%s' % (name, pair[0], pair[1])


def compare_pairs(found, recorded):
    """New unguarded job/secret pairs fail; a recorded pair that is gone is a stale claim and also fails."""
    problems, seen = [], set()
    for name in sorted(found):
        for pair in found[name].get('pairs', []):
            key = pair_key(name, pair)
            seen.add(key)
            if key in recorded:
                continue
            problems.append('UNGUARDED JOB: .github/workflows/%s job=%s reads %s with no guard call in that job '
                            'before the read. The file may still be counted as guarded; this job is not.'
                            % (name, pair[0], pair[1]))
    for key in sorted(set(recorded) - seen):
        problems.append('STALE PAIR RECORD: %s is recorded and the job no longer reads that secret unguarded - '
                        'delete the entry.' % key)
    return problems

def scan(directory):
    """{workflow: {'secrets': [...], 'unguarded': [...]}} for every workflow that reads one of them."""
    out = {}
    if not os.path.isdir(directory):
        return None
    for name in sorted(os.listdir(directory)):
        if not (name.endswith('.yml') or name.endswith('.yaml')):
            continue
        try:
            text = open(os.path.join(directory, name), encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        hit = secrets_in(text)
        if not hit:
            continue
        unguarded = [s for s in hit if not guarded_for(text, s)]
        out[name] = {'secrets': hit, 'unguarded': unguarded, 'placement': placement_problems(text),
                     'pairs': unguarded_pairs(text)}
    return out


def summarise(found):
    guarded = [n for n, v in found.items() if not v['unguarded']]
    unguarded = [n for n, v in found.items() if v['unguarded']]
    return guarded, unguarded


PLACEMENT_WHY = {
    'ASSERT-IN-JOB-WITHOUT-GUARD': 'the assertion asks for a marker a different job left, so it exits 3 every run',
    'GUARD-IN-JOB-THAT-READS-NOTHING': 'the job does not read the secret, so the guard is decoration',
    'GUARD-UNREACHABLE': 'the script is not at that path in that job, so the step exits 127',
    'GUARD-CONDITION-UNREACHABLE': 'the condition tests an output of a step that has not run yet, so the guard is skipped every run and the assertion at the end of the job fails',
    'SPARSE-CHECKOUT-MISSES-GUARD': 'the job checks this repository out sparse without tools/ci, so the guard step exits 127 before it can guard anything',
}


def placement_key(name, problem):
    kind, job, secret, _ = problem
    return '%s:%s:%s:%s' % (name, job, kind, secret)


def compare_placement(found, recorded, stated_files=()):
    """New placement problems fail; a recorded one that is gone is a stale claim and also fails.

    Recorded rather than fixed outright because some of these sit in files another lane owns (the site lane is
    fixing datumhq-deploy and pins-follow-releases today), and a check that cannot land until every lane is clean
    is a check that does not land. The record may only shrink, on the same rule as the debt: growth is stated in
    the commit message.
    """
    problems, seen = [], set()
    for name in sorted(found):
        for problem in found[name].get('placement', []):
            key = placement_key(name, problem)
            seen.add(key)
            if key in recorded or name in stated_files:
                continue
            kind, job, secret, detail = problem
            problems.append('PLACEMENT %s: .github/workflows/%s job=%s %s - %s'
                            % (kind, name, job, secret, detail))
    for key in sorted(set(recorded) - seen):
        problems.append('STALE PLACEMENT RECORD: %s is recorded and the tree no longer has it - delete the entry '
                        'rather than leaving the record claiming a defect that is gone.' % key)
    return problems


def compare(found, recorded):
    problems = []
    for name in sorted(found):
        if found[name]['unguarded'] and name not in recorded:
            problems.append(
                'UNGUARDED: .github/workflows/%s reads %s and does not both call tools/ci/%s for it and assert at the '
                'end that the guard ran. A run of it cannot tell an empty credential from a working one, and nothing '
                'in it stops the run reporting success on a secret it never read.' % (name, ', '.join(found[name]['unguarded']), GUARD))
        if not found[name]['unguarded'] and name in recorded:
            problems.append(
                'STALE RECORD: %s is recorded as unguarded and now guards %s - delete its entry rather than leaving the '
                'record claiming debt that is paid.' % (name, ', '.join(found[name]['secrets'])))
    for name in sorted(set(recorded) - set(found)):
        problems.append('STALE RECORD: %s is recorded as reading a secret and no longer does - delete its entry.' % name)
    return problems


def self_test():
    import tempfile
    ok = bad = 0

    def case(cond, name, detail=''):
        nonlocal ok, bad
        if cond:
            ok += 1
            print('ok   ' + name)
        else:
            bad += 1
            print('FAIL ' + name + (' :: ' + detail if detail else ''))

    with tempfile.TemporaryDirectory() as d:
        open(os.path.join(d, 'bare.yml'), 'w').write('        env:\n          T: ${{ secrets.CF_API_TOKEN }}\n        run: deploy\n')
        open(os.path.join(d, 'guarded.yml'), 'w').write(
            '        run: |\n          bash tools/ci/require-secret.sh CF_API_TOKEN --why x\n'
            '      - run: bash tools/ci/require-secret.sh --assert-guarded CF_API_TOKEN\n')
        open(os.path.join(d, 'half.yml'), 'w').write('        run: |\n          bash tools/ci/require-secret.sh CF_API_TOKEN --why x\n')
        open(os.path.join(d, 'own-test.yml'), 'w').write('        run: |\n          test -n "$CF_API_TOKEN" || exit 3\n')
        open(os.path.join(d, 'colon.yml'), 'w').write('        run: echo "${RELEASE_TOKEN:?no token}"\n')
        open(os.path.join(d, 'derived.yml'), 'w').write(
            '        env:\n          CF: ${{ secrets.CF_API_TOKEN }}\n        run: |\n          test -n "$CF" || exit 3\n')
        open(os.path.join(d, 'clean.yml'), 'w').write('        run: echo hello\n')
        found = scan(d)
        case(sorted(found) == ['bare.yml', 'colon.yml', 'derived.yml', 'guarded.yml', 'half.yml', 'own-test.yml'], 'every workflow that reads a secret is seen', str(sorted(found)))
        case(found['half.yml']['unguarded'] == ['CF_API_TOKEN'],
             'the guard without the assertion is not guarded', str(found['half.yml']))
        case(found['derived.yml']['unguarded'] == ['CF_API_TOKEN'],
             'a test on the assigned variable is not the shared guard either', str(found['derived.yml']))
        case(found['bare.yml']['unguarded'] == ['CF_API_TOKEN'], 'a bare reference is unguarded', str(found['bare.yml']))
        case(found['guarded.yml']['unguarded'] == [], 'calling the shared guard counts as guarded', str(found['guarded.yml']))
        case(found['own-test.yml']['unguarded'] == ['CF_API_TOKEN'],
             'a file with only its own emptiness test is NOT guarded: the test is not the assertion', str(found['own-test.yml']))
        case(found['colon.yml']['unguarded'] == ['RELEASE_TOKEN'], '${VAR:?} alone is not guarded either', str(found['colon.yml']))
        g, u = summarise(found)
        case(sorted(u) == ['bare.yml', 'colon.yml', 'derived.yml', 'half.yml', 'own-test.yml'], 'the unguarded list is every file without both halves', str(u))
        # The record holds the UNGUARDED ones only; recording a guarded file is itself a stale claim.
        rec = {n: {} for n in u}
        case(compare(found, rec) == [], 'a record that names every unguarded file is not a problem', str(compare(found, rec)))
        case(any('STALE RECORD: guarded.yml' in x for x in compare(found, {'bare.yml': {}, 'guarded.yml': {}})),
             'recording a guarded file is a stale claim', str(compare(found, {'bare.yml': {}, 'guarded.yml': {}})))
        p = compare(found, {})
        case(len(p) == len(u) and all(x.startswith('UNGUARDED') for x in p), 'an unrecorded unguarded workflow fails', str(p))
        p = compare(found, dict(rec, **{'gone.yml': {}}))
        case(any(x.startswith('STALE RECORD: gone.yml') for x in p), 'a recorded workflow that no longer exists fails', str(p))
        p = compare(found, dict(rec, **{'guarded.yml': {}}))
        case(any('STALE RECORD: guarded.yml' in x for x in p), 'a workflow that started guarding fails the stale record', str(p))

    # --- placement, the three conditions a file-level count cannot see -------------------------------------
    # The case that would have caught the 2026-12-17 sweep: the guard in one job and the assertion in another.
    with tempfile.TemporaryDirectory() as d:
        def wf(name, text):
            open(os.path.join(d, name), 'w').write(text)

        wf('placed.yml', """jobs:
  build:
    steps:
      - uses: actions/checkout@v4
      - name: guard
        env:
          T: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why x
      - name: use
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh release view
      - name: assert
        if: always()
        run: bash tools/ci/require-secret.sh --assert-guarded RELEASE_TOKEN
""")
        wf('split.yml', """jobs:
  build:
    steps:
      - uses: actions/checkout@v4
      - name: guard
        env:
          T: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why x
      - name: use
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh release view
  note:
    steps:
      - uses: actions/checkout@v4
      - name: assert
        if: always()
        run: bash tools/ci/require-secret.sh --assert-guarded RELEASE_TOKEN
""")
        wf('decor.yml', """jobs:
  build:
    steps:
      - uses: actions/checkout@v4
      - name: guard
        env:
          T: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why x
  publish:
    steps:
      - uses: actions/checkout@v4
      - name: use
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh release view
""")
        wf('otherrepo.yml', """jobs:
  build:
    steps:
      - uses: actions/checkout@v4
        with:
          repository: aethongroup/datumhq
          path: datumhq
      - name: guard
        env:
          T: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why x
      - name: use
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh release view
""")
        wf('pathwd.yml', """jobs:
  build:
    steps:
      - uses: actions/checkout@v4
        with:
          path: tooling
      - name: guard
        working-directory: tooling
        env:
          T: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why x
      - name: use
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh release view
      - name: assert
        working-directory: tooling
        if: always()
        run: bash tools/ci/require-secret.sh --assert-guarded RELEASE_TOKEN
""")
        wf('pathnowd.yml', """jobs:
  build:
    steps:
      - uses: actions/checkout@v4
        with:
          path: tooling
      - name: guard
        env:
          T: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why x
      - name: use
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh release view
""")
        found2 = scan(d)
        p2 = lambda n: [x[0] for x in found2.get(n, {}).get('placement', [])]
        case(p2('placed.yml') == [], 'a guard, a read and an assertion in one job is clean', str(p2('placed.yml')))
        case(p2('split.yml') == ['ASSERT-IN-JOB-WITHOUT-GUARD'],
             'a guard in one job and the assertion in another fails - the case that would have caught the sweep',
             str(p2('split.yml')))
        case(p2('decor.yml') == ['GUARD-IN-JOB-THAT-READS-NOTHING'],
             'a guard in a job that reads no secret fails', str(p2('decor.yml')))
        case(p2('otherrepo.yml') == ['GUARD-UNREACHABLE'],
             'a job that checks out another repository at a path cannot run the script', str(p2('otherrepo.yml')))
        case(p2('pathwd.yml') == [], 'this repository at a path, with the working directory set, is clean', str(p2('pathwd.yml')))
        case(p2('pathnowd.yml') == ['GUARD-UNREACHABLE'],
             'this repository at a path without the working directory cannot run the script', str(p2('pathnowd.yml')))
        # The failing fixture is run 50058227422, 2026-12-17: the page job's RELEASE_TOKEN guard stood at the
        # top of the job with `if: steps.newer.outputs.deployed == 'yes'`, the step with id: newer runs a
        # hundred lines later, so the guard was skipped every run, the pins step used the token anyway, and
        # the closing assertion exited 3 with "this run never read RELEASE_TOKEN".
        wf('conditionlater.yml', """jobs:
  page:
    steps:
      - uses: actions/checkout@v4
      - name: The token this job needs, read before it is used
        if: steps.newer.outputs.deployed == 'yes'
        env:
          T: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why x
      - name: use
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh run list
      - id: newer
        run: echo "deployed=yes" >> "$GITHUB_OUTPUT"
      - name: Every secret this job needed was read through the guard
        if: always() && steps.newer.outputs.deployed == 'yes'
        run: bash tools/ci/require-secret.sh --assert-guarded RELEASE_TOKEN
""")
        wf('conditionbefore.yml', """jobs:
  page:
    steps:
      - uses: actions/checkout@v4
      - id: newer
        run: echo "deployed=yes" >> "$GITHUB_OUTPUT"
      - name: The token this job needs, read before it is used
        if: steps.newer.outputs.deployed == 'yes'
        env:
          T: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why x
      - name: use
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh run list
      - name: Every secret this job needed was read through the guard
        if: always() && steps.newer.outputs.deployed == 'yes'
        run: bash tools/ci/require-secret.sh --assert-guarded RELEASE_TOKEN
""")
        # The sparse case, from run 50133890287 (2026-12-17): PRISM's publish job checks this repository out
        # with `sparse-checkout: tools/release`, runs the guard from the root, and dies 127 because tools/ci
        # is not in the tree. The pair is the same file with tools/ci added.
        wf('sparse.yml', """jobs:
  publish:
    steps:
      - uses: actions/checkout@v4
        with:
          sparse-checkout: tools/release
          persist-credentials: false
      - name: The token this job needs, read before it is used
        env:
          T: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why x
      - name: use
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh release view
      - name: Every secret this job needed was read through the guard
        if: always()
        run: bash tools/ci/require-secret.sh --assert-guarded RELEASE_TOKEN
""")
        wf('sparseok.yml', """jobs:
  publish:
    steps:
      - uses: actions/checkout@v4
        with:
          sparse-checkout: tools/release tools/ci
          persist-credentials: false
      - name: The token this job needs, read before it is used
        env:
          T: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why x
      - name: use
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: gh release view
      - name: Every secret this job needed was read through the guard
        if: always()
        run: bash tools/ci/require-secret.sh --assert-guarded RELEASE_TOKEN
""")
        found4 = scan(d)
        case(sorted({x[0] for x in found4.get('sparse.yml', {}).get('placement', [])}) == ['SPARSE-CHECKOUT-MISSES-GUARD'],
             'a sparse checkout without tools/ci fails the guard step with 127 - run 50133890287, PRISM publish',
             str(found4.get('sparse.yml', {}).get('placement')))
        case(found4.get('sparseok.yml', {}).get('placement', []) == [],
             'the same job with tools/ci in the sparse list is clean', str(found4.get('sparseok.yml', {}).get('placement')))
        found3 = scan(d)   # these two files were written after the scan above
        # One problem, not two: the assertion sits after `- id: newer`, so its own condition is reachable, and
        # that is exactly why the run looked like a guard that ran and a check that failed. Only the guard, which
        # stands above the step it tests, is unreachable.
        case([x[0] for x in found3.get('conditionlater.yml', {}).get('placement', [])] ==
             ['GUARD-CONDITION-UNREACHABLE'],
             'a guard that tests an output of a step running later is unreachable - run 50058227422, the page '
             'job that skipped its guard and then failed the check about it',
             str(found3.get('conditionlater.yml', {}).get('placement')))
        case([x[0] for x in found3.get('conditionbefore.yml', {}).get('placement', [])] == [],
             'the same guard placed after the step it tests is clean, so the rule is about reachability and '
             'not about the condition', str(found3.get('conditionbefore.yml', {}).get('placement')))
        rec = {placement_key(n, pr): {} for n in found2 for pr in found2[n].get('placement', [])}
        case(compare_placement(found2, rec) == [], 'a record that names every placement defect is not a problem',
             str(compare_placement(found2, rec)))
        case(any(x.startswith('PLACEMENT') for x in compare_placement(found2, {})), 'an unrecorded placement defect fails',
             str(compare_placement(found2, {})))
        stale = dict(rec)
        stale['gone.yml:build:GUARD-UNREACHABLE:RELEASE_TOKEN'] = {}
        case(any('STALE PLACEMENT RECORD' in x for x in compare_placement(found2, stale)),
             'a recorded placement defect that is gone is a stale claim', str(compare_placement(found2, stale)))
        case(compare_placement(found2, {}, {'split.yml'}) and
             all('split.yml' not in x for x in compare_placement(found2, {}, {'split.yml'})),
             'growth named in the commit message is allowed, and only for the files it names',
             str(compare_placement(found2, {}, {'split.yml'})))

    case(scan(os.path.join(ROOT, 'does-not-exist')) is None, 'an unreadable directory is not a pass', 'returned something')
    print('\nself-test: %d checks passed' % ok if not bad else '\nself-test: %d of %d failed' % (bad, ok + bad))
    return 0 if not bad else 1


def main():
    if '--self-test' in sys.argv:
        return self_test()
    found = scan(WORKFLOWS)
    if found is None:
        print('COULD-NOT-RUN: %s is not a directory, so no workflow was read' % WORKFLOWS)
        return 3
    guarded, unguarded = summarise(found)
    if '--write' in sys.argv:
        doc = {
            'note': 'Workflows that read one of %s without tools/ci/require-secret.sh and without their own emptiness '
                    'test. Debt, and it may only shrink: the check fails when a workflow that reads a secret appears '
                    'here and the record does not name it, and it fails the other way when a recorded workflow starts '
                    'guarding, so the list cannot rot into a claim.' % ', '.join(SECRETS),
            'recorded_at': __import__('datetime').date.today().isoformat(),
            'secrets': list(SECRETS),
            'unguarded': {n: found[n]['unguarded'] for n in unguarded},
            'placement': {placement_key(n, problem): {'why': PLACEMENT_WHY.get(problem[0], '')}
                          for n in sorted(found) for problem in found[n].get('placement', [])},
            'pairs': {pair_key(n, pair): {'why': ''}
                      for n in sorted(found) for pair in found[n].get('pairs', [])},
        }
        json.dump(doc, open(RECORD, 'w', encoding='utf-8'), indent=1, sort_keys=True)
        open(RECORD, 'a').write('\n')
        print('recorded %d unguarded workflow(s) in %s' % (len(unguarded), RECORD))
        return 0
    recorded = None
    try:
        recorded = (json.load(open(RECORD, encoding='utf-8')) or {}).get('unguarded')
    except (OSError, ValueError):
        recorded = None
    if recorded is None:
        print('COULD-NOT-RUN: %s is missing or unreadable, so what the tree is allowed to be unguarded is unknown'
              % RECORD)
        return 3
    placement_recorded = {}
    try:
        placement_recorded = (json.load(open(RECORD, encoding='utf-8')) or {}).get('placement') or {}
    except (OSError, ValueError):
        placement_recorded = {}
    pairs_recorded = {}
    try:
        pairs_recorded = (json.load(open(RECORD, encoding='utf-8')) or {}).get('pairs') or {}
    except (OSError, ValueError):
        pairs_recorded = {}
    problems = compare(found, recorded)
    problems += compare_placement(found, placement_recorded)
    problems += compare_pairs(found, pairs_recorded)
    for line in problems:
        print(line)
    placed = sum(len(found[n].get('placement', [])) for n in found)
    print('secret guards: %d workflow(s) read one of these secrets, %d go through the guard, %d do not, %d recorded as debt'
          % (len(found), len(guarded), len(unguarded), len(recorded)))
    print('secret guard placement: %d guard or assertion step(s) sit where they cannot work, %d recorded'
          % (placed, len(placement_recorded)))
    paircount = sum(len(found[n].get('pairs', [])) for n in found)
    print('secret guard jobs: %d job(s) read a secret with no guard in that job, %d recorded'
          % (paircount, len(pairs_recorded)))
    if problems:
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
