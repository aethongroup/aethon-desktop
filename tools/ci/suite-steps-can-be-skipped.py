#!/usr/bin/env python3
"""Find suite steps that a red step above them can hide.

WHY. Measured 2026-12-23: two suites were wired into LUCID gate tests and the run recorded both as
SKIPPED, because GitHub skips every step after a failure and they sat below a step that is red on main.
The suites were written to catch a check that reports nothing and reads as a pass - and the wiring
produced exactly that, one step along: a green-looking run with two suites that never ran. A skip does
not shout, so nobody had read those lines.

THE RULE, NAMED ONCE. A suite that must never be skipped either sits above anything in its job that can
be red, or carries an `if:` that still runs after a failure (`always()`, `!cancelled()`, `failure()`).
Anything else is a suite that runs only on the days nothing above it breaks.

WHICH SUITES COUNT. A step whose `run:` touches tests/ or carries --self-test, or whose name says test,
suite, cases, self-test or proof. A step that is first in its job is not counted: nothing above it but
the checkout, and a suite with no tree to test is not a suite that was hidden.

USAGE
  tools/ci/suite-steps-can-be-skipped.py --report
  tools/ci/suite-steps-can-be-skipped.py --baseline      (rewrite the baseline from the tree; a deliberate act)
  tools/ci/suite-steps-can-be-skipped.py                 (compare against the baseline: fail if any job got worse)
  tools/ci/suite-steps-can-be-skipped.py --selftest
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WF = os.path.join(ROOT, '.github', 'workflows')
BASELINE = os.path.join(HERE, 'suite-steps-baseline.json')

SUITE = re.compile(r'(tests?/|--self-?test|cases\.mjs|\bsuite\b|self-test|selftest)', re.I)
NAMEISH = re.compile(r'(test|suite|case|self-test|prove|proof)', re.I)
RUNS_ANYWAY = ('always()', '!cancelled()', 'failure()')


def parse_workflow(path):
    """The steps of every job, as (job, index, name, if, run text). Text, not a YAML library: this repo
    ships no YAML parser to a plain runner, and the shapes this needs are two levels of indentation."""
    lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
    try:
        jstart = next(i for i, l in enumerate(lines) if l.strip() == 'jobs:' and not l.startswith(' '))
    except StopIteration:
        return {}
    jobs = {}
    job = None
    cur = None
    for l in lines[jstart + 1:]:
        if re.match(r'^  [A-Za-z0-9_.-]+:\s*$', l):
            job = l.strip().rstrip(':')
            jobs.setdefault(job, [])
            cur = None
        elif re.match(r'^      - ', l) and job:
            cur = {'name': '', 'if': None, 'run': []}
            jobs[job].append(cur)
            rest = l[8:]
            m = re.match(r'name:\s*(.*)$', rest)
            if m:
                cur['name'] = m.group(1).strip().strip('"\'')
            if rest.startswith('uses:'):
                cur['name'] = cur['name'] or ('uses ' + rest[5:].strip())
            m = re.match(r'if:\s*(.*)$', rest)
            if m:
                cur['if'] = m.group(1).strip()
        elif cur is not None:
            m = re.match(r'^        (name|if|run):\s*(.*)$', l)
            if m:
                k, v = m.group(1), m.group(2).strip().strip('"\'')
                if k == 'name' and not cur['name']:
                    cur['name'] = v
                elif k == 'if' and cur['if'] is None:
                    cur['if'] = v
                elif k == 'run':
                    cur['run'].append(v)
            elif l.startswith('          '):
                cur['run'].append(l.strip())
    return jobs


def is_suite(step):
    text = ' '.join(step['run'])
    if SUITE.search(text):
        return True
    return bool(step['name'] and NAMEISH.search(step['name']) and
                re.search(r'(test|suite|case|self-test)', step['name'], re.I))


def runs_anyway(step):
    iff = (step['if'] or '').lower()
    return any(t in iff for t in RUNS_ANYWAY)


def survey(root=WF):
    """{workflow: {job: [names of suites a red step above can hide]}}"""
    out = {}
    for fn in sorted(os.listdir(root)):
        if not fn.endswith(('.yml', '.yaml')):
            continue
        jobs = parse_workflow(os.path.join(root, fn))
        per = {}
        for job, steps in jobs.items():
            seen_suite = False
            hidden = []
            for idx, s in enumerate(steps):
                if not is_suite(s):
                    continue
                if idx > 0 and seen_suite and not runs_anyway(s):
                    hidden.append(s['name'] or '(unnamed)')
                seen_suite = True
            if hidden:
                per[job] = hidden
        if per:
            out[fn] = per
    return out


def counts(surveyed):
    return {wf: {job: len(v) for job, v in jobs.items()} for wf, jobs in surveyed.items()}


def report():
    s = survey()
    c = counts(s)
    total = sum(n for jobs in c.values() for n in jobs.values())
    print('%d workflow(s), %d job(s), %d suite step(s) a red suite above can hide' %
          (len(c), sum(len(j) for j in c.values()), total))
    for wf, jobs in sorted(c.items(), key=lambda kv: -sum(kv[1].values())):
        print('%3d  %s' % (sum(jobs.values()), wf))
        for job, n in sorted(jobs.items(), key=lambda kv: -kv[1]):
            print('       %3d in job %s' % (n, job))
    return 0


def write_baseline():
    c = counts(survey())
    json.dump(c, open(BASELINE, 'w'), indent=1, sort_keys=True)
    open(BASELINE, 'a').write('\n')
    print('wrote %s: %d workflow(s), %d suite step(s) at risk' %
          (os.path.relpath(BASELINE, ROOT), len(c), sum(n for j in c.values() for n in j.values())))
    return 0


def compare():
    if not os.path.exists(BASELINE):
        print('COULD-NOT-RUN: no baseline at %s, so there is nothing to compare against and this check '
              'cannot fail. Run --baseline once to record the tree as it stands.' % BASELINE)
        return 3
    base = json.load(open(BASELINE))
    now = counts(survey())
    worse = []
    for wf, jobs in now.items():
        for job, n in jobs.items():
            was = base.get(wf, {}).get(job, 0)
            if n > was:
                worse.append((wf, job, was, n))
    gone = [(wf, job, n) for wf, jobs in base.items() for job, n in jobs.items()
            if now.get(wf, {}).get(job, 0) < n]
    for wf, job, was, n in gone:
        print('IMPROVED: %s job %s: %d -> %d suite step(s) a red step above can hide' % (wf, job, was, n))
    if worse:
        for wf, job, was, n in worse:
            print('FAIL: %s job %s: %d -> %d suite step(s) a red suite above can hide. A suite that must '
                  'never be skipped sits above the red, or carries if: ${{ !cancelled() }}.' % (wf, job, was, n))
        return 1
    print('PASS: no job hides more suite steps than the baseline records (%d workflow(s) recorded)'
          % len(base))
    return 0


def selftest():
    import tempfile
    fails = 0

    def check(name, got, want):
        nonlocal fails
        if got == want:
            print('PASS: %s -> %s' % (name, got))
        else:
            print('FAIL: %s -> %s, expected %s' % (name, got, want))
            fails += 1

    def wf(steps):
        body = '\n'.join(steps)
        return 'name: t\non: workflow_dispatch\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n' + body + '\n'

    def suite_step(name, iff=None):
        s = '      - name: %s\n' % name
        if iff:
            s += '        if: %s\n' % iff
        s += '        run: bash tests/x.sh\n'
        return s

    with tempfile.TemporaryDirectory() as d:
        open(os.path.join(d, 'a.yml'), 'w').write(wf([
            '      - uses: actions/checkout@v4',
            suite_step('the first suite'),
            suite_step('the suite a red one hides'),
        ]))
        s = survey(d)
        check('a suite below another suite is found', s.get('a.yml', {}).get('j'), ['the suite a red one hides'])

        open(os.path.join(d, 'b.yml'), 'w').write(wf([
            '      - uses: actions/checkout@v4',
            suite_step('the first suite'),
            suite_step('the suite that still runs', 'if: ${{ !cancelled() }}'),
        ]))
        check('a suite that runs after a failure is not counted', survey(d).get('b.yml'), None)

        open(os.path.join(d, 'c.yml'), 'w').write(wf([
            '      - uses: actions/checkout@v4',
            suite_step('the only suite'),
        ]))
        check('a job with one suite has nothing above to hide it', survey(d).get('c.yml'), None)

        open(os.path.join(d, 'd.yml'), 'w').write(wf([
            '      - uses: actions/checkout@v4',
            '      - name: a plain build step\n        run: echo hello\n',
            '      - name: The pair is told apart\n        run: bash tests/pair.sh\n',
            '      - name: A proof that does not say test\n        run: node tools/proof.mjs\n',
        ]))
        check('a run that touches tests/ counts, whatever its name', survey(d).get('d.yml'),
              {'j': ['A proof that does not say test']})

        open(os.path.join(d, 'e.yml'), 'w').write(wf([
            '      - uses: actions/checkout@v4',
            '      - name: Build it\n        run: make\n',
            suite_step('the first suite'),
            '      - name: A proof by another name\n        run: bash tools/prove.sh\n',
            suite_step('the last suite'),
        ]))
        got = survey(d).get('e.yml', {}).get('j')
        check('two suites under a build step: the second is the hidden one', got, ['the last suite'])

    print()
    if fails:
        print('SELFTEST FAILED: %d case(s) did not behave' % fails)
        return 1
    print('SELFTEST PASSED')
    return 0


if __name__ == '__main__':
    arg = sys.argv[1] if len(sys.argv) > 1 else ''
    if arg == '--report':
        sys.exit(report())
    if arg == '--baseline':
        sys.exit(write_baseline())
    if arg == '--selftest':
        sys.exit(selftest())
    if arg:
        print('usage: suite-steps-can-be-skipped.py [--report|--baseline|--selftest]', file=sys.stderr)
        sys.exit(2)
    sys.exit(compare())
