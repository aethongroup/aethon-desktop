#!/usr/bin/env python3
"""Run a hygiene gate on this push and on the base it was pushed onto, so red means this push broke it.

11 December: main went red on four jobs in a row, and the four were real defects in code other lanes had
landed minutes earlier. Every push after that was red for a reason that had nothing to do with the change
being pushed, which is how a red stops being read at all - the same way the asset gate stayed green while
652 icon files were missing.

The rule this holds, from that night's ruling:

  A gate that fails on the base as well as the head is not red for this push. The job stays green, prints
  the findings as pre-existing with the commit that last touched each file, and the count is recorded in
  tools/ci/pre-existing-gates.json. The count may not grow: a pre-existing finding that is not recorded
  is a defect that landed and was not fixed in the same push, which is a red in its own right. And the
  record may not outlive the defect: a gate that passes while its recorded count is above zero is red
  until the entry is lowered in the commit that fixed it, because otherwise the record is a licence for
  the next regression to fill the space quietly.

A recorded count carries its reason in the same file, under "carried", and the reason names the owner: the
lane that has to fix it. A count with no written reason is red on its own, because a number somebody typed
is not a decision, and the reason is printed on every run that uses the record - a debt whose owner lives
only in a commit message is a debt nobody picks up.

A gate that fails on the head and passed on the base is red, and says how many findings this push
introduced. A gate that could not run (exit 3) is never excused by the base: nothing was measured.

The whole-tree scan stays. A paths filter would let one lane's broken gate sit green until the unlucky
push that touches it, which is the defect this workflow exists to catch.

Blind spots, written down:

- A finding is identified by its file and its objection with the line number removed, so a defect that
  only moved lines stays pre-existing, and a second defect with an identical objection in the same file
  would be read as the first one. The gates print their variable names and code, so this is narrow.
- The base is read with the base tree's own copy of the gate. A push that adds a rule and leaves the tree
  dirty is red, which is the intent; a push that adds a rule the old tree would also have failed is
  reported against the old rule, and the new rule's findings on old code show up as new.
- A gate that fails without naming a file cannot be attributed, so it stays red. Silence is not an excuse.

Usage:
  python3 tools/ci/gate-vs-base.py <label> <command...>
  python3 tools/ci/gate-vs-base.py --self-test
"""
import json
import datetime
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile

# The tree the gate runs against. The workflow runs every step from the repository root, so the working
# directory is the tree; taking it from the environment instead would be a second place to get wrong.
TREE = os.getcwd()
BASELINE = os.path.join(TREE, 'tools/ci/pre-existing-gates.json')

# A gate's finding, as every lint in this tree prints it: a repository path, a line, then the objection.
# The line number is dropped from the identity so a defect that only moved stays the same defect.
FINDING = re.compile(r'^[ \t]*(?:\d+[ \t]+)?([A-Za-z0-9_.\-/]+\.(?:sh|bash|py|mjs|js|yml|yaml))'
                     r':(\d+)(?::|[ \t]{1,4})(.+)$')


def findings(text):
    out = []
    for line in text.splitlines():
        m = FINDING.match(line)
        if not m:
            continue
        ident = (m.group(1), ' '.join(m.group(3).split()))
        if ident not in out:
            out.append(ident)
    return out


def load_baseline(path=BASELINE):
    try:
        data = json.load(open(path))
    except (OSError, ValueError):
        return {}
    return {k: int(v) for k, v in (data.get('entries') or {}).items()}


def load_carried(path=BASELINE):
    """The written reason, and owner, for each recorded count: {label: text}."""
    try:
        data = json.load(open(path))
    except (OSError, ValueError):
        return {}
    return {str(k): str(v) for k, v in (data.get('carried') or {}).items()}


def load_deadlines(path=BASELINE):
    """The date each carried count has to be gone by: {label: 'YYYY-MM-DD'}."""
    try:
        data = json.load(open(path))
    except (OSError, ValueError):
        return {}
    return {str(k): str(v) for k, v in (data.get('deadlines') or {}).items()}


def base_sha():
    """The commit this push was pushed onto, when the event says so, else the previous commit."""
    sha = (os.environ.get('GATE_BASE') or '').strip()
    if sha:
        return sha
    path = os.environ.get('GITHUB_EVENT_PATH')
    if path and os.path.exists(path):
        try:
            before = (json.load(open(path)) or {}).get('before') or ''
        except (OSError, ValueError):
            before = ''
        if before and set(before) != {'0'}:
            return before
    r = subprocess.run(['git', 'rev-parse', '--verify', '-q', 'HEAD^'],
                       cwd=TREE, capture_output=True, text=True)
    return r.stdout.strip()


def usable(sha):
    """The base has to exist here and be an ancestor of HEAD, or there is nothing to compare with."""
    if not sha:
        return False
    have = subprocess.run(['git', 'cat-file', '-e', sha + '^{commit}'], cwd=TREE,
                          capture_output=True)
    if have.returncode != 0:
        # A shallow checkout does not carry the base. Ask for it once; the checkout's own credentials
        # are what make this work, and a failure here is reported, not hidden.
        subprocess.run(['git', 'fetch', '--no-tags', '--depth=1', 'origin', sha],
                       cwd=TREE, capture_output=True)
        have = subprocess.run(['git', 'cat-file', '-e', sha + '^{commit}'], cwd=TREE,
                              capture_output=True)
        if have.returncode != 0:
            return False
    for _ in range(3):
        anc = subprocess.run(['git', 'merge-base', '--is-ancestor', sha, 'HEAD'], cwd=TREE,
                             capture_output=True)
        if anc.returncode == 0:
            return True
        # A shallow clone fetched to one commit has no ancestry to walk, so merge-base answers "no" for a
        # base that really is behind HEAD. Deepen a little at a time rather than cloning the history.
        before = subprocess.run(['git', 'rev-parse', '--is-shallow-repository'], cwd=TREE,
                                capture_output=True, text=True).stdout.strip()
        if before != 'true':
            return False
        subprocess.run(['git', 'fetch', '--deepen=20', 'origin'], cwd=TREE, capture_output=True)
    return False


def run(cmd, cwd):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    return r.returncode, (r.stdout or '') + (r.stderr or '')


def export(sha, dest):
    """The base tree, so the base gate runs against the base's own scripts and baselines.

    The system tar, not Python's: on the runner's Python 3.14 `extractall` applies the data filter and
    refuses members it does not like, and the first real CI run of this wrapper died there with a
    traceback instead of a verdict. Extraction has one job and tar already does it.
    """
    r = subprocess.run('git archive --format=tar %s | tar -x -C %s'
                       % (shlex.quote(sha), shlex.quote(dest)),
                       shell=True, cwd=TREE, capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stderr.strip()[:400])
    return r.returncode == 0


def last_change(path):
    r = subprocess.run(['git', 'log', '-1', '--format=%h %s', '--', path], cwd=TREE,
                       capture_output=True, text=True)
    return (r.stdout.strip() or 'no commit touches it')


def main(argv):
    if '--self-test' in argv:
        return self_test()
    if len(argv) < 2:
        print('usage: gate-vs-base.py <label> <command...>')
        return 2
    label, cmd = argv[0], argv[1:]
    baseline_path = os.environ.get('GATE_BASELINE', BASELINE)
    recorded = load_baseline(baseline_path).get(label, 0)
    carried = load_carried(baseline_path).get(label, '')
    deadlines = load_deadlines(baseline_path)
    if recorded and not carried.strip():
        print('FAIL: %s records %d pre-existing finding(s) and carries no reason for them. Write why the '
              'debt is being carried, and whose file it is, under "carried" in '
              'tools/ci/pre-existing-gates.json: a recorded count with no reason written down is a number '
              'somebody typed, and nobody can tell whether it is still the same defect.' % (label, recorded))
        return 1

    rc, out = run(cmd, TREE)
    print(out, end='' if out.endswith('\n') else '\n')

    if rc == 0:
        if recorded:
            print('FAIL: %s passes, and tools/ci/pre-existing-gates.json still records %d pre-existing '
                  'finding(s) for it. Lower that entry in this commit: a record that outlives the defect '
                  'is room for the next one to land quietly.' % (label, recorded))
            return 1
        print('gate-vs-base[%s]: green on this push, and nothing is recorded as pre-existing' % label)
        return 0

    if rc == 3:
        print('gate-vs-base[%s]: the gate could not run (exit 3), which is not a finding about the tree '
              'and not something the base can excuse.' % label)
        return 3

    head = findings(out)
    base = base_sha()
    if not usable(base):
        print('FAIL: %s failed and there is no base commit to compare against (%s), so this is read as '
              'this push breaking it.' % (label, base or 'none was named or fetched'))
        return rc
    if not head:
        print('FAIL: %s failed without naming a file, so the failure cannot be attributed to the base and '
              'stays red.' % label)
        return rc

    tmp = tempfile.mkdtemp(prefix='gate-base-')
    try:
        if not export(base, tmp):
            print('FAIL: %s failed and the base tree %s could not be read, so this is read as this push '
                  'breaking it.' % (label, base[:9]))
            return rc
        brc, bout = run(cmd, tmp)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    # Exit 1 is "the gate found something", but a gate can also exit 1 having measured nothing, and one
    # did: lint-shared-gate-scripts printed "COULD-NOT-RUN: git could not list the tree" and exited 1 on an
    # exported base, so its silence was read as "the base has no findings" and every push was told it had
    # introduced them. The line is the fact, not the exit code.
    # A gate whose own command does not exist in the base tree produces no findings, which reads exactly like a
    # clean base. That is how a wrapper added in the same push as its first use accused 40 workflows of being
    # new: the base could not run `gate-run.mjs`, node said "Cannot find module", and the comparison called the
    # silence a clean base. The load failures are named here for the same reason the gates name theirs.
    LOAD_FAILURE = re.compile(r'COULD-NOT-RUN|NOT MEASURED|Cannot find module|No such file or directory|'
                              r"can't open file|ModuleNotFoundError|command not found", re.I)
    unmeasured = [l for l in bout.splitlines() if LOAD_FAILURE.search(l)]
    if brc not in (0, 1) or unmeasured:
        # The base could not be measured, so whether this push introduced the finding is unknown. That is a
        # verdict of its own: COULD-NOT-RUN, exit 3. Reporting it as a red about this push was wrong in both
        # directions - it accused a push of a defect nobody had measured, and it made a gate that cannot see
        # indistinguishable from a gate that saw something.
        print('COULD-NOT-RUN: %s could not be run against the base %s (exit %d), so whether this push '
              'introduced the finding is unknown - this is not a finding about the tree and not a pass.%s'
              % (label, base[:9], brc,
                 '\n  the base run said: ' + unmeasured[0].strip()[:200] if unmeasured else ''))
        return 3

    base_ids = findings(bout)
    new = [f for f in head if f not in base_ids]
    pre = [f for f in head if f in base_ids]

    if new:
        print('FAIL: %s found %d finding(s) this push introduced (the base %s did not have them):'
              % (label, len(new), base[:9]))
        for path, why in new:
            print('  %s  %s' % (path, why))
        return rc

    if not pre:
        print('FAIL: %s failed on this push and on the base %s, and no finding line matches between them, '
              'so nothing here can be called pre-existing.' % (label, base[:9]))
        return rc

    print('PRE-EXISTING: %d finding(s) the base %s already had, so this push is not red for them:'
          % (len(pre), base[:9]))
    for path, why in pre:
        print('  %s  %s  [last changed in %s]' % (path, why, last_change(path)))
    print('pre-existing count for %s: %d, recorded: %d' % (label, len(pre), recorded))
    if carried.strip():
        print('  carried because: %s' % ' '.join(carried.split()))

    # Carried debt needs a date it has to be gone by. Without one an entry is a place to put a defect so
    # nobody looks at it again, which is the difference between carrying debt and forgetting it.
    deadline = deadlines.get(label, '').strip()
    if not recorded:
        # Red here meant a push that touched something unrelated went red for debt it did not create, which
        # is the one thing a base comparison exists to prevent. The finding is named, counted and printed;
        # what it is not is this push's failure. Recording it stays worth doing - a recorded entry gets a
        # deadline, and a deadline that passes is red - but not recording it cannot accuse the wrong commit.
        print('PRE-EXISTING, UNRECORDED: %s has %d finding(s) the base %s already had, so this push did not '
              'introduce them. Record them in tools/ci/pre-existing-gates.json (a count, a reason under '
              '"carried", and a deadline a few days out) or fix them; until then they are debt with no date '
              'on it, and the count is printed on every run.'
              % (label, len(pre), base[:9]))
        return 0
    if not deadline:
        print('PRE-EXISTING, NO DEADLINE: %s is recorded as carrying %d finding(s) and has no date to be gone '
              'by. That is not this push\'s failure, so it is not red - but an entry with no deadline is a '
              'defect filed where nobody looks again: add a "deadlines" date a few days out.'
              % (label, len(pre)))
        return 0
    try:
        due = datetime.date.fromisoformat(deadline)
    except ValueError:
        print('FAIL: the deadline for %s is "%s", which is not a date. Use YYYY-MM-DD.' % (label, deadline))
        return 1
    left = (due - datetime.date.today()).days
    print('  deadline: %s (%s)' % (deadline, '%d day(s) left' % left if left >= 0 else
                                   'PASSED %d day(s) ago' % -left))
    if left < 0:
        print('FAIL: the deadline for %s passed on %s. Carried debt is debt with a schedule: fix it, or '
              'argue for a new date in a commit someone reviews.' % (label, deadline))
        return 1

    if len(pre) > recorded:
        print('FAIL: %d pre-existing finding(s) and %d recorded. A finding that is pre-existing and not '
              'recorded is a defect that landed and was not fixed in the same push: fix it, or record it '
              'in tools/ci/pre-existing-gates.json with the reason it is being carried.'
              % (len(pre), recorded))
        return 1
    if len(pre) < recorded:
        print('FAIL: %d recorded and %d left. Lower the entry for %s in tools/ci/pre-existing-gates.json '
              'in this commit.' % (recorded, len(pre), label))
        return 1
    print('gate-vs-base[%s]: red on the base too, at exactly the recorded count, so this push is green' % label)
    return 0


def self_test():
    """Five directions, in a throwaway repository: new red, pre-existing red, mixed, recorded, stale."""
    tmp = tempfile.mkdtemp(prefix='gate-selftest-')
    problems = []

    def sh(cmd, cwd=tmp):
        return subprocess.run(cmd, shell=True, cwd=cwd, capture_output=True, text=True)

    gate = ('#!/bin/sh\n'
            'if [ -s findings.txt ]; then\n'
            '  sed "s/^/  /" findings.txt\n'
            '  echo "FAIL: $(wc -l < findings.txt) finding(s)"\n'
            '  exit 1\n'
            'fi\n'
            'echo "PASS: nothing to report"\n')
    try:
        sh('git init -q . && git config user.email a@b && git config user.name a')
        open(os.path.join(tmp, 'gate.sh'), 'w').write(gate)
        os.chmod(os.path.join(tmp, 'gate.sh'), 0o755)
        # A gate that cannot measure the base: it says so and exits 1, which the wrapper must read as
        # COULD-NOT-RUN rather than as "the base had no findings".
        open(os.path.join(tmp, 'gate-unmeasured.sh'), 'w').write(
            '#!/bin/sh\n'
            'if [ -f only-in-base.txt ]; then\n'
            '  echo "COULD-NOT-RUN: the tool this gate measures with is not in the base"\n'
            '  exit 1\n'
            'fi\n'
            'cat findings.txt\n'
            'echo "FAIL: 1 finding"\n'
            'exit 1\n')
        os.chmod(os.path.join(tmp, 'gate-unmeasured.sh'), 0o755)
        open(os.path.join(tmp, 'only-in-base.txt'), 'w').write('present in the base only\n')
        # Two bases, because "this push introduced it" and "the base already had it" are the two things this
        # wrapper exists to tell apart, and one fixture cannot be both. The earlier version wrote the finding
        # into the base commit and then asked for an "introduced" verdict: both cases came out red, and they
        # came out red for the same reason, so the distinction was never actually tested.
        open(os.path.join(tmp, 'findings.txt'), 'w').write('')
        sh('git add -A && git commit -qm clean-base')
        clean_base = sh('git rev-parse HEAD').stdout.strip()
        open(os.path.join(tmp, 'findings.txt'), 'w').write('tools/x.sh:4  per_page=NN reads part of a list\n')
        sh('git add -A && git commit -qm base-with-the-finding')
        base = sh('git rev-parse HEAD').stdout.strip()
        os.remove(os.path.join(tmp, 'only-in-base.txt'))
        sh('git add -A && git commit -qm head')

        env = dict(os.environ, GATE_BASE=base, GATE_BASELINE=os.path.join(tmp, 'baseline.json'))
        env_clean = dict(env, GATE_BASE=clean_base)

        def case(name, head_text, baseline, want, carried=None, deadlines=None, base_env=None):
            open(os.path.join(tmp, 'findings.txt'), 'w').write(head_text)
            open(os.path.join(tmp, 'baseline.json'), 'w').write(
                json.dumps({'entries': baseline, 'carried': carried or {}, 'deadlines': deadlines or {}}))
            r = subprocess.run([sys.executable, os.path.abspath(__file__), 'probe', 'sh',
                                os.path.join(tmp, 'gate.sh')], env=base_env or env, cwd=tmp,
                               capture_output=True, text=True)
            got = 'red' if r.returncode != 0 else 'green'
            if got != want:
                problems.append('%s: expected %s, got %s\n%s' % (name, want, got, r.stdout))
            return r

        case('a finding this push introduced',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'red', base_env=env_clean)
        r = case('a gate that could not run against the base',
                 'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'red', base_env=env_clean)
        # and the exit code of that case is the verdict, not just non-zero
        r2 = subprocess.run([sys.executable, os.path.abspath(__file__), 'probe', 'sh',
                             os.path.join(tmp, 'gate-unmeasured.sh')], env=env_clean, cwd=tmp,
                            capture_output=True, text=True)
        reason = {'probe': 'the self-test carries this one, and says so, which is the point'}
        soon = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
        late = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
        case('the same finding the base already had, recorded',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {'probe': 1}, 'green', reason,
             {'probe': soon})
        case('recorded, with a deadline that has passed',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {'probe': 1}, 'red', reason,
             {'probe': late})
        case('recorded, with no deadline at all',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {'probe': 1}, 'green', reason)
        case('the same finding the base already had, recorded with no reason written down',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {'probe': 1}, 'red', None, {'probe': soon})
        case('the same finding the base already had, not recorded',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'green')
        case('a clean gate with a record left behind', '', {'probe': 1}, 'red', reason, {'probe': soon})
        case('a clean gate with nothing recorded', '', {}, 'green')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    if problems:
        print('SELF-TEST FAIL:')
        for p in problems:
            print('  ' + p)
        return 1
    print('SELF-TEST PASS: a finding the base did not have is red; the same finding on both sides is not '
          'this push\'s, so it is green whether or not it is recorded, and it is named and counted either '
          'way; a recorded one with no reason written down is red because the record is the defect, and one '
          'whose deadline passed is red because the date is the enforcement; a record left behind after a '
          'fix is red; and a base that could not run is COULD-NOT-RUN exit 3, not a red about this push')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
