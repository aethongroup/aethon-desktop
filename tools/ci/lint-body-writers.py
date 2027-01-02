#!/usr/bin/env python3
"""lint-body-writers.py - a job that writes a release body must take the one-writer group.

Why. FERRY 0.1.13's body was written twice: the Android lane created it at 07:33 with the install line,
desktop finalize replaced it at 08:40 with its own sentence, and the install line was gone. The releases API
has no conditional write, so two jobs writing one tag's body at the same time cannot be made safe by any
retry inside the writer - the only fix is that they never run at the same time. A GitHub concurrency group
name is repo-wide, so a shared group name serialises jobs across workflows, which is what this checks for.

The rule: a job whose steps write a release body declares

    concurrency:
      group: release-body-<family>
      cancel-in-progress: false

`cancel-in-progress: false` matters as much as the group: a release write that has started must queue, never
be killed by a later arrival.

What counts as a body write: `gh release edit|create` with --notes or --notes-file, and the scripts that do
it on a caller's behalf (gate-common/release-notes.sh write, tools/release/rewrite-body.sh,
tools/release/annotate-platforms.sh, tools/release/publish-gate.sh).

Known offenders are recorded in tools/ci/body-writers-baseline.txt as `workflow::job`, and that file may only
shrink - the same ratchet as every other baseline here. A new writer without the group fails this lint.

name-the-commit.sh IS A BODY WRITER AND WAS NOT ON THE LIST. It writes the commit sentence through
rewrite-body.sh, so a lane that calls it without the shared group can lose a concurrent write exactly the way
FERRY 0.1.13 lost its install line - and this lint, whose whole purpose is that incident, could not see it.
Adding it flags twelve jobs; eleven take the group in the same commit and the twelfth is EXEMPT below with its
reason written down rather than recorded as debt, because it writes no release at all.

usage: python3 tools/ci/lint-body-writers.py [--self-test]
exit: 0 clean, 1 findings, 3 could not run.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WF = os.path.join(ROOT, '.github', 'workflows')
BASE = os.path.join(ROOT, 'tools', 'ci', 'body-writers-baseline.txt')

WRITE = re.compile(r'gh\s+release\s+(?:edit|create)\b[^\n]*--notes(?:-file)?\b'
                   r'|release-notes\.sh["\s]+write\b'
                   r'|rewrite-body\.sh\b'
                   r'|annotate-platforms\.sh\b'
                   r'|publish-gate\.sh\b'
                   r'|name-the-commit\.sh\b')
GROUP = re.compile(r'^\s{4,}group:\s*release-body-\S+', re.M)
NO_CANCEL = re.compile(r'^\s{4,}cancel-in-progress:\s*false\s*$', re.M)
JOB = re.compile(r'^  ([A-Za-z0-9_.-]+):\s*$')


def jobs(text):
    """[(job name, job text)] - the block under each two-space key inside the jobs: section."""
    lines = text.split('\n')
    try:
        start = next(i for i, l in enumerate(lines) if l.rstrip() == 'jobs:')
    except StopIteration:
        return []
    out, name, buf = [], None, []
    for line in lines[start + 1:]:
        m = JOB.match(line)
        if m:
            if name:
                out.append((name, '\n'.join(buf)))
            name, buf = m.group(1), []
            continue
        if line and not line.startswith(' ') and not line.startswith('\t'):
            break
        if name:
            buf.append(line)
    if name:
        out.append((name, '\n'.join(buf)))
    return out


def offenders(text):
    """job names in one workflow that write a body without the group."""
    bad = []
    for name, body in jobs(text):
        if not WRITE.search(body):
            continue
        if GROUP.search(body) and NO_CANCEL.search(body):
            continue
        bad.append(name)
    return bad


# A JOB THAT IS NOT A WRITER AT ALL IS EXEMPT BY NAME, WITH ITS REASON. This is not a second baseline: a baseline
# records debt that may only shrink, and these jobs are not debt - they are matches on text that is not a write.
# One entry, and the reason says why, so the next person can check the claim instead of trusting the list.
EXEMPT = {
    'workflow-hygiene.yml::workflow-shell-syntax':
        'the match is a gh release create line inside the shell-syntax test payload; this job writes no release',
}


def scan(wf_dir):
    found = []
    for f in sorted(os.listdir(wf_dir)):
        if not f.endswith(('.yml', '.yaml')):
            continue
        try:
            text = open(os.path.join(wf_dir, f), errors='replace').read()
        except OSError:
            continue
        for job in offenders(text):
            key = '%s::%s' % (f, job)
            if key in EXEMPT:
                continue
            found.append(key)
    return found


def load_base():
    if not os.path.exists(BASE):
        return None
    return {l.strip() for l in open(BASE) if l.strip() and not l.startswith('#')}


def main():
    if '--self-test' in sys.argv:
        return self_test()
    if not os.path.isdir(WF):
        print('COULD-NOT-RUN: %s is not there, so no workflow was read' % WF)
        return 3
    found = scan(WF)
    base = load_base()
    if base is None:
        print('COULD-NOT-RUN: %s is missing, so there is no record of which writers still need the group' % BASE)
        return 3
    new = sorted(set(found) - base)
    gone = sorted(base - set(found))
    print('body writers: %d, recorded: %d' % (len(found), len(base)))
    if gone:
        print('note: %d recorded writer(s) now declare the group or no longer write a body; lower the baseline in the same commit:' % len(gone))
        for g in gone:
            print('  ' + g)
    if new:
        print('FAIL: %d job(s) write a release body and do not take the one-writer group:' % len(new))
        for n in new:
            print('  ' + n)
        print('  Add, to that job: concurrency: {group: release-body-<family>, cancel-in-progress: false}')
        print('  The releases API has no conditional write, so two writers on one tag lose one of them.')
        return 1
    for key in sorted(EXEMPT):
        print('exempt: %s - %s' % (key, EXEMPT[key]))
    print('PASS: every job that writes a release body either takes the one-writer group or is recorded debt')
    return 0


def self_test():
    head = 'name: x\non: {workflow_dispatch: {}}\njobs:\n'
    write = '    steps:\n      - run: |\n          gh release edit "$TAG" --notes "$body"\n'
    grouped = ('    concurrency:\n      group: release-body-demo\n      cancel-in-progress: false\n' + write)
    cancelled = ('    concurrency:\n      group: release-body-demo\n      cancel-in-progress: true\n' + write)
    reads = '    steps:\n      - run: |\n          gh release view "$TAG" --json body\n'
    cases = [
        ('a writer with the group passes', 0, offenders(head + '  a:\n' + grouped)),
        ('a writer with no group fails', 1, offenders(head + '  a:\n' + write)),
        ('a group that cancels in progress fails', 1, offenders(head + '  a:\n' + cancelled)),
        ('a job that only reads is not a writer', 0, offenders(head + '  a:\n' + reads)),
        ('a script that writes on the caller behalf counts', 1,
         offenders(head + '  a:\n    steps:\n      - run: bash tools/release/rewrite-body.sh --repo o/r --tag t --line "x: y"\n')),
    ]
    bad = 0
    for name, want, got in cases:
        ok = (len(got) > 0) == (want == 1)
        print(('PASS self-test: ' if ok else 'SELF-TEST FAIL: ') + name + ' -> %d offender(s)' % len(got))
        bad += 0 if ok else 1
    if bad:
        print('SELF-TEST FAILED: %d case(s)' % bad)
        return 1
    print('SELF-TEST PASS: %d cases' % len(cases))
    return 0


if __name__ == '__main__':
    sys.exit(main())
